import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as RPointerEvent } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import type { Prediction } from '../api'
import type { ChannelSet } from '../signals'
import { live } from '../state/store'
import { useReducedMotion } from '../hooks'
import { niceTicks, useWidth } from '../components/chartUtils'
import { SectionHead } from '../ui/primitives'

const N_FFT = 256

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wr = Math.cos(ang)
    const wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1
      let ci = 0
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci
        const ai = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr
        re[i + k + len / 2] = re[i + k] - ar
        im[i + k + len / 2] = im[i + k] - ai
        re[i + k] += ar
        im[i + k] += ai
        const t = cr * wr - ci * wi
        ci = cr * wi + ci * wr
        cr = t
      }
    }
  }
}

function spectrumAt(y: Float64Array, center: number, fs: number) {
  const start = Math.max(0, Math.min(y.length - N_FFT, Math.round(center - N_FFT / 2)))
  const re = new Float64Array(N_FFT)
  const im = new Float64Array(N_FFT)
  let mean = 0
  for (let i = 0; i < N_FFT; i++) mean += y[start + i] ?? 0
  mean /= N_FFT
  for (let i = 0; i < N_FFT; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N_FFT - 1))
    re[i] = ((y[start + i] ?? 0) - mean) * w
  }
  fft(re, im)
  const f: number[] = []
  const db: number[] = []
  for (let k = 1; k < N_FFT / 2; k++) {
    f.push((k * fs) / N_FFT)
    db.push(10 * Math.log10(re[k] * re[k] + im[k] * im[k] + 1e-12))
  }
  return { f, db, start, end: start + N_FFT }
}

