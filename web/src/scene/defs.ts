import type { PartId, Pose, SceneId, V3, View } from '../state/store'
import type { ElementId } from '../overlay/mapping'
import type { FocusKind } from './damage'
import { DECK_D, DECK_SOFFIT, DECK_TOP, DECK_W, HALF, HINGE_X, MID, PIER_K, PIER_U, SKEW, SPALL_CENTER, SUPPORTS } from './dims'
import { C_DECK_D, C_DECK_TOP, C_DECK_W, C_HALF, C_HINGE_X, C_MID, C_PIER_K, C_PIER_U, C_SOFFIT, C_SPALL_CENTER, C_SUPPORTS, C_HAUNCH, C_WEB_Z, C_BED_Y, C_SCALE, C_DISP } from './crossDims'

export type BaseView = Exclude<View, 'tour' | 'focus'>
export type OverlayGeom = { id: ElementId; kind: 'deck' | 'box' | 'web'; x0: number; x1: number; y0: number; y1: number; hz: number; rotY?: number }
export type LabelAnchor = { id: PartId; pos: V3; priority: number }

export type SceneDef = {
  id: SceneId
  supports: number[]
  deckTop: number
  deckD: number
  deckW: number
  soffit: number
  mid: number
  half: number
  spallCenter: number
  hingeX: number
  widthK: number
  dispK: number
  haunch: number
  poses: Record<BaseView, Pose>
  hero: Pose
  low: Pose
  intro: Pose
  wide: Pose
  wreck: Pose
  tour: Pose[]
  tourSeconds: number
  focus: Record<FocusKind, Pose>
  parts: Record<PartId, Pose>
  anchors: LabelAnchor[]
  overlay: OverlayGeom[]
  minPolar: number
  maxDistance: number
  orbitCut: number
}

const z24Focus: Record<FocusKind, Pose> = {
  pier: { pos: [PIER_K - 11, 3.4, 15], target: [PIER_K, 3.2, 0], fov: 40 },
  tilt: { pos: [PIER_K - 9, 2.0, -14], target: [PIER_K, 2.6, 0], fov: 40 },
  spall: { pos: [-10.5, 1.5, 7], target: [SPALL_CENTER, DECK_SOFFIT, 0], fov: 58 },
  slide: { pos: [SUPPORTS[0] - 30, 12, -26], target: [SUPPORTS[0] - 5, 2.5, -4], fov: 40 },
  hinge: { pos: [HINGE_X + 7, 2.6, 11], target: [HINGE_X, DECK_SOFFIT - 0.4, 0], fov: 40 },
  anchors: { pos: [-HALF - 7, DECK_TOP + 1.4, 7.5], target: [-HALF, DECK_TOP - 0.6, 0], fov: 42 },
  tendons: { pos: [MID - 6, DECK_TOP + 7, 21], target: [MID + 1, DECK_TOP - 0.8, 0], fov: 40 },
  none: { pos: [-44, 13, 50], target: [2, 4.5, 0], fov: 38 },
}

