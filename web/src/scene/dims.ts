import { catalog } from '../bridge/catalog'

export const SPANS = catalog.spans
export const LENGTH = SPANS.reduce((a, b) => a + b, 0)
export const HALF = LENGTH / 2
export const SUPPORTS = [-HALF, -HALF + SPANS[0], -HALF + SPANS[0] + SPANS[1], HALF]
export const PIER_K = SUPPORTS[1]
export const PIER_U = SUPPORTS[2]
export const MID = (PIER_K + PIER_U) / 2

export const ASSUMED = {
  skewDeg: 20,
  deckWidth: 8.6,
  deckDepth: 1.1,
  deckTop: 6.4,
  roadLevel: 0,
  highwayWidth: 23,
}

export const SKEW = (ASSUMED.skewDeg * Math.PI) / 180
export const DECK_W = ASSUMED.deckWidth
export const DECK_D = ASSUMED.deckDepth
export const DECK_TOP = ASSUMED.deckTop
export const DECK_SOFFIT = DECK_TOP - DECK_D
export const SEG = 1
export const N_SEG = Math.round(LENGTH / SEG)
export const TENDONS = catalog.totalTendons
export const EXAGGERATION = 20

export const SKEW_DIR: [number, number] = [Math.sin(SKEW), Math.cos(SKEW)]

export const SECTION_OUTER: [number, number][] = [
  [-DECK_W / 2, 0],
  [DECK_W / 2, 0],
  [DECK_W / 2, -0.2],
  [2.9, -0.32],
  [2.3, -DECK_D],
  [-2.3, -DECK_D],
  [-2.9, -0.32],
  [-DECK_W / 2, -0.2],
]
export const SECTION_HOLE: [number, number][] = [
  [-2.42, -0.25],
  [2.42, -0.25],
  [2.02, -DECK_D + 0.18],
  [-2.02, -DECK_D + 0.18],
]

export const WEB_Z = 2.4
export const SOFFIT_W = 4.6

export function skewOffset(z: number) {
  return z * Math.tan(SKEW)
}

export function spallLength(area: number) {
  return area / SOFFIT_W
}

export const SPALL_CENTER = MID + 3
export const HINGE_X = SUPPORTS[0] + 0.6
export const SAMPLE_RATE_HINT = 100
