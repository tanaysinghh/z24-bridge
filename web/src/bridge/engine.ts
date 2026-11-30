import type { DamageState, PartId, PartInfo, Tier } from './scenarios'
import { NO_DAMAGE, tierFor } from './scenarios'

export type BridgeParams = DamageState & { dsi: number; collapse: number; vib: number; asm: number }

export const REST: BridgeParams = { ...NO_DAMAGE, dsi: 0, collapse: 0, vib: 0, asm: 1 }

export type BridgeOptions = {
  tiers: Tier[]
  spans: number[]
  totalTendons: number
  anchors: number
  parts?: Record<PartId, PartInfo>
  label?: string
  badge?: string
  interactive?: boolean
  showSpans?: boolean
}

export type SetOptions = { animate?: boolean; duration?: number }

export type BridgeController = {
  set: (target: Partial<BridgeParams>, opts?: SetOptions) => void
  get: () => BridgeParams
  replay: (from: Partial<BridgeParams>, to: Partial<BridgeParams>, opts?: SetOptions) => void
  assembleLoop: (on: boolean) => void
  reducedMotion: () => boolean
  onSettle: (cb: () => void) => void
  destroy: () => void
}

const NS = 'http://www.w3.org/2000/svg'
const W = 1000
const H = 360
const X0 = 46
const X3 = 954
const DT = 132
const DH = 40
const DB = DT + DH
const GY = 292
const HINGE = 9
const KEYS = Object.keys(REST) as (keyof BridgeParams)[]
const FALLBACK_TIERS = ['#0f766e', '#4d7c0f', '#a16207', '#c2410c', '#b91c1c']

type Tween = { from: number; to: number; start: number; dur: number; linear: boolean }

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element) {
  const node = document.createElementNS(NS, tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v))
  if (parent) parent.appendChild(node)
  return node
}