export const Z24: SceneDef = {
  id: 'z24',
  supports: SUPPORTS,
  deckTop: DECK_TOP,
  deckD: DECK_D,
  deckW: DECK_W,
  soffit: DECK_SOFFIT,
  mid: MID,
  half: HALF,
  spallCenter: SPALL_CENTER,
  hingeX: HINGE_X,
  widthK: 1,
  dispK: 1,
  haunch: 0,
  poses: {
    aerial: { pos: [-62, 52, 58], target: [0, 2, 0], fov: 38 },
    plan: { pos: [0, 400, 0.01], target: [0, 0, 0], fov: 36, ortho: 96, cut: 14 },
    side: { pos: [0, 1.2, 400], target: [0, 1.2, 0], fov: 36, ortho: 74, cut: 14 },
    front: { pos: [-50, 10.5, 0.01], target: [0, 6.0, 0], fov: 34 },
    rear: { pos: [50, 10.5, 0.01], target: [0, 6.0, 0], fov: 34 },
    obliqueL: { pos: [-44, 13, 50], target: [2, 4.5, 0], fov: 38 },
    obliqueR: { pos: [44, 13, -50], target: [-2, 4.5, 0], fov: 38 },
    section: { pos: [400, DECK_TOP - 1.2, 0.01], target: [0, DECK_TOP - 1.2, 0], fov: 36, ortho: 15.5, cut: 60, depth: 9 },
    under: { pos: [-11.5, 1.5, 6.2], target: [4, DECK_SOFFIT, -0.8], fov: 60 },
  },
  hero: { pos: [-41, 11.5, 39], target: [3, 4.2, 0], fov: 40 },
  low: { pos: [-60, 2.6, 50], target: [0, 8.2, 0], fov: 38 },
  intro: { pos: [-230, 110, 250], target: [0, 4, 0], fov: 36 },
  wide: { pos: [-74, 40, 78], target: [0, 2.5, 0], fov: 40 },
  wreck: { pos: [-50, 21, 52], target: [0, 2.5, 0], fov: 40 },
  tour: [
    { pos: [-120, 40, 120], target: [0, 4, 0], fov: 34 },
    { pos: [-60, 9, 46], target: [-10, 5, 0], fov: 38 },
    { pos: [-18, 1.6, 14], target: [-6, 5.4, 0], fov: 52 },
    { pos: [-4, 1.4, 2.5], target: [12, DECK_SOFFIT, -1], fov: 60 },
    { pos: [20, 2.4, -14], target: [8, 5, 0], fov: 46 },
    { pos: [52, 12, -40], target: [0, 5, 0], fov: 38 },
    { pos: [70, 30, 30], target: [0, 4, 0], fov: 36 },
    { pos: [-40, 22, 70], target: [0, 4, 0], fov: 36 },
    { pos: [-120, 40, 120], target: [0, 4, 0], fov: 34 },
  ],
  tourSeconds: 42,
  focus: z24Focus,
  parts: {
    abutK: { pos: [SUPPORTS[0] - 20, 7, 22], target: [SUPPORTS[0], 3, 0], fov: 40 },
    abutU: { pos: [SUPPORTS[3] + 20, 7, -22], target: [SUPPORTS[3], 3, 0], fov: 40 },
    colsK: { pos: [HINGE_X + 8, 2.8, 12], target: [HINGE_X, 3, 0], fov: 40 },
    colsU: { pos: [SUPPORTS[3] - 8.6, 2.8, -12], target: [SUPPORTS[3] - 0.6, 3, 0], fov: 40 },
    pierK: { pos: [PIER_K - 11, 3.6, 15], target: [PIER_K, 3.2, 0], fov: 40 },
    pierU: { pos: [PIER_U + 11, 3.6, -15], target: [PIER_U, 3.2, 0], fov: 40 },
    span1: { pos: [(SUPPORTS[0] + PIER_K) / 2 - 6, 9, 22], target: [(SUPPORTS[0] + PIER_K) / 2, 5.5, 0], fov: 40 },
    span2: { pos: [MID - 4, 10, 34], target: [MID, 5.5, 0], fov: 40 },
    span3: { pos: [(PIER_U + SUPPORTS[3]) / 2 + 6, 9, -22], target: [(PIER_U + SUPPORTS[3]) / 2, 5.5, 0], fov: 40 },
    tendons: z24Focus.tendons,
    anchorsK: z24Focus.anchors,
    approachK: { pos: [SUPPORTS[0] - 16, DECK_TOP + 4, 12], target: [SUPPORTS[0] - 3, DECK_TOP, 0], fov: 40 },
    approachU: { pos: [SUPPORTS[3] + 16, DECK_TOP + 4, -12], target: [SUPPORTS[3] + 3, DECK_TOP, 0], fov: 40 },
    highway: { pos: [26, 2.2, -36], target: [0, 3, 0], fov: 44 },
  },
  anchors: [
    { id: 'span2', pos: [MID, DECK_TOP + 1.7, 0], priority: 9 },
    { id: 'pierK', pos: [PIER_K, 2.4, 0], priority: 8 },
    { id: 'pierU', pos: [PIER_U, 2.4, 0], priority: 8 },
    { id: 'span1', pos: [(SUPPORTS[0] + PIER_K) / 2, DECK_TOP + 1.7, 0], priority: 6 },
    { id: 'span3', pos: [(PIER_U + SUPPORTS[3]) / 2, DECK_TOP + 1.7, 0], priority: 6 },
    { id: 'abutK', pos: [SUPPORTS[0] - 2.5, DECK_TOP + 1.2, 5.5], priority: 5 },
    { id: 'abutU', pos: [SUPPORTS[3] + 2.5, DECK_TOP + 1.2, -5.5], priority: 5 },
    { id: 'colsK', pos: [HINGE_X, 1.6, 0], priority: 4 },
    { id: 'colsU', pos: [SUPPORTS[3] - 0.6, 1.6, 0], priority: 4 },
    { id: 'tendons', pos: [MID + 7, DECK_TOP - 0.55, 2.42], priority: 3 },
    { id: 'anchorsK', pos: [-HALF - 0.1, DECK_TOP - 0.55, 0], priority: 2 },
    { id: 'highway', pos: [MID + 6, 0.6, -14], priority: 1 },
    { id: 'approachK', pos: [SUPPORTS[0] - 4, DECK_TOP + 0.6, 0], priority: 0 },
    { id: 'approachU', pos: [SUPPORTS[3] + 4, DECK_TOP + 0.6, 0], priority: 0 },
  ],
  overlay: [
    { id: 'span1', kind: 'deck', x0: SUPPORTS[0], x1: PIER_K, y0: DECK_TOP + 0.3, y1: DECK_TOP + 0.3, hz: DECK_W / 2 + 0.35 },
    { id: 'span2', kind: 'deck', x0: PIER_K, x1: PIER_U, y0: DECK_TOP + 0.3, y1: DECK_TOP + 0.3, hz: DECK_W / 2 + 0.35 },
    { id: 'span3', kind: 'deck', x0: PIER_U, x1: SUPPORTS[3], y0: DECK_TOP + 0.3, y1: DECK_TOP + 0.3, hz: DECK_W / 2 + 0.35 },
    { id: 'tendons', kind: 'web', x0: -HALF + 0.3, x1: HALF - 0.3, y0: DECK_TOP - 0.62, y1: DECK_TOP - 0.62, hz: 2.42 },
    { id: 'pierK', kind: 'box', x0: PIER_K - 0.75, x1: PIER_K + 0.75, y0: 0, y1: DECK_SOFFIT - 0.05, hz: 2.95, rotY: SKEW },
    { id: 'pierU', kind: 'box', x0: PIER_U - 0.75, x1: PIER_U + 0.75, y0: 0, y1: DECK_SOFFIT - 0.05, hz: 2.95, rotY: SKEW },
    { id: 'colsK', kind: 'box', x0: HINGE_X - 0.55, x1: HINGE_X + 0.55, y0: 0, y1: DECK_SOFFIT - 0.05, hz: 3.3, rotY: SKEW },
    { id: 'colsU', kind: 'box', x0: SUPPORTS[3] - 1.15, x1: SUPPORTS[3] - 0.05, y0: 0, y1: DECK_SOFFIT - 0.05, hz: 3.3, rotY: SKEW },
    { id: 'abutK', kind: 'box', x0: SUPPORTS[0] - 1.45, x1: SUPPORTS[0] + 0.1, y0: -0.2, y1: DECK_TOP - 0.2, hz: 5.8, rotY: SKEW },
    { id: 'abutU', kind: 'box', x0: SUPPORTS[3] - 0.1, x1: SUPPORTS[3] + 1.45, y0: -0.2, y1: DECK_TOP - 0.2, hz: 5.8, rotY: SKEW },
    { id: 'approachK', kind: 'box', x0: SUPPORTS[0] - 6.4, x1: SUPPORTS[0] - 1.3, y0: DECK_TOP - 0.35, y1: DECK_TOP + 0.15, hz: DECK_W / 2 - 0.1 },
    { id: 'approachU', kind: 'box', x0: SUPPORTS[3] + 1.3, x1: SUPPORTS[3] + 6.4, y0: DECK_TOP - 0.35, y1: DECK_TOP + 0.15, hz: DECK_W / 2 - 0.1 },
    { id: 'anchorsK', kind: 'box', x0: -HALF - 0.35, x1: -HALF + 0.25, y0: DECK_SOFFIT + 0.1, y1: DECK_TOP - 0.25, hz: 2.75 },
  ],
  minPolar: 0,
  maxDistance: 420,
  orbitCut: 0,
}

