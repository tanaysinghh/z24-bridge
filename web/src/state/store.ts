import { create } from 'zustand'
import type { Prediction } from '../api'
import { catalog } from '../bridge/catalog'
import { prefersReducedMotion } from '../hooks'

export type View = 'aerial' | 'plan' | 'side' | 'front' | 'rear' | 'obliqueL' | 'obliqueR' | 'section' | 'under' | 'tour' | 'focus'
export type TimeOfDay = 'dawn' | 'noon' | 'dusk' | 'night'
export type PartId = 'abutK' | 'abutU' | 'colsK' | 'colsU' | 'pierK' | 'pierU' | 'span1' | 'span2' | 'span3' | 'tendons' | 'anchorsK' | 'approachK' | 'approachU' | 'highway'
export type ApiStatus = 'idle' | 'waking' | 'online' | 'error'
export type Quality = 'high' | 'medium' | 'low'
export type CollapsePhase = 'idle' | 'falling' | 'settled'

export const VIEWS: { id: View; label: string; key: string; hint: string }[] = [
  { id: 'aerial', label: 'Aerial', key: '1', hint: 'High oblique overview' },
  { id: 'plan', label: 'Plan', key: '2', hint: 'Top-down orthographic plan' },
  { id: 'side', label: 'Side elevation', key: '3', hint: 'Orthographic, with dimension lines' },
  { id: 'front', label: 'Front', key: '4', hint: 'Along the deck from Koppigen' },
  { id: 'rear', label: 'Rear', key: '5', hint: 'Along the deck from Utzenstorf' },
  { id: 'obliqueL', label: 'Left oblique', key: '6', hint: 'Three-quarter view, south side' },
  { id: 'obliqueR', label: 'Right oblique', key: '7', hint: 'Three-quarter view, north side' },
  { id: 'section', label: 'Cross-section', key: '8', hint: 'Box girder cutaway at midspan' },
  { id: 'under', label: 'Underdeck', key: '9', hint: 'Inspection view of the soffit' },
  { id: 'tour', label: 'Fly-through', key: '0', hint: 'Cinematic tour, auto-plays' },
  { id: 'focus', label: 'Damage focus', key: 'F', hint: 'Flies to the damaged element' },
]

export const TIMES: { id: TimeOfDay; label: string }[] = [
  { id: 'dawn', label: 'Dawn' },
  { id: 'noon', label: 'Noon' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'night', label: 'Night' },
]

const ORDER = [...catalog.scenarios].sort((a, b) => a.dsi - b.dsi || a.label - b.label)
export const MAX_DSI = Math.max(...catalog.scenarios.map((s) => s.dsi))

export function scenarioForDsi(v: number) {
  let best = ORDER[0]
  let gap = Infinity
  for (const s of ORDER) {
    const d = Math.abs(s.dsi - v)
    if (d <= gap + 1e-9) {
      best = s
      gap = d
    }
  }
  return best
}

type State = {
  dsi: number
  scenario: number
  prediction: Prediction | null
  sampleId: string | null
  ghost: boolean
  view: View
  viewNonce: number
  time: TimeOfDay
  blueprint: boolean
  xray: boolean
  heroPaused: boolean
  ambient: boolean
  slowmo: boolean
  collapseRun: number
  collapsePhase: CollapsePhase
  hoverPart: PartId | null
  selectedPart: PartId | null
  hoverClass: number | null
  api: ApiStatus
  apiSince: number
  quality: Quality
  fps: number
  palette: boolean
  tour: boolean
  tourStep: number
  heroReady: boolean
  fallback: boolean
  setFallback: (v: boolean) => void
  setDsi: (v: number) => void
  setScenario: (label: number) => void
  setPrediction: (p: Prediction | null, sampleId?: string | null) => void
  setGhost: (v: boolean) => void
  setView: (v: View) => void
  setTime: (t: TimeOfDay) => void
  toggleBlueprint: () => void
  toggleXray: () => void
  setHeroPaused: (v: boolean) => void
  setAmbient: (v: boolean) => void
  setSlowmo: (v: boolean) => void
  replayCollapse: () => void
  setCollapsePhase: (p: CollapsePhase) => void
  resetScene: () => void
  setHoverPart: (p: PartId | null) => void
  selectPart: (p: PartId | null) => void
  setHoverClass: (c: number | null) => void
  setApi: (s: ApiStatus) => void
  setQuality: (q: Quality) => void
  setFps: (f: number) => void
  setPalette: (v: boolean) => void
  setTour: (v: boolean) => void
  setTourStep: (n: number) => void
  setHeroReady: (v: boolean) => void
}