function div(cls: string, parent?: Element, text?: string) {
  const node = document.createElement('div')
  node.className = cls
  if (text) node.textContent = text
  if (parent) parent.appendChild(node)
  return node
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (t: number) => {
  const x = clamp(t)
  return x * x * (3 - 2 * x)
}
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const fall = (c: number) => (c < 0.8 ? Math.pow(c / 0.8, 2) : 1 - 0.035 * Math.sin(((c - 0.8) / 0.2) * Math.PI))
const f1 = (n: number) => n.toFixed(1)

function hexToRgb(hex: string) {
  const h = hex.trim().replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mix(a: string, b: string, t: number) {
  const x = hexToRgb(a)
  const y = hexToRgb(b)
  const lin = (c: number) => Math.pow(c / 255, 2.2)
  const out = x.map((c, i) => Math.round(255 * Math.pow(lin(c) + (lin(y[i]) - lin(c)) * t, 1 / 2.2)))
  return `rgb(${out[0]},${out[1]},${out[2]})`
}

function jitter(seed: number) {
  const s = Math.sin(seed * 12.9898) * 43758.5453
  return s - Math.floor(s)
}

export function createBridge(host: HTMLElement, options: BridgeOptions): BridgeController {
  const spans = options.spans.length === 3 ? options.spans : [1, 2, 1]
  const total = spans[0] + spans[1] + spans[2]
  const scale = (X3 - X0) / total
  const PA = X0 + spans[0] * scale
  const PB = X0 + (spans[0] + spans[1]) * scale
  const MID = (PA + PB) / 2
  const nT = Math.max(options.totalTendons, 1)
  const nAnchorsPerEnd = Math.max(2, Math.ceil(Math.max(options.anchors, 2) / 2) * 2)
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  let reduced = media.matches
  const css = getComputedStyle(host)
  const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback
  const tierColors = options.tiers.length ? options.tiers.map((_, i) => token(`--color-tier-${i}`, FALLBACK_TIERS[i] ?? FALLBACK_TIERS[4])) : FALLBACK_TIERS
  const tierStops = options.tiers.length ? options.tiers.map((t, i) => ({ at: (t.lower + Math.min(t.upper, 1)) / 2, color: tierColors[i] })) : FALLBACK_TIERS.map((c, i) => ({ at: (i + 0.5) / 5, color: c }))
  const C = {
    ink: token('--color-ink', '#0f172a'),
    muted: token('--color-muted', '#475569'),
    line: token('--color-line', '#e2e8f0'),
    line2: token('--color-line-2', '#cbd5e1'),
    surface: token('--color-surface', '#ffffff'),
    surface2: token('--color-surface-2', '#f8fafc'),
    steel: token('--color-steel', '#94a3b8'),
    ground: token('--color-ground', '#e7e5e4'),
    groundLine: token('--color-ground-line', '#a8a29e'),
    accent: token('--color-accent', '#1d4ed8'),
    critical: tierColors[tierColors.length - 1],
  }
  const severityColor = (d: number) => {
    if (d <= tierStops[0].at) return tierStops[0].color
    for (let i = 1; i < tierStops.length; i++) {
      if (d <= tierStops[i].at) return mix(tierStops[i - 1].color, tierStops[i].color, (d - tierStops[i - 1].at) / (tierStops[i].at - tierStops[i - 1].at))
    }
    return tierStops[tierStops.length - 1].color
  }

  host.classList.add('vdb')
  const stage = div('vdb-stage', host)
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'vdb-svg', role: 'img', preserveAspectRatio: 'xMidYMid meet' }, stage)
  const title = svg('title', {}, root)
  const uid = `vdb${Math.random().toString(36).slice(2, 8)}`
  const defs = svg('defs', {}, root)
  const clip = svg('clipPath', { id: `${uid}-clip`, clipPathUnits: 'userSpaceOnUse' }, defs)
  const clipRect = svg('rect', { x: -2000, y: -2000, width: 6000, height: 6000 }, clip)
  const hatch = svg('pattern', { id: `${uid}-hatch`, width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs)
  svg('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: C.groundLine, 'stroke-width': 1, opacity: 0.35 }, hatch)

  const scene = svg('g', {}, root)
  const gGround = svg('g', {}, scene)
  const groundFill = svg('path', { fill: C.ground }, gGround)
  const groundHatch = svg('path', { fill: `url(#${uid}-hatch)` }, gGround)
  const groundLine = svg('path', { fill: 'none', stroke: C.groundLine, 'stroke-width': 1.5 }, gGround)

  const gAbutL = svg('g', {}, scene)
  svg('path', { d: `M${X0 - 30},${DB + 2} L${X0 + 2},${DB + 2} L${X0 + 2},${GY + 18} L${X0 - 40},${GY + 18} Z`, fill: C.surface2, stroke: C.muted, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, gAbutL)
  const gAbutR = svg('g', {}, scene)
  svg('path', { d: `M${X3 - 2},${DB + 2} L${X3 + 30},${DB + 2} L${X3 + 40},${GY + 18} L${X3 - 2},${GY + 18} Z`, fill: C.surface2, stroke: C.muted, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, gAbutR)
  const rubble = svg('g', { opacity: 0 }, scene)
  for (let i = 0; i < 7; i++) svg('circle', { cx: X3 + 8 + jitter(i + 3) * 36, cy: GY + 4 + jitter(i + 9) * 10, r: 2 + jitter(i) * 3, fill: C.groundLine }, rubble)

  const makePier = () => {
    const g = svg('g', {}, scene)
    const equip = svg('g', { opacity: 0 }, g)
    const footing = svg('rect', { rx: 2, fill: C.surface2, stroke: C.muted, 'stroke-width': 1.5 }, g)
    const column = svg('path', { fill: C.surface, stroke: C.muted, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, g)
    const bearing = svg('g', {}, g)
    const bl = svg('path', { fill: C.line, stroke: C.muted, 'stroke-width': 1.2 }, bearing)
    const br = svg('path', { fill: C.line, stroke: C.muted, 'stroke-width': 1.2 }, bearing)
    return { g, equip, footing, column, bearing, bl, br }
  }
  const pierA = makePier()
  const pierB = makePier()
  for (const dx of [-32, 24]) {
    svg('rect', { x: PA + dx, y: GY - 16, width: 8, height: 16, rx: 1.5, fill: C.accent, opacity: 0.85 }, pierA.equip)
    svg('rect', { x: PA + dx - 2, y: GY - 18, width: 12, height: 3, rx: 1, fill: C.accent }, pierA.equip)
  }
  const gap = svg('path', { fill: 'none', stroke: C.critical, 'stroke-width': 1.4, 'stroke-dasharray': '3 2', opacity: 0 }, scene)
  const settleMark = svg('g', { opacity: 0 }, scene)
  const settleRef = svg('line', { stroke: C.muted, 'stroke-width': 1, 'stroke-dasharray': '4 3' }, settleMark)
  const settleArrow = svg('path', { fill: 'none', stroke: C.ink, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, settleMark)

  const makePiece = () => {
    const g = svg('g', { 'clip-path': `url(#${uid}-clip)` }, scene)
    const fill = svg('path', { 'fill-opacity': 0.1, stroke: 'none' }, g)
    const spall = svg('g', {}, g)
    const tendons = svg('g', { fill: 'none', 'stroke-linecap': 'round' }, g)
    const anchors = svg('g', {}, g)
    const cracks = svg('g', { fill: 'none', stroke: C.ink, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g)
    const outline = svg('path', { fill: 'none', 'stroke-width': 2, 'stroke-linejoin': 'round' }, g)
    return { g, fill, spall, tendons, anchors, cracks, outline }
  }
  const sideL = makePiece()
  const mainL = makePiece()
  const mainR = makePiece()
  const sideR = makePiece()
  const pieceAt = (x: number) => (x <= PA ? sideL : x <= MID ? mainL : x < PB ? mainR : sideR)

  const lanes = Array.from({ length: nT }, (_, i) => (i - (nT - 1) / 2) * (22 / Math.max(nT - 1, 1)))
  const snapOrder = Array.from({ length: nT }, (_, i) => i).sort((a, b) => jitter(a + 0.5) - jitter(b + 0.5))
  const rank = new Map(snapOrder.map((t, i) => [t, i]))
  const tendonPaths = lanes.map(() => ({
    sl: svg('path', { 'stroke-width': 1 }, sideL.tendons),
    ml: svg('path', { 'stroke-width': 1 }, mainL.tendons),
    mr: svg('path', { 'stroke-width': 1 }, mainR.tendons),
    sr: svg('path', { 'stroke-width': 1 }, sideR.tendons),
  }))
  const anchorEls = Array.from({ length: nAnchorsPerEnd * 2 }, (_, i) => {
    const piece = i % 2 === 0 ? sideL : sideR
    return svg('rect', { width: 5, height: 6, rx: 1 }, piece.anchors)
  })

  const crackDefs: { x: number; top: boolean; th: number; seed: number }[] = []
  const mainOffsets = [0, -0.09, 0.09, -0.17, 0.17, -0.25, 0.25, -0.33, 0.33]
  mainOffsets.forEach((o, i) => crackDefs.push({ x: MID + o * (PB - PA), top: false, th: 0.15 + i * 0.07, seed: i + 1 }))
  ;[PA - 10, PA + 14, PB + 10, PB - 14, PA - 28, PB + 28].forEach((x, i) => crackDefs.push({ x, top: true, th: 0.35 + i * 0.09, seed: i + 21 }))
  ;[X0 + (PA - X0) * 0.48, X3 - (X3 - PB) * 0.48].forEach((x, i) => crackDefs.push({ x, top: false, th: 0.6 + i * 0.12, seed: i + 41 }))
  const crackEls = crackDefs.map((c) => svg('path', { 'stroke-width': 1 }, pieceAt(c.x).cracks))

  const spallOffsets = [-0.06, 0.07, -0.19, 0.2, -0.32, 0.33]
  const spallEls = spallOffsets.map((_, i) => {
    const g = svg('g', {}, mainL.spall)
    const patch = svg('path', { fill: C.surface, stroke: C.ink, 'stroke-width': 1 }, g)
    const bar = svg('line', { stroke: C.critical, 'stroke-width': 1.2, 'stroke-dasharray': '2 2' }, g)
    if (spallOffsets[i] > 0) mainR.spall.appendChild(g)
    return { g, patch, bar }
  })

  const debris = svg('g', {}, scene)
  const debrisEls = Array.from({ length: 16 }, (_, i) => svg('rect', { width: 3 + jitter(i) * 5, height: 3 + jitter(i + 7) * 4, rx: 1, fill: C.muted }, debris))
  const dust = svg('g', {}, scene)
  const dustEls = Array.from({ length: 5 }, () => svg('ellipse', { fill: C.groundLine }, dust))

  const hits = svg('g', { class: 'vdb-hits' }, root)
  const overlay = div('vdb-overlay', stage)
  if (options.badge !== '') div('vdb-badge', overlay, options.badge ?? 'Illustrative · not to scale')
  if (options.showSpans !== false && options.spans.length === 3) {
    const marks = div('vdb-spans', overlay)
    const xs = [X0, PA, PB, X3]
    spans.forEach((len, i) => {
      const m = div('vdb-span', marks, `${len} m`)
      m.style.left = `${((xs[i] + xs[i + 1]) / 2 / W) * 100}%`
    })
  }
  const tip = div('vdb-tip', stage)
  tip.id = `${uid}-tip`
  tip.setAttribute('role', 'tooltip')
  tip.hidden = true
  const tipTitle = div('vdb-tip-title', tip)
  const tipBody = div('vdb-tip-body', tip)

  let current: BridgeParams = { ...REST }
  const tweens = new Map<keyof BridgeParams, Tween>()
  let raf = 0
  let settleCbs: (() => void)[] = []
  let loop = false
  let loopStart = 0
  let pinned: PartId | null = null

  const deflect = (x: number, p: BridgeParams, t: number) => {
    const sag = 22 * Math.pow(p.dsi, 1.25)
    let w = 0
    if (x <= PA) {
      const u = (x - X0) / (PA - X0)
      w += -0.18 * sag * Math.sin(Math.PI * u)
      w += smooth(u) * (p.settle * 0.3 - p.tilt * 5)
    } else if (x <= PB) {
      const u = (x - PA) / (PB - PA)
      w += sag * Math.sin(Math.PI * u)
      w += smooth(1 - u) * (p.settle * 0.3 - p.tilt * 5)
      w += p.hinge * 3 * smooth(1 - u * 2)
    } else {
      const u = (x - PB) / (X3 - PB)
      w += -0.18 * sag * Math.sin(Math.PI * u)
      w += smooth(u) * p.slide * 12
    }
    if (p.vib > 0) {
      const mode = x <= PA ? -0.35 * Math.sin((Math.PI * (x - X0)) / (PA - X0)) : x <= PB ? Math.sin((Math.PI * (x - PA)) / (PB - PA)) : -0.35 * Math.sin((Math.PI * (x - PB)) / (X3 - PB))
      w += p.vib * mode * Math.sin(t * 2 * Math.PI * 0.9)
    }
    return w
  }

  const tendonProfile = (x: number) => {
    if (x <= PA) {
      const u = (x - X0) / (PA - X0)
      return 3.6 * u * (1 - u) - u * u * u
    }
    if (x <= PB) return -Math.cos((2 * Math.PI * (x - PA)) / (PB - PA))
    const u = (X3 - x) / (X3 - PB)
    return 3.6 * u * (1 - u) - u * u * u
  }

  const xsFor = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)

  const piecePaths = (a: number, b: number, p: BridgeParams, t: number, closed: boolean) => {
    const xs = xsFor(a, b, 24)
    const top = xs.map((x) => [x, DT + deflect(x, p, t)])
    const bot = xs.map((x) => [x, DB + deflect(x, p, t)]).reverse()
    const pt = (q: number[]) => `${f1(q[0])},${f1(q[1])}`
    const fill = `M${top.map(pt).join('L')}L${bot.map(pt).join('L')}Z`
    const rightEdge = closed || b === X3
    const leftEdge = closed || a === X0
    const outline = `M${top.map(pt).join('L')}${rightEdge ? 'L' : 'M'}${bot.map(pt).join('L')}${leftEdge ? 'Z' : ''}`
    return { fill, outline }
  }

  const render = (now: number) => {
    const p = current
    const t = now / 1000
    const color = p.collapse > 0.01 ? C.critical : severityColor(p.dsi)
    const asm = p.asm
    const phase = (a: number, b: number) => smooth((asm - a) / (b - a))

    const slump = (x: number) => p.slide * 14 * smooth((x - (X3 - 40)) / 80)
    const gx = xsFor(-10, W + 10, 50)
    const gTop = gx.map((x) => `${f1(x)},${f1(GY + slump(x))}`).join('L')
    groundFill.setAttribute('d', `M${gTop}L${W + 10},${H}L-10,${H}Z`)
    groundHatch.setAttribute('d', `M${gTop}L${W + 10},${H}L-10,${H}Z`)
    groundLine.setAttribute('d', `M${gTop}`)
    gGround.setAttribute('opacity', f1(phase(0, 0.08)))
    gAbutL.setAttribute('opacity', f1(phase(0.06, 0.2)))
    gAbutR.setAttribute('opacity', f1(phase(0.06, 0.2)))
    gAbutR.setAttribute('transform', `translate(${f1(p.slide * 5)},${f1(p.slide * 12)}) rotate(${f1(p.slide * 3)},${X3},${GY})`)
    rubble.setAttribute('opacity', f1(p.slide))

    const sPx = p.settle * 0.3
    const pierGeo = (pier: ReturnType<typeof makePier>, x: number, isA: boolean) => {
      const deckY = DB + deflect(x, p, t)
      const drop = isA ? sPx - p.tilt * 5 : 0
      const gapPx = isA ? p.hinge * 7 : 0
      const topY = deckY + HINGE + gapPx
      const baseY = GY + 2 + drop
      pier.footing.setAttribute('x', f1(x - 36))
      pier.footing.setAttribute('y', f1(baseY - 4))
      pier.footing.setAttribute('width', '72')
      pier.footing.setAttribute('height', '20')
      pier.column.setAttribute('d', `M${f1(x - 12)},${f1(topY)}L${f1(x + 12)},${f1(topY)}L${f1(x + 15)},${f1(baseY - 4)}L${f1(x - 15)},${f1(baseY - 4)}Z`)
      const split = isA ? p.hinge : 0
      pier.bl.setAttribute('d', `M${f1(x - 14)},${f1(deckY)}L${f1(x)},${f1(deckY)}L${f1(x)},${f1(deckY + HINGE)}L${f1(x - 11)},${f1(deckY + HINGE)}Z`)
      pier.br.setAttribute('d', `M${f1(x)},${f1(deckY)}L${f1(x + 14)},${f1(deckY)}L${f1(x + 11)},${f1(deckY + HINGE)}L${f1(x)},${f1(deckY + HINGE)}Z`)
      pier.bl.setAttribute('transform', `translate(${f1(-split * 4)},${f1(split * 2)}) rotate(${f1(-split * 10)},${f1(x)},${f1(deckY + HINGE)})`)
      pier.br.setAttribute('transform', `translate(${f1(split * 4)},${f1(split * 2)}) rotate(${f1(split * 10)},${f1(x)},${f1(deckY + HINGE)})`)
      pier.bl.setAttribute('fill', split > 0.05 ? mix(C.line, C.critical, 0.35 * split) : C.line)
      pier.br.setAttribute('fill', split > 0.05 ? mix(C.line, C.critical, 0.35 * split) : C.line)
      const rise = phase(isA ? 0.1 : 0.16, isA ? 0.34 : 0.4)
      const tilt = isA ? p.tilt * 4 : 0
      pier.g.setAttribute('transform', `rotate(${f1(tilt)},${f1(x)},${f1(baseY + 16)}) translate(0,${f1(baseY + 16)}) scale(1,${rise.toFixed(3)}) translate(0,${f1(-(baseY + 16))})`)
      pier.g.setAttribute('opacity', f1(Math.min(1, rise * 3)))
      if (isA) {
        pier.equip.setAttribute('opacity', f1(p.equip))
        pier.equip.setAttribute('transform', `translate(0,${f1(drop)})`)
        gap.setAttribute('d', `M${f1(x - 16)},${f1(deckY + HINGE + 1)}L${f1(x + 16)},${f1(deckY + HINGE + 1)}L${f1(x + 16)},${f1(topY)}L${f1(x - 16)},${f1(topY)}Z`)
        gap.setAttribute('opacity', f1(clamp(p.hinge * 1.4 - 0.2)))
        settleMark.setAttribute('opacity', f1(clamp(p.settle / 10)))
        settleRef.setAttribute('x1', f1(x + 40))
        settleRef.setAttribute('x2', f1(x + 92))
        settleRef.setAttribute('y1', f1(GY + 2))
        settleRef.setAttribute('y2', f1(GY + 2))
        settleArrow.setAttribute('d', `M${f1(x + 66)},${f1(GY + 4)}L${f1(x + 66)},${f1(GY + 2 + Math.max(sPx, 4))}M${f1(x + 61)},${f1(GY - 3 + Math.max(sPx, 4))}L${f1(x + 66)},${f1(GY + 2 + Math.max(sPx, 4))}L${f1(x + 71)},${f1(GY - 3 + Math.max(sPx, 4))}`)
      }
    }
    pierGeo(pierA, PA, true)
    pierGeo(pierB, PB, false)

    const cv = fall(p.collapse)
    const midY = DB + deflect(MID, p, t)
    const reach = MID - PA
    const theta = (Math.asin(clamp((GY - midY + 6) / reach, 0, 0.95)) * 180) / Math.PI
    const angle = cv * theta
    const aY = DB + deflect(PA, p, t)
    const bY = DB + deflect(PB, p, t)
    mainL.g.setAttribute('transform', `rotate(${f1(angle)},${f1(PA)},${f1(aY)})`)
    mainR.g.setAttribute('transform', `rotate(${f1(-angle)},${f1(PB)},${f1(bY)})`)

    const deckIn = phase(0.36, 0.72)
    clipRect.setAttribute('x', asm >= 1 ? '-2000' : f1(X0 - 40))
    clipRect.setAttribute('width', asm >= 1 ? '6000' : f1((X3 - X0 + 80) * deckIn))

    for (const [piece, a, b] of [
      [sideL, X0, PA],
      [mainL, PA, MID],
      [mainR, MID, PB],
      [sideR, PB, X3],
    ] as const) {
      const d = piecePaths(a, b, p, t, cv > 0.002)
      piece.fill.setAttribute('d', d.fill)
      piece.fill.setAttribute('fill', color)
      piece.outline.setAttribute('d', d.outline)
      piece.outline.setAttribute('stroke', color)
    }

    const tendonIn = phase(0.68, 0.95)
    const ruptured = p.tendons
    lanes.forEach((lane, i) => {
      const r = rank.get(i) ?? i
      const snap = smooth(clamp((ruptured - r) / 0.35))
      const recoil = snap * (22 + jitter(i + 2) * 26)
      const droop = snap * (4 + jitter(i + 5) * 5)
      const yAt = (x: number) => (DT + DB) / 2 + deflect(x, p, t) + tendonProfile(x) * 6 + lane
      const pathFor = (a: number, b: number, endX: number) => {
        const xs = xsFor(a, b, 36)
        return `M${xs
          .map((x) => {
            const near = 1 - clamp(Math.abs(x - endX) / 40)
            return `${f1(x)},${f1(yAt(x) + droop * near * near)}`
          })
          .join('L')}`
      }
      const el = tendonPaths[i]
      el.sl.setAttribute('d', pathFor(X0 + 4, PA, MID - recoil))
      el.ml.setAttribute('d', pathFor(PA, MID - recoil, MID - recoil))
      el.mr.setAttribute('d', pathFor(MID + recoil, PB, MID + recoil))
      el.sr.setAttribute('d', pathFor(PB, X3 - 4, MID + recoil))
      const stroke = snap > 0.02 ? C.critical : C.steel
      for (const node of [el.sl, el.ml, el.mr, el.sr]) {
        node.setAttribute('stroke', stroke)
        node.setAttribute('stroke-width', snap > 0.02 ? '1.5' : '0.7')
        node.setAttribute('opacity', f1(clamp(1 - cv * 1.6) * (snap > 0.02 ? 1 : 0.9)))
        if (asm < 1) {
          node.setAttribute('pathLength', '1')
          node.setAttribute('stroke-dasharray', '1 1')
          node.setAttribute('stroke-dashoffset', (1 - tendonIn).toFixed(3))
        } else if (node.hasAttribute('pathLength')) {
          node.removeAttribute('pathLength')
          node.removeAttribute('stroke-dasharray')
          node.removeAttribute('stroke-dashoffset')
        }
      }
    })

    anchorEls.forEach((el, i) => {
      const isLeft = i % 2 === 0
      const k = Math.floor(i / 2)
      const order = i
      const fail = smooth(clamp((p.anchors - order) / 0.5))
      const x = isLeft ? X0 - 2 : X3 - 3
      const y = (DT + DB) / 2 - 12 + (k * 24) / Math.max(nAnchorsPerEnd - 1, 1) + deflect(isLeft ? X0 : X3, p, t) - 3
      el.setAttribute('x', f1(x + (isLeft ? -1 : 1) * fail * 9))
      el.setAttribute('y', f1(y + fail * 5))
      el.setAttribute('fill', fail > 0.05 ? C.critical : C.muted)
      el.setAttribute('transform', `rotate(${f1((isLeft ? -1 : 1) * fail * 25)},${f1(x + 2.5)},${f1(y + 3)})`)
      el.setAttribute('opacity', f1(phase(0.7, 0.9)))
    })

    crackDefs.forEach((c, i) => {
      const grow = Math.max(clamp((p.dsi - c.th) / 0.22), c.x === MID ? cv : 0)
      const el = crackEls[i]
      if (grow <= 0.001) {
        el.setAttribute('d', '')
        return
      }
      const w = deflect(c.x, p, t)
      const len = DH * 0.82 * grow
      const y0 = c.top ? DT + w : DB + w
      const dir = c.top ? 1 : -1
      const pts = [`${f1(c.x)},${f1(y0)}`]
      for (let k = 1; k <= 4; k++) {
        const jx = (jitter(c.seed * 7 + k) - 0.5) * 6
        pts.push(`${f1(c.x + jx)},${f1(y0 + (dir * len * k) / 4)}`)
      }
      el.setAttribute('d', `M${pts.join('L')}`)
      el.setAttribute('stroke-width', (0.9 + 2.3 * clamp((p.dsi - c.th) / 0.55) + (c.x === MID ? cv * 2 : 0)).toFixed(2))
    })

    spallEls.forEach((s, i) => {
      const show = clamp(p.spall / 6 - i)
      s.g.setAttribute('opacity', f1(show))
      if (show <= 0) return
      const x = MID + spallOffsets[i] * (PB - PA)
      const y = DB + deflect(x, p, t)
      const wdt = 26
      const depth = 7
      const pts: string[] = []
      for (let k = 0; k <= 6; k++) {
        const xx = x - wdt / 2 + (wdt * k) / 6
        const yy = y - (k === 0 || k === 6 ? 0 : depth * (0.6 + jitter(i * 11 + k) * 0.6))
        pts.push(`${f1(xx)},${f1(yy)}`)
      }
      s.patch.setAttribute('d', `M${pts.join('L')}Z`)
      s.bar.setAttribute('x1', f1(x - wdt / 2 + 4))
      s.bar.setAttribute('x2', f1(x + wdt / 2 - 4))
      s.bar.setAttribute('y1', f1(y - 3))
      s.bar.setAttribute('y2', f1(y - 3))
    })

    const showDebris = p.collapse > 0.02
    debris.setAttribute('opacity', showDebris ? '1' : '0')
    dust.setAttribute('opacity', showDebris ? '1' : '0')
    if (showDebris) {
      const c = clamp(p.collapse)
      debrisEls.forEach((el, i) => {
        const vx = (jitter(i + 1) - 0.5) * 90
        const lift = jitter(i + 13) * 30
        const g = 300
        const x = MID + vx * c
        const y = Math.min(GY - 4, midY - lift * c + g * c * c)
        el.setAttribute('x', f1(x))
        el.setAttribute('y', f1(y))
        el.setAttribute('transform', `rotate(${f1(jitter(i + 4) * 360 * c)},${f1(x)},${f1(y)})`)
      })
      const puff = clamp((p.collapse - 0.6) / 0.4)
      dustEls.forEach((el, i) => {
        el.setAttribute('cx', f1(MID + (i - 2) * 34 * (0.4 + puff)))
        el.setAttribute('cy', f1(GY - 6 - jitter(i) * 6))
        el.setAttribute('rx', f1(18 + puff * (20 + i * 4)))
        el.setAttribute('ry', f1(6 + puff * 8))
        el.setAttribute('opacity', f1(puff * (0.35 - puff * 0.2)))
      })
    }

    const tier = tierFor(p.dsi, options.tiers)
    const label = `${options.label ?? 'Illustrative bridge'}: damage severity index ${p.dsi.toFixed(2)}${tier ? `, ${tier.name}` : ''}${p.collapse > 0.5 ? ', illustrative collapse' : ''}`
    if (title.textContent !== label) title.textContent = label
  }

  const step = (now: number) => {
    raf = 0
    let active = false
    for (const [key, tw] of tweens) {
      const u = tw.dur <= 0 ? 1 : clamp((now - tw.start) / tw.dur)
      const e = tw.linear ? u : easeInOut(u)
      current = { ...current, [key]: tw.from + (tw.to - tw.from) * e }
      if (u >= 1) tweens.delete(key)
      else active = true
    }
    if (loop && !reduced) {
      const cycle = 9000
      const local = (now - loopStart) % cycle
      current = { ...current, asm: clamp(local / 2600), vib: local > 2600 && local < 8200 ? 3.5 * smooth((local - 2600) / 900) * (1 - smooth((local - 7400) / 800)) : 0 }
      stage.style.opacity = local > 8400 ? f1(1 - (local - 8400) / 600) : local < 200 ? f1(local / 200) : '1'
      active = true
    }
    render(now)
    if (active || (current.vib > 0 && !reduced)) raf = requestAnimationFrame(step)
    else {
      const cbs = settleCbs
      settleCbs = []
      cbs.forEach((cb) => cb())
    }
  }

  const kick = () => {
    if (!raf) raf = requestAnimationFrame(step)
  }

  const defaultDur = (key: keyof BridgeParams, delta: number) => {
    if (key === 'tendons') return 520 * Math.abs(delta) + 200
    if (key === 'anchors') return 420 * Math.abs(delta) + 200
    if (key === 'collapse') return 1700
    if (key === 'settle' || key === 'slide' || key === 'tilt') return 1100
    if (key === 'asm') return 2400
    return 900
  }

  const set = (target: Partial<BridgeParams>, opts: SetOptions = {}) => {
    const animate = opts.animate !== false && !reduced
    const now = performance.now()
    for (const key of KEYS) {
      const to = target[key]
      if (to === undefined) continue
      const from = current[key]
      if (!animate) {
        tweens.delete(key)
        current = { ...current, [key]: to }
        continue
      }
      if (Math.abs(to - from) < 1e-6 && !tweens.has(key)) continue
      const dur = opts.duration ?? defaultDur(key, to - from)
      tweens.set(key, { from, to, start: now, dur, linear: key === 'tendons' || key === 'anchors' })
    }
    if (reduced) current = { ...current, vib: 0 }
    kick()
  }

  const replay = (from: Partial<BridgeParams>, to: Partial<BridgeParams>, opts?: SetOptions) => {
    set(from, { animate: false })
    requestAnimationFrame(() => set(to, opts))
  }

  const assembleLoop = (on: boolean) => {
    loop = on
    loopStart = performance.now()
    stage.style.opacity = '1'
    if (!on || reduced) {
      current = { ...current, asm: 1, vib: 0 }
      kick()
      return
    }
    kick()
  }

  const parts = options.parts
  const showTip = (id: PartId, anchor: { x: number; y: number }) => {
    if (!parts) return
    tipTitle.textContent = parts[id].title
    tipBody.textContent = parts[id].body
    tip.hidden = false
    const rect = stage.getBoundingClientRect()
    const px = (anchor.x / W) * rect.width
    const py = (anchor.y / H) * rect.height
    const tw = Math.min(280, rect.width - 16)
    tip.style.width = `${tw}px`
    tip.style.left = `${clamp(px - tw / 2, 8, rect.width - tw - 8)}px`
    const below = py < rect.height * 0.45
    tip.style.top = below ? `${py + 14}px` : ''
    tip.style.bottom = below ? '' : `${rect.height - py + 14}px`
    hitEls.forEach((h, k) => h.classList.toggle('is-active', k === id))
  }
  const hideTip = (force = false) => {
    if (pinned && !force) return
    tip.hidden = true
    hitEls.forEach((h) => h.classList.remove('is-active'))
  }

  const hitEls = new Map<PartId, SVGElement>()
  if (parts && options.interactive !== false) {
    const zones: [PartId, string, { x: number; y: number }][] = [
      ['span1', `M${X0},${DT - 26}H${PA - 18}V${DB + 22}H${X0}Z`, { x: (X0 + PA) / 2, y: DT - 4 }],
      ['span2', `M${PA + 18},${DT - 26}H${PB - 18}V${DB + 22}H${PA + 18}Z`, { x: MID, y: DT - 4 }],
      ['span3', `M${PB + 18},${DT - 26}H${X3}V${DB + 22}H${PB + 18}Z`, { x: (PB + X3) / 2, y: DT - 4 }],
      ['tendons', `M${X0 + 6},${DT + 9}H${X3 - 6}V${DB - 9}H${X0 + 6}Z`, { x: MID + 120, y: DT + 10 }],
      ['abutL', `M${X0 - 44},${DB + 2}H${X0 + 4}V${GY + 20}H${X0 - 44}Z`, { x: X0, y: DB + 10 }],
      ['abutR', `M${X3 - 4},${DB + 2}H${X3 + 44}V${GY + 20}H${X3 - 4}Z`, { x: X3, y: DB + 10 }],
      ['pierA', `M${PA - 40},${DB + 20}H${PA + 40}V${GY + 30}H${PA - 40}Z`, { x: PA, y: DB + 40 }],
      ['pierB', `M${PB - 40},${DB + 20}H${PB + 40}V${GY + 30}H${PB - 40}Z`, { x: PB, y: DB + 40 }],
      ['hinge', `M${PA - 18},${DB - 2}H${PA + 18}V${DB + 20}H${PA - 18}Z`, { x: PA, y: DB + 8 }],
    ]
    for (const [id, d, anchor] of zones) {
      const el = svg('path', { d, class: 'vdb-hit', tabindex: 0, role: 'button', 'aria-label': `${parts[id].title}. ${parts[id].body}`, 'aria-describedby': tip.id }, hits)
      hitEls.set(id, el)
      el.addEventListener('pointerenter', (e) => {
        if ((e as PointerEvent).pointerType === 'mouse') showTip(id, anchor)
      })
      el.addEventListener('pointerleave', (e) => {
        if ((e as PointerEvent).pointerType === 'mouse') hideTip()
      })
      el.addEventListener('focus', () => showTip(id, anchor))
      el.addEventListener('blur', () => hideTip(true))
      el.addEventListener('click', () => {
        if (pinned === id) {
          pinned = null
          hideTip(true)
        } else {
          pinned = id
          showTip(id, anchor)
        }
      })
      el.addEventListener('keydown', (e) => {
        const k = (e as KeyboardEvent).key
        if (k === 'Escape') {
          pinned = null
          hideTip(true)
          ;(el as SVGElement & { blur: () => void }).blur()
        }
      })
    }
  }
  const onDocDown = (e: PointerEvent) => {
    if (pinned && !host.contains(e.target as Node)) {
      pinned = null
      hideTip(true)
    }
  }
  document.addEventListener('pointerdown', onDocDown)

  const onMedia = () => {
    reduced = media.matches
    if (reduced) {
      for (const [key, tw] of tweens) current = { ...current, [key]: tw.to }
      tweens.clear()
      current = { ...current, vib: 0, asm: 1 }
      stage.style.opacity = '1'
      kick()
    } else if (loop) assembleLoop(true)
  }
  media.addEventListener('change', onMedia)

  render(performance.now())

  return {
    set,
    get: () => ({ ...current }),
    replay,
    assembleLoop,
    reducedMotion: () => reduced,
    onSettle: (cb) => {
      settleCbs.push(cb)
      kick()
    },
    destroy: () => {
      cancelAnimationFrame(raf)
      media.removeEventListener('change', onMedia)
      document.removeEventListener('pointerdown', onDocDown)
      host.classList.remove('vdb')
      host.replaceChildren()
    },
  }
}
