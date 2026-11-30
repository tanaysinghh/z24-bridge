export type Channel = { id: number; t: Float64Array; y: Float64Array }

export type ChannelSet = { channels: Channel[]; source: 'sample' | 'upload' | 'api'; note: string }

const PLOT_POINTS = 1500
const Z24_SETS: Record<number, number[]> = { 1: [22], 5: [22, 23, 24, 25, 26] }

type SignalIndex = { channels: number[]; fs: number; step: number; points: number; ids: string[] }

let indexPromise: Promise<SignalIndex> | null = null

function loadIndex() {
  indexPromise ??= fetch('/samples/signals/index.json').then((r) => {
    if (!r.ok) throw new Error('signal index unavailable')
    return r.json() as Promise<SignalIndex>
  })
  return indexPromise
}

export async function loadSampleChannels(id: string): Promise<ChannelSet | null> {
  try {
    const idx = await loadIndex()
    if (!idx.ids.includes(id)) return null
    const res = await fetch(`/samples/signals/${encodeURIComponent(id)}.bin`)
    if (!res.ok) return null
    const data = new Float32Array(await res.arrayBuffer())
    const n = idx.points
    const channels = idx.channels.map((ch, c) => {
      const y = Float64Array.from(data.subarray(c * n, (c + 1) * n))
      const t = Float64Array.from({ length: n }, (_, i) => (i * idx.step) / idx.fs)
      return { id: ch, t, y }
    })
    return { channels, source: 'sample', note: 'Band-passed 0.5 to 30 Hz exactly as in the evaluation pipeline, from the committed sample recordings.' }
  } catch {
    return null
  }
}

function biquad(kind: 'lp' | 'hp', fc: number, fs: number, q: number) {
  const w0 = (2 * Math.PI * fc) / fs
  const cos = Math.cos(w0)
  const alpha = Math.sin(w0) / (2 * q)
  const a0 = 1 + alpha
  const b = kind === 'lp' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2]
  return { b0: b[0] / a0, b1: b[1] / a0, b2: b[2] / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 }
}

function runSection(x: Float64Array, s: ReturnType<typeof biquad>) {
  const y = new Float64Array(x.length)
  let x1 = x[0]
  let x2 = x[0]
  const gain = (s.b0 + s.b1 + s.b2) / (1 + s.a1 + s.a2)
  let y1 = Number.isFinite(gain) ? x[0] * gain : 0
  let y2 = y1
  for (let i = 0; i < x.length; i++) {
    const v = s.b0 * x[i] + s.b1 * x1 + s.b2 * x2 - s.a1 * y1 - s.a2 * y2
    x2 = x1
    x1 = x[i]
    y2 = y1
    y1 = v
    y[i] = v
  }
  return y
}

export function bandpass(signal: Float64Array, fs: number, low = 0.5, high = 30) {
  const n = signal.length
  let mean = 0
  for (let i = 0; i < n; i++) mean += signal[i]
  mean /= n || 1
  const pad = Math.min(n - 1, Math.round(fs * 3))
  const ext = new Float64Array(n + 2 * pad)
  for (let i = 0; i < pad; i++) ext[i] = 2 * (signal[0] - mean) - (signal[pad - i] - mean)
  for (let i = 0; i < n; i++) ext[pad + i] = signal[i] - mean
  for (let i = 0; i < pad; i++) ext[pad + n + i] = 2 * (signal[n - 1] - mean) - (signal[n - 2 - i] - mean)
  const qs = [0.5412, 1.3066]
  const hi = Math.min(high, fs * 0.45)
  const sections = [...qs.map((q) => biquad('hp', low, fs, q)), ...qs.map((q) => biquad('lp', hi, fs, q))]
  let y = ext
  for (const s of sections) y = runSection(y, s)
  y.reverse()
  for (const s of sections) y = runSection(y, s)
  y.reverse()
  return y.subarray(pad, pad + n)
}

function decimate(y: Float64Array, fs: number) {
  const step = Math.max(1, Math.ceil(y.length / PLOT_POINTS))
  const m = Math.ceil(y.length / step)
  const out = new Float64Array(m)
  const t = new Float64Array(m)
  for (let i = 0; i < m; i++) {
    out[i] = y[i * step]
    t[i] = (i * step) / fs
  }
  return { t, y: out }
}