const k = C_SCALE
const cs = C_SUPPORTS
const cFocus: Record<FocusKind, Pose> = {
  pier: { pos: [C_PIER_K - 70, 18, 92], target: [C_PIER_K, 16, 0], fov: 40 },
  tilt: { pos: [C_PIER_K - 58, 8, -84], target: [C_PIER_K, 12, 0], fov: 40 },
  spall: { pos: [C_MID - 46, 5, 34], target: [C_SPALL_CENTER, C_SOFFIT, 0], fov: 56 },
  slide: { pos: [cs[0] + 125, 46, -118], target: [cs[0] + 6, 22, -6], fov: 38 },
  hinge: { pos: [C_HINGE_X + 34, 24, 46], target: [C_HINGE_X, C_SOFFIT - 1, 0], fov: 40 },
  anchors: { pos: [-C_HALF - 32, C_DECK_TOP + 7, 34], target: [-C_HALF, C_DECK_TOP - 2, 0], fov: 42 },
  tendons: { pos: [C_MID - 36, C_DECK_TOP + 38, 118], target: [C_MID + 6, C_DECK_TOP - 3, 0], fov: 40 },
  none: { pos: [-240, 70, 270], target: [10, 22, 0], fov: 38 },
}

export const CROSSING: SceneDef = {
  id: 'crossing',
  supports: cs,
  deckTop: C_DECK_TOP,
  deckD: C_DECK_D,
  deckW: C_DECK_W,
  soffit: C_SOFFIT,
  mid: C_MID,
  half: C_HALF,
  spallCenter: C_SPALL_CENTER,
  hingeX: C_HINGE_X,
  widthK: k,
  dispK: C_DISP,
  haunch: C_HAUNCH,
  poses: {
    aerial: { pos: [-330, 215, 300], target: [0, 18, 0], fov: 38 },
    plan: { pos: [0, 1600, 0.01], target: [0, 0, 0], fov: 36, ortho: 470, cut: 120 },
    side: { pos: [0, -2, 1600], target: [0, -2, 0], fov: 36, ortho: 420, cut: 40 },
    front: { pos: [-206, 43, 0.01], target: [30, 29, 0], fov: 32 },
    rear: { pos: [206, 43, 0.01], target: [-30, 29, 0], fov: 32 },
    obliqueL: { pos: [-235, 72, 262], target: [10, 22, 0], fov: 38 },
    obliqueR: { pos: [235, 72, -262], target: [-10, 22, 0], fov: 38 },
    section: { pos: [1600, C_DECK_TOP - 4.6, 0.01], target: [0, C_DECK_TOP - 4.6, 0], fov: 36, ortho: 36, cut: 80, depth: 26 },
    under: { pos: [-58, 5, 24], target: [22, C_SOFFIT, -3], fov: 60 },
  },
  hero: { pos: [-248, 58, 236], target: [12, 22, 0], fov: 40 },
  low: { pos: [-300, 7, 262], target: [0, 32, 0], fov: 38 },
  intro: { pos: [-1250, 520, 1350], target: [0, 20, 0], fov: 36 },
  wide: { pos: [-318, 128, 372], target: [0, 10, 0], fov: 40 },
  wreck: { pos: [-236, 74, 262], target: [0, 8, 0], fov: 40 },
  tour: [
    { pos: [-700, 240, 640], target: [0, 20, 0], fov: 34 },
    { pos: [-330, 48, 250], target: [-60, 28, 0], fov: 38 },
    { pos: [-120, 6, 70], target: [-40, 30, 0], fov: 50 },
    { pos: [-30, 4, 24], target: [40, C_SOFFIT, -4], fov: 60 },
    { pos: [110, 12, -80], target: [40, 28, 0], fov: 46 },
    { pos: [300, 60, -230], target: [0, 26, 0], fov: 38 },
    { pos: [380, 150, 160], target: [0, 20, 0], fov: 36 },
    { pos: [-220, 120, 380], target: [0, 20, 0], fov: 36 },
    { pos: [-700, 240, 640], target: [0, 20, 0], fov: 34 },
  ],
  tourSeconds: 48,
  focus: cFocus,
  parts: {
    abutK: { pos: [cs[0] - 110, 64, 120], target: [cs[0], 26, 0], fov: 40 },
    abutU: { pos: [cs[3] + 110, 64, -120], target: [cs[3], 26, 0], fov: 40 },
    colsK: { pos: [C_HINGE_X + 34, 24, 46], target: [C_HINGE_X, 30, 0], fov: 40 },
    colsU: { pos: [cs[3] - 36, 24, -46], target: [cs[3] - 1.6, 30, 0], fov: 40 },
    pierK: cFocus.pier,
    pierU: { pos: [C_PIER_U + 70, 18, -92], target: [C_PIER_U, 16, 0], fov: 40 },
    span1: { pos: [(cs[0] + C_PIER_K) / 2 - 40, 52, 110], target: [(cs[0] + C_PIER_K) / 2, 28, 0], fov: 40 },
    span2: { pos: [C_MID - 30, 60, 190], target: [C_MID, 28, 0], fov: 40 },
    span3: { pos: [(C_PIER_U + cs[3]) / 2 + 40, 52, -110], target: [(C_PIER_U + cs[3]) / 2, 28, 0], fov: 40 },
    tendons: cFocus.tendons,
    anchorsK: cFocus.anchors,
    approachK: { pos: [cs[0] - 70, C_DECK_TOP + 18, 46], target: [cs[0] - 12, C_DECK_TOP, 0], fov: 40 },
    approachU: { pos: [cs[3] + 70, C_DECK_TOP + 18, -46], target: [cs[3] + 12, C_DECK_TOP, 0], fov: 40 },
    highway: { pos: [-240, 70, 270], target: [10, 22, 0], fov: 38 },
  },
  anchors: [
    { id: 'span2', pos: [C_MID, C_DECK_TOP + 5, 0], priority: 9 },
    { id: 'pierK', pos: [C_PIER_K, 10, 0], priority: 8 },
    { id: 'pierU', pos: [C_PIER_U, 10, 0], priority: 8 },
    { id: 'span1', pos: [(cs[0] + C_PIER_K) / 2, C_DECK_TOP + 5, 0], priority: 6 },
    { id: 'span3', pos: [(C_PIER_U + cs[3]) / 2, C_DECK_TOP + 5, 0], priority: 6 },
    { id: 'abutK', pos: [cs[0] - 10, C_DECK_TOP + 4, 10], priority: 5 },
    { id: 'abutU', pos: [cs[3] + 10, C_DECK_TOP + 4, -10], priority: 5 },
    { id: 'colsK', pos: [C_HINGE_X, C_SOFFIT - 2.5, 0], priority: 4 },
    { id: 'colsU', pos: [cs[3] - 1.6, C_SOFFIT - 2.5, 0], priority: 4 },
    { id: 'tendons', pos: [C_MID + 34, C_DECK_TOP - 1.6, C_WEB_Z], priority: 3 },
    { id: 'anchorsK', pos: [-C_HALF - 0.4, C_DECK_TOP - 1.6, 0], priority: 2 },
    { id: 'approachK', pos: [cs[0] - 18, C_DECK_TOP + 1.5, 0], priority: 0 },
    { id: 'approachU', pos: [cs[3] + 18, C_DECK_TOP + 1.5, 0], priority: 0 },
  ],
  overlay: [
    { id: 'span1', kind: 'deck', x0: cs[0], x1: C_PIER_K, y0: C_DECK_TOP + 0.6, y1: C_DECK_TOP + 0.6, hz: C_DECK_W / 2 + 0.8 },
    { id: 'span2', kind: 'deck', x0: C_PIER_K, x1: C_PIER_U, y0: C_DECK_TOP + 0.6, y1: C_DECK_TOP + 0.6, hz: C_DECK_W / 2 + 0.8 },
    { id: 'span3', kind: 'deck', x0: C_PIER_U, x1: cs[3], y0: C_DECK_TOP + 0.6, y1: C_DECK_TOP + 0.6, hz: C_DECK_W / 2 + 0.8 },
    { id: 'tendons', kind: 'web', x0: -C_HALF + 1, x1: C_HALF - 1, y0: C_DECK_TOP - 1.4, y1: C_DECK_TOP - 1.4, hz: C_WEB_Z },
    { id: 'pierK', kind: 'box', x0: C_PIER_K - 3.4, x1: C_PIER_K + 3.4, y0: C_BED_Y + 12, y1: C_SOFFIT - C_HAUNCH - 0.3, hz: 5.4 },
    { id: 'pierU', kind: 'box', x0: C_PIER_U - 3.4, x1: C_PIER_U + 3.4, y0: C_BED_Y + 12, y1: C_SOFFIT - C_HAUNCH - 0.3, hz: 5.4 },
    { id: 'colsK', kind: 'box', x0: C_HINGE_X - 1.4, x1: C_HINGE_X + 1.4, y0: C_SOFFIT - 4.2, y1: C_SOFFIT - 0.1, hz: 6.2 },
    { id: 'colsU', kind: 'box', x0: cs[3] - 3, x1: cs[3] - 0.2, y0: C_SOFFIT - 4.2, y1: C_SOFFIT - 0.1, hz: 6.2 },
    { id: 'abutK', kind: 'box', x0: cs[0] - 5, x1: cs[0] + 0.3, y0: C_SOFFIT - 10, y1: C_DECK_TOP - 0.4, hz: 9.6 },
    { id: 'abutU', kind: 'box', x0: cs[3] - 0.3, x1: cs[3] + 5, y0: C_SOFFIT - 10, y1: C_DECK_TOP - 0.4, hz: 9.6 },
    { id: 'approachK', kind: 'box', x0: cs[0] - 17, x1: cs[0] - 5, y0: C_DECK_TOP - 0.7, y1: C_DECK_TOP + 0.3, hz: C_DECK_W / 2 - 0.2 },
    { id: 'approachU', kind: 'box', x0: cs[3] + 5, x1: cs[3] + 17, y0: C_DECK_TOP - 0.7, y1: C_DECK_TOP + 0.3, hz: C_DECK_W / 2 - 0.2 },
    { id: 'anchorsK', kind: 'box', x0: -C_HALF - 0.8, x1: -C_HALF + 0.6, y0: C_SOFFIT + 0.3, y1: C_DECK_TOP - 0.5, hz: 4.6 },
  ],
  minPolar: 0,
  maxDistance: 1800,
  orbitCut: 0,
}

export const SCENE_DEFS: Record<SceneId, SceneDef> = { z24: Z24, crossing: CROSSING }
export const sceneDef = (id: SceneId) => SCENE_DEFS[id]

export function framePose(def: SceneDef, ids: string[]): Pose {
  const gs = def.overlay.filter((g) => ids.includes(g.id))
  if (!gs.length) return def.hero
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const g of gs) {
    const ext = [
      [g.x0, g.y0, -g.hz],
      [g.x1, g.y1, g.hz],
    ]
    for (const p of ext) for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p[i])
      hi[i] = Math.max(hi[i], p[i])
    }
  }
  const c: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  const r = Math.max(def.deckW * 1.3, 0.5 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]))
  const fov = 40
  const dist = (r / Math.sin(((fov / 2) * Math.PI) / 180)) * 1.08
  const d = [-0.6, 0.4, 0.69]
  const n = Math.hypot(d[0], d[1], d[2])
  return { pos: [c[0] + (d[0] / n) * dist, Math.max(def.id === 'crossing' ? 6 : 1.6, c[1] + (d[1] / n) * dist), c[2] + (d[2] / n) * dist], target: c, fov }
}
