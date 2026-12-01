export const C_SPANS = [90, 160, 90]
export const C_LENGTH = C_SPANS.reduce((a, b) => a + b, 0)
export const C_HALF = C_LENGTH / 2
export const C_SUPPORTS = [-C_HALF, -C_HALF + C_SPANS[0], C_HALF - C_SPANS[2], C_HALF]
export const C_PIER_K = C_SUPPORTS[1]
export const C_PIER_U = C_SUPPORTS[2]
export const C_MID = (C_PIER_K + C_PIER_U) / 2
export const C_DECK_TOP = 34
export const C_DECK_D = 3.6
export const C_HAUNCH = 4.6
export const C_HAUNCH_LEN = 58
export const C_DECK_W = 15
export const C_SEG = 2
export const C_N_SEG = Math.round(C_LENGTH / C_SEG)
export const C_DECK_Y = C_DECK_TOP - C_DECK_D / 2
export const C_SOFFIT = C_DECK_TOP - C_DECK_D
export const C_WEB_Z = 3.95
export const C_SOFFIT_W = 7.6
export const C_SPALL_CENTER = C_MID + 12
export const C_HINGE_X = -C_HALF + 1.6
export const C_WATER_Y = 0
export const C_BED_Y = -14
export const C_SHORE = 150
export const C_SCALE = C_SPANS[1] / 30
export const C_DISP = 3
export const C_LANES = [-5.25, -1.75, 1.75, 5.25]

export const C_SECTION_OUTER: [number, number][] = [
  [-C_DECK_W / 2, C_DECK_D / 2],
  [C_DECK_W / 2, C_DECK_D / 2],
  [C_DECK_W / 2, C_DECK_D / 2 - 0.32],
  [4.6, C_DECK_D / 2 - 0.62],
  [3.8, -C_DECK_D / 2],
  [-3.8, -C_DECK_D / 2],
  [-4.6, C_DECK_D / 2 - 0.62],
  [-C_DECK_W / 2, C_DECK_D / 2 - 0.32],
]
export const C_SECTION_HOLE: [number, number][] = [
  [-4.05, C_DECK_D / 2 - 0.34],
  [4.05, C_DECK_D / 2 - 0.34],
  [3.4, -C_DECK_D / 2 + 0.34],
  [-3.4, -C_DECK_D / 2 + 0.34],
]

export function haunchAt(x: number) {
  const bump = (d: number) => {
    const t = Math.max(0, 1 - Math.abs(d) / C_HAUNCH_LEN)
    return t * t
  }
  return C_HAUNCH * Math.max(bump(x - C_PIER_K), bump(x - C_PIER_U))
}

export function cSoffitAt(x: number) {
  return C_SOFFIT - haunchAt(x)
}
