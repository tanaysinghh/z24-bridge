import { catalog, scenarioByLabel } from '../bridge/catalog'
import { damageFor, NO_DAMAGE } from '../bridge/scenarios'
import type { DamageState } from '../bridge/scenarios'
import { EXAGGERATION, TENDONS } from './dims'

export type DamageParams = DamageState & {
  dsi: number
  settleM: number
  slideM: number
  tiltRad: number
  hingeGap: number
  tendonLoss: number
  crack: number
}

export function damageParams(label: number, dsi: number): DamageParams {
  const s = scenarioByLabel.get(label)
  const d = s ? damageFor(s, catalog.scenarios) : NO_DAMAGE
  return {
    ...d,
    dsi,
    settleM: (d.settle / 1000) * EXAGGERATION,
    slideM: d.slide ? 0.45 : 0,
    tiltRad: d.tilt ? 0.05 : 0,
    hingeGap: d.hinge ? 0.32 : 0,
    tendonLoss: TENDONS ? (d.tendons + d.anchors * 0.35) / TENDONS : 0,
    crack: dsi,
  }
}

export type FocusKind = 'pier' | 'tilt' | 'spall' | 'slide' | 'hinge' | 'anchors' | 'tendons' | 'none'

export function focusKind(label: number): FocusKind {
  const s = scenarioByLabel.get(label)
  if (!s) return 'none'
  switch (s.damage.kind) {
    case 'settlement':
      return 'pier'
    case 'tilt':
      return 'tilt'
    case 'spalling':
      return 'spall'
    case 'landslide':
      return 'slide'
    case 'hinge':
      return 'hinge'
    case 'anchors':
      return 'anchors'
    case 'tendons':
      return 'tendons'
    default:
      return 'none'
  }
}