export function SignalLab({ set, prediction }: { set: ChannelSet | null; prediction: Prediction | null }) {
  const reduced = useReducedMotion()
  const [chosen, setChosen] = useState(22)
  const [cursor, setCursor] = useState(0)
  const [playing, setPlaying] = useState(false)
  const raf = useRef(0)
  const [wref, W] = useWidth(700)
  const [sref, SW] = useWidth(420)
  const channel = set?.channels.find((c) => c.id === chosen) ?? set?.channels[0]
  const fsEff = channel && channel.t.length > 1 ? 1 / (channel.t[1] - channel.t[0]) : 25
  const n = channel?.y.length ?? 0
  const duration = channel ? channel.t[n - 1] : 0
  const lim = useMemo(() => {
    if (!channel) return 1
    let m = 0
    for (const v of channel.y) m = Math.max(m, Math.abs(v))
    return m || 1
  }, [channel])

  useEffect(() => {
    setCursor(0)
    setPlaying(false)
  }, [set, chosen])

  useEffect(() => {
    const play = () => {
      setCursor(0)
      setPlaying(true)
    }
    window.addEventListener('vd:signal-play', play)
    return () => window.removeEventListener('vd:signal-play', play)
  }, [])

  useEffect(() => {
    if (!playing || !channel) return
    let last = performance.now()
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      setCursor((c) => {
        const next = c + dt * 4
        if (next >= duration) {
          setPlaying(false)
          return duration
        }
        return next
      })
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [playing, channel, duration])

  const idx = channel ? Math.min(n - 1, Math.max(0, Math.round((cursor / Math.max(duration, 1e-6)) * (n - 1)))) : 0
  useEffect(() => {
    if (!channel) return
    live.signalTime = cursor
    live.vibration = playing && !reduced ? channel.y[idx] / lim : 0
    return () => {
      live.vibration = 0
    }
  }, [cursor, playing, channel, idx, lim, reduced])

  const H = 230
  const pad = { l: 46, r: 10, t: 12, b: 30 }
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const sx = (t: number) => pad.l + (t / Math.max(duration, 1e-6)) * iw
  const sy = (v: number) => pad.t + (1 - (v + lim) / (2 * lim)) * ih
  const path = useMemo(() => {
    if (!channel) return ''
    let d = ''
    for (let i = 0; i < n; i++) d += `${i ? 'L' : 'M'}${sx(channel.t[i]).toFixed(1)},${sy(channel.y[i]).toFixed(1)}`
    return d
  }, [channel, W, lim])
  const spec = useMemo(() => (channel ? spectrumAt(channel.y, idx, fsEff) : null), [channel, idx, fsEff])
  const scrub = (e: RPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const t = ((e.clientX - r.left - pad.l) / iw) * duration
    setCursor(Math.max(0, Math.min(duration, t)))
  }

  const SH = 230
  const sp = { l: 44, r: 10, t: 12, b: 30 }
  const siw = SW - sp.l - sp.r
  const sih = SH - sp.t - sp.b
  const fmax = fsEff / 2
  const dbs = spec ? spec.db : []
  const dmax = dbs.length ? Math.max(...dbs) : 0
  const dmin = dmax - 60
  const fx = (f: number) => sp.l + (f / fmax) * siw
  const fy = (v: number) => sp.t + (1 - (Math.max(dmin, v) - dmin) / (dmax - dmin || 1)) * sih
  const specPath = spec ? spec.f.map((f, i) => `${i ? 'L' : 'M'}${fx(f).toFixed(1)},${fy(spec.db[i]).toFixed(1)}`).join('') : ''
  const peak = useMemo(() => {
    if (!spec) return null
    let best = -1
    for (let i = 0; i < spec.f.length; i++) if (spec.f[i] >= 1.5 && (best < 0 || spec.db[i] > spec.db[best])) best = i
    return best >= 0 ? spec.f[best] : null
  }, [spec])
  const api = prediction?.spectrum
  const apiPath = useMemo(() => {
    if (!api || chosen !== 22) return ''
    const amax = Math.max(...api.db)
    const amin = amax - 60
    return api.f
      .map((f, i) => (f <= fmax ? `${i ? 'L' : 'M'}${fx(f).toFixed(1)},${(sp.t + (1 - (Math.max(amin, api.db[i]) - amin) / 60) * sih).toFixed(1)}` : ''))
      .filter(Boolean)
      .join('')
      .replace(/^L/, 'M')
  }, [api, chosen, SW, fmax])

  return (
    <section className="section" id="signal" aria-labelledby="signal-h">
      <SectionHead kicker="02 · Signal" title="Listen to the bridge" id="signal-h">
        Scrub or play the band-passed acceleration. The spectrum follows the cursor, and the bridge above vibrates in step with the trace while it plays.
      </SectionHead>
      {!set || !channel ? (
        <div className="panel card" style={{ minHeight: 180, display: 'grid', placeItems: 'center', color: 'var(--color-muted)' }}>
          Run a diagnosis to load its recording here.
        </div>
      ) : (
        <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 8fr) minmax(0, 5fr)', gap: 16 }} data-stack>
          <div className="panel card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
              <div className="seg" role="group" aria-label="Accelerometer channel">
                {[22, 23, 24, 25, 26].map((c) => (
                  <button key={c} type="button" aria-pressed={chosen === c} disabled={!set.channels.some((x) => x.id === c)} onClick={() => setChosen(c)}>
                    Ch {c}
                  </button>
                ))}
              </div>
              <button type="button" className="btn" onClick={() => (cursor >= duration ? (setCursor(0), setPlaying(true)) : setPlaying((p) => !p))} aria-pressed={playing}>
                {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? 'Pause' : 'Play at 4×'}
              </button>
              <button type="button" className="btn btn-icon" aria-label="Rewind" onClick={() => (setCursor(0), setPlaying(false))}>
                <RotateCcw size={16} />
              </button>
              <span className="num" style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--color-ink-2)' }}>
                t = {cursor.toFixed(1)} s · a = {channel.y[idx].toFixed(3)}
              </span>
            </div>
            <div ref={wref}>
              <svg className="chart" width={W} height={H} role="slider" tabIndex={0} aria-label="Signal scrubber" aria-valuemin={0} aria-valuemax={duration} aria-valuenow={cursor} aria-valuetext={`${cursor.toFixed(1)} seconds`}
                onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), scrub(e), setPlaying(false))}
                onPointerMove={(e) => e.buttons && scrub(e)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') setCursor((c) => Math.min(duration, c + 1))
                  if (e.key === 'ArrowLeft') setCursor((c) => Math.max(0, c - 1))
                  if (e.key === ' ') (e.preventDefault(), setPlaying((p) => !p))
                }}
                style={{ cursor: 'ew-resize', touchAction: 'none' }}
              >
                <g className="grid">
                  {niceTicks(0, duration, W < 480 ? 4 : 8).map((t) => (
                    <g key={t}>
                      <line x1={sx(t)} x2={sx(t)} y1={pad.t} y2={pad.t + ih} />
                      <text x={sx(t)} y={H - 10} textAnchor="middle">
                        {t}s
                      </text>
                    </g>
                  ))}
                  {niceTicks(-lim, lim, 4).map((v) => (
                    <text key={v} x={pad.l - 8} y={sy(v) + 4} textAnchor="end">
                      {Math.abs(v) < 1e-9 ? 0 : v.toPrecision(2)}
                    </text>
                  ))}
                </g>
                {spec && <rect x={sx(channel.t[spec.start] ?? 0)} y={pad.t} width={Math.max(2, sx(channel.t[Math.min(n - 1, spec.end)] ?? 0) - sx(channel.t[spec.start] ?? 0))} height={ih} fill="rgb(92 200 230 / 0.08)" />}
                <path d={path} fill="none" stroke="rgb(195 204 216 / 0.35)" strokeWidth={1} />
                <path d={path} fill="none" stroke="#5cc8e6" strokeWidth={1.2} clipPath="url(#played)" />
                <clipPath id="played">
                  <rect x={0} y={0} width={sx(cursor)} height={H} />
                </clipPath>
                <line x1={sx(cursor)} x2={sx(cursor)} y1={pad.t - 4} y2={pad.t + ih} stroke="#e8edf4" strokeWidth={1.2} />
                <circle cx={sx(cursor)} cy={sy(channel.y[idx])} r={4} fill="#e8edf4" />
              </svg>
            </div>
            <p className="caption">{set.note}</p>
          </div>
          <div className="panel card">
            <span className="sc">Live spectrum · Hann window, {N_FFT} samples around the cursor</span>
            <div ref={sref}>
              <svg className="chart" width={SW} height={SH} role="img" aria-label={`Spectrum; peak near ${peak?.toFixed(2)} Hz`}>
                <g className="grid">
                  {niceTicks(0, fmax, 5).map((f) => (
                    <g key={f}>
                      <line x1={fx(f)} x2={fx(f)} y1={sp.t} y2={sp.t + sih} />
                      <text x={fx(f)} y={SH - 10} textAnchor="middle">
                        {f} Hz
                      </text>
                    </g>
                  ))}
                </g>
                {apiPath && <path d={apiPath} fill="none" stroke="#e4b84a" strokeWidth={1} strokeDasharray="4 3" opacity={0.8} />}
                <path d={specPath} fill="none" stroke="#5cc8e6" strokeWidth={1.6} />
                {peak && (
                  <g>
                    <line x1={fx(peak)} x2={fx(peak)} y1={sp.t} y2={sp.t + sih} stroke="#e8edf4" strokeDasharray="2 3" opacity={0.6} />
                    <text x={fx(peak) + 6} y={sp.t + 12} style={{ fill: '#e8edf4' }} className="val">
                      {peak.toFixed(2)} Hz
                    </text>
                  </g>
                )}
              </svg>
            </div>
            <div className="legend" style={{ marginTop: 6 }}>
              <span>
                <i style={{ background: '#5cc8e6' }} />
                Live FFT of the trace (display rate {fsEff.toFixed(0)} Hz)
              </span>
              {apiPath && (
                <span>
                  <i style={{ background: 'transparent', borderTop: '2px dashed #e4b84a', height: 0, borderRadius: 0 }} />
                  API Welch spectrum, full 100 Hz
                  {api?.first_mode_hz ? ` · first mode ${api.first_mode_hz.toFixed(2)} Hz` : ''}
                </span>
              )}
            </div>
            <p className="caption">The display trace is decimated, so the live spectrum stops at {fmax.toFixed(1)} Hz; the API spectrum is computed server-side on the full-rate signal.</p>
          </div>
        </div>
      )}
    </section>
  )
}