function parseNpy(buf: ArrayBuffer): { shape: number[]; data: Float64Array } {
  const bytes = new Uint8Array(buf)
  if (bytes[0] !== 0x93 || String.fromCharCode(...bytes.slice(1, 6)) !== 'NUMPY') throw new Error('not npy')
  const major = bytes[6]
  const view = new DataView(buf)
  const hlen = major === 1 ? view.getUint16(8, true) : view.getUint32(8, true)
  const hstart = major === 1 ? 10 : 12
  const header = new TextDecoder().decode(bytes.slice(hstart, hstart + hlen))
  const descr = header.match(/'descr':\s*'([^']+)'/)?.[1] ?? ''
  const fortran = /'fortran_order':\s*True/.test(header)
  const shape = (header.match(/'shape':\s*\(([^)]*)\)/)?.[1] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)
  const off = hstart + hlen
  const count = shape.reduce((a, b) => a * b, 1)
  const little = !descr.startsWith('>')
  const code = descr.replace(/^[<>|=]/, '')
  const size = Number(code.slice(1))
  const kind = code[0]
  const data = new Float64Array(count)
  for (let i = 0; i < count; i++) {
    const p = off + i * size
    if (kind === 'f' && size === 8) data[i] = view.getFloat64(p, little)
    else if (kind === 'f' && size === 4) data[i] = view.getFloat32(p, little)
    else if (kind === 'i' && size === 2) data[i] = view.getInt16(p, little)
    else if (kind === 'i' && size === 4) data[i] = view.getInt32(p, little)
    else if (kind === 'i' && size === 8) data[i] = Number(view.getBigInt64(p, little))
    else throw new Error('unsupported dtype')
  }
  if (fortran && shape.length === 2) {
    const [r, c] = shape
    const out = new Float64Array(count)
    for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) out[i * c + j] = data[j * r + i]
    return { shape, data: out }
  }
  return { shape, data }
}

function parseCsv(text: string): { rows: number[][]; fsDetected: number | null } {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) throw new Error('empty')
  const sample = lines.slice(0, 20)
  const delim = [',', ';', '\t'].find((d) => sample.every((l) => l.includes(d))) ?? ' '
  const split = (l: string) => (delim === ' ' ? l.trim().split(/\s+/) : l.split(delim).map((c) => c.trim()))
  let header: string[] | null = null
  let body = lines
  if (split(lines[0]).some((c) => c === '' || Number.isNaN(Number(c)))) {
    header = split(lines[0])
    body = lines.slice(1)
  }
  const rows = body.map((l) => split(l).map(Number))
  const width = rows[0]?.length ?? 0
  if (!width || rows.some((r) => r.length !== width || r.some((v) => !Number.isFinite(v)))) throw new Error('ragged')
  let fsDetected: number | null = null
  if (rows.length > width && width >= 2 && rows.length >= 3) {
    const first = rows.map((r) => r[0])
    const diffs = first.slice(1).map((v, i) => v - first[i])
    const named = header ? ['t', 'time', 'time_s', 'time (s)', 'seconds', 'timestamp'].includes(header[0].trim().toLowerCase()) : false
    const regular = diffs.every((d) => d > 0) && diffs.every((d) => Math.abs(d - diffs[0]) <= 1e-9 + 1e-3 * Math.abs(diffs[0]))
    if (named || regular) {
      const sorted = [...diffs].sort((a, b) => a - b)
      fsDetected = diffs.every((d) => d > 0) ? 1 / sorted[Math.floor(sorted.length / 2)] : null
      if (fsDetected !== null) return { rows: rows.map((r) => r.slice(1)), fsDetected }
    }
  }
  return { rows, fsDetected }
}

function toChannels(shape: number[], data: Float64Array) {
  const dims = shape.filter((d) => d !== 1)
  if (dims.length <= 1) return [data]
  if (dims.length !== 2) return null
  const [r, c] = dims
  if (r <= c) return Array.from({ length: r }, (_, i) => data.subarray(i * c, (i + 1) * c))
  return Array.from({ length: c }, (_, j) => Float64Array.from({ length: r }, (_, i) => data[i * c + j]))
}

export async function parseUploadChannels(file: File, fsGiven?: number): Promise<ChannelSet | null> {
  try {
    const name = file.name.toLowerCase()
    let rows: Float64Array[] | null = null
    let fs = fsGiven
    if (name.endsWith('.npy')) {
      const { shape, data } = parseNpy(await file.arrayBuffer())
      rows = toChannels(shape, data)
    } else if (name.endsWith('.csv') || name.endsWith('.txt')) {
      const { rows: table, fsDetected } = parseCsv(await file.text())
      if (fs === undefined && fsDetected) fs = fsDetected
      const r = table.length
      const c = table[0].length
      const flat = new Float64Array(r * c)
      table.forEach((row, i) => row.forEach((v, j) => (flat[i * c + j] = v)))
      rows = toChannels([r, c], flat)
    } else return null
    if (!rows) return null
    const rate = fs ?? 100
    const picked = rows.length === 27 ? rows.slice(22, 27) : rows
    const ids = Z24_SETS[picked.length]
    if (!ids) return null
    const channels = picked.map((y, i) => ({ id: ids[i], ...decimate(bandpass(Float64Array.from(y), rate), rate) }))
    return { channels, source: 'upload', note: 'Your file, band-passed 0.5 to 30 Hz in the browser for display only. The diagnosis itself uses the server-side filter.' }
  } catch {
    return null
  }
}

export function apiChannel(signal: { t: number[]; y: number[] }): ChannelSet {
  return {
    channels: [{ id: 22, t: Float64Array.from(signal.t), y: Float64Array.from(signal.y) }],
    source: 'api',
    note: 'Sensor 22 as returned by the API, band-passed 0.5 to 30 Hz. Other channels are only shown for built-in recordings and .npy or .csv uploads.',
  }
}
