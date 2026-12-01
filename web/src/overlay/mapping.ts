import mapMd from '../../../docs/diagnostic_mapping.md?raw'
import { catalog, scenarioByLabel } from '../bridge/catalog'
import { damageFor } from '../bridge/scenarios'
import type { DamageState } from '../bridge/scenarios'
import type { PartId, SceneId } from '../state/store'

export type Status = 'sound' | 'warning' | 'critical'
export type ElementId = Exclude<PartId, 'highway'>
export type Mechanism = 'settlement' | 'tilt' | 'spalling' | 'landslide' | 'hinge' | 'anchors' | 'tendons'
export type ElementResult = { id: ElementId; value: number; status: Status; top: { mechanism: Mechanism; mass: number } | null }

function tableAfter(heading: RegExp) {
  const lines = mapMd.split(/\r?\n/)
  const start = lines.findIndex((l) => /^#{1,3}\s/.test(l) && heading.test(l))
  const rows: string[][] = []
  for (let i = start + 1; i < lines.length && start >= 0; i++) {
    const l = lines[i].trim()
    if (/^#{1,3}\s/.test(l)) break
    if (!l.startsWith('|')) {
      if (rows.length && !/^\s*$/.test(l)) break
      continue
    }
    const cells = l.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue
    rows.push(cells)
  }
  return rows.slice(1)
}

const ids = (cell: string) => [...cell.matchAll(/`([A-Za-z0-9]+)`/g)].map((m) => m[1] as ElementId)

const MECH: Record<string, { primary: ElementId[]; secondary: ElementId[] }> = {}
for (const [name, , primary, secondary] of tableAfter(/Mechanisms and the elements/i)) if (secondary !== undefined) MECH[name] = { primary: ids(primary ?? ''), secondary: ids(secondary ?? '') }

const WEIGHTS = (() => {
  const rows = mapMd.split(/\r?\n/).filter((l) => /^\|\s*(Primary|Secondary) element of/i.test(l.trim()))
  const get = (re: RegExp) => Number(rows.find((r) => re.test(r))?.split('|').map((c) => c.trim()).filter(Boolean)[1] ?? NaN)
  return { ownP: get(/Primary element of the scenario/i), ownS: get(/Secondary element of the scenario/i), inhP: get(/Primary element of an inherited/i), inhS: get(/Secondary element of an inherited/i) }
})()

const NAMES: Record<SceneId, Partial<Record<ElementId, string>>> = { z24: {}, crossing: {} }
const nameRows = mapMd.split(/\r?\n/).filter((l) => /^\|\s*`[A-Za-z0-9]+`\s*\|/.test(l.trim()))
for (const l of nameRows) {
  const [id, z, c] = l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((x) => x.trim())
  const key = id.replace(/`/g, '') as ElementId
  NAMES.z24[key] = z
  NAMES.crossing[key] = c
}

const thresholdRows = tableAfter(/Status thresholds/i)
const num = (s: string | undefined) => Number(s?.match(/\d+(?:\.\d+)?/)?.[0] ?? NaN)
export const THRESHOLDS = {
  warning: num(thresholdRows.find((r) => /warning/i.test(r[0]))?.[1]),
  critical: num(thresholdRows.find((r) => /critical/i.test(r[0]))?.[1]),
}

export const ELEMENTS = Object.keys(NAMES.z24) as ElementId[]
export const elementName = (scene: SceneId, id: ElementId) => NAMES[scene][id] ?? id

export const MECH_LABEL: Record<Mechanism, string> = {
  settlement: 'Pier settlement',
  tilt: 'Foundation tilt',
  spalling: 'Soffit spalling',
  landslide: 'Landslide at abutment',
  hinge: 'Concrete hinge failure',
  anchors: 'Anchor head failure',
  tendons: 'Tendon rupture',
}

export function mechanismsOf(d: DamageState): Mechanism[] {
  const out: Mechanism[] = []
  if (d.settle > 0.5) out.push('settlement')
  if (d.tilt > 0.5) out.push('tilt')
  if (d.spall > 0.5) out.push('spalling')
  if (d.slide > 0.5) out.push('landslide')
  if (d.hinge > 0.5) out.push('hinge')
  if (d.anchors > 0.5) out.push('anchors')
  if (d.tendons > 0.5) out.push('tendons')
  return out
}

const STATE = new Map(catalog.scenarios.map((s) => [s.label, mechanismsOf(damageFor(s, catalog.scenarios))]))
const OWN = new Map(catalog.scenarios.map((s) => [s.label, mechanismsOf(damageFor(s, [s]))]))

export function weight(label: number, e: ElementId) {
  let w = 0
  let mech: Mechanism | null = null
  const own = OWN.get(label) ?? []
  for (const m of STATE.get(label) ?? []) {
    const rule = MECH[m]
    if (!rule) continue
    const mine = own.includes(m)
    const v = rule.primary.includes(e) ? (mine ? WEIGHTS.ownP : WEIGHTS.inhP) : rule.secondary.includes(e) ? (mine ? WEIGHTS.ownS : WEIGHTS.inhS) : 0
    if (v > w) {
      w = v
      mech = m
    }
  }
  return { w, mech }
}

export function statusOf(v: number): Status {
  if (v >= THRESHOLDS.critical - 1e-9) return 'critical'
  if (v >= THRESHOLDS.warning - 1e-9) return 'warning'
  return 'sound'
}

export function assess(probs: { label: number; probability: number }[]): ElementResult[] {
  return ELEMENTS.map((id) => {
    let value = 0
    const mass = new Map<Mechanism, number>()
    for (const p of probs) {
      const s = scenarioByLabel.get(p.label)
      if (!s) continue
      const { w, mech } = weight(p.label, id)
      if (!w || !mech) continue
      value += p.probability * w * s.dsi
      mass.set(mech, (mass.get(mech) ?? 0) + p.probability)
    }
    let top: ElementResult['top'] = null
    for (const [m, v] of mass) if (!top || v > top.mass) top = { mechanism: m, mass: v }
    return { id, value, status: statusOf(value), top }
  })
}

export const assessTruth = (label: number) => assess([{ label, probability: 1 }])

export const STATUS_LABEL: Record<Status, string> = { sound: 'Sound', warning: 'Warning', critical: 'Critical' }
export const STATUS_HEX: Record<Status, string> = { sound: '#4cc39a', warning: '#e4b84a', critical: '#f06a6a' }