const clamp = (v: number) => Math.min(MAX_DSI, Math.max(0, v))

function initialQuality(): Quality {
  try {
    const coarse = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760
    if (coarse) return 'low'
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return 'low'
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const r = (info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '') + ' ' + String(gl.getParameter(gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    if (/swiftshader|llvmpipe|software/i.test(r)) return 'low'
    if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro/i.test(r)) return 'high'
    return 'medium'
  } catch {
    return 'medium'
  }
}

export const useStore = create<State>((set, get) => ({
  dsi: 0,
  scenario: ORDER[0].label,
  prediction: null,
  sampleId: null,
  ghost: true,
  view: 'aerial',
  viewNonce: 0,
  time: 'dusk',
  blueprint: false,
  xray: false,
  heroPaused: false,
  ambient: !prefersReducedMotion(),
  slowmo: false,
  collapseRun: 0,
  collapsePhase: 'idle',
  hoverPart: null,
  selectedPart: null,
  hoverClass: null,
  api: 'idle',
  apiSince: performance.now(),
  quality: initialQuality(),
  fps: 60,
  palette: false,
  tour: false,
  tourStep: 0,
  heroReady: false,
  fallback: false,
  setFallback: (fallback) => set({ fallback }),
  setDsi: (v) => {
    const dsi = clamp(v)
    const s = scenarioForDsi(dsi)
    const atEnd = dsi >= MAX_DSI - 1e-9
    set((st) => ({ dsi, scenario: s.label, collapseRun: atEnd && st.dsi < MAX_DSI - 1e-9 ? st.collapseRun + 1 : st.collapseRun, collapsePhase: atEnd ? st.collapsePhase : 'idle' }))
  },
  setScenario: (label) => {
    const s = catalog.scenarios.find((x) => x.label === label)
    if (!s) return
    const atEnd = s.dsi >= MAX_DSI - 1e-9
    set((st) => ({ scenario: label, dsi: s.dsi, collapseRun: atEnd && st.scenario !== label ? st.collapseRun + 1 : st.collapseRun, collapsePhase: atEnd ? st.collapsePhase : 'idle' }))
  },
  setPrediction: (p, sampleId = null) => {
    set({ prediction: p, sampleId })
    if (!p) return
    const s = catalog.scenarios.find((x) => x.label === p.prediction.label)
    if (s) set({ scenario: s.label, dsi: s.dsi, collapsePhase: 'idle' })
  },
  setGhost: (ghost) => set({ ghost }),
  setView: (view) => set((st) => ({ view, viewNonce: st.viewNonce + 1 })),
  setTime: (time) => set({ time }),
  toggleBlueprint: () => set((st) => ({ blueprint: !st.blueprint })),
  toggleXray: () => set((st) => ({ xray: !st.xray })),
  setHeroPaused: (heroPaused) => set({ heroPaused }),
  setAmbient: (ambient) => set({ ambient }),
  setSlowmo: (slowmo) => set({ slowmo }),
  replayCollapse: () => {
    if (get().dsi < MAX_DSI - 1e-9) get().setDsi(MAX_DSI)
    else set((st) => ({ collapseRun: st.collapseRun + 1, collapsePhase: 'idle' }))
  },
  setCollapsePhase: (collapsePhase) => set({ collapsePhase }),
  resetScene: () => set((st) => ({ dsi: 0, scenario: ORDER[0].label, collapsePhase: 'idle', selectedPart: null, view: 'aerial', viewNonce: st.viewNonce + 1, blueprint: false })),
  setHoverPart: (hoverPart) => set({ hoverPart }),
  selectPart: (selectedPart) => set({ selectedPart }),
  setHoverClass: (hoverClass) => set({ hoverClass }),
  setApi: (api) => set((st) => (st.api === api ? st : { api, apiSince: performance.now() })),
  setQuality: (quality) => set({ quality }),
  setFps: (fps) => set({ fps }),
  setPalette: (palette) => set({ palette }),
  setTour: (tour) => set({ tour, tourStep: 0 }),
  setTourStep: (tourStep) => set({ tourStep }),
  setHeroReady: (heroReady) => set({ heroReady }),
}))

export const live = {
  scroll: 0,
  vibration: 0,
  signalTime: 0,
  pointer: { x: 0, y: 0 },
  shake: 0,
  cameraPos: [0, 0, 0] as [number, number, number],
  cameraTarget: [0, 0, 0] as [number, number, number],
  heading: 0,
  metersPerPx: 0.1,
  fogScale: 1,
  ortho: false,
}
