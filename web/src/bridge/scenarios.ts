export type Tier = { index: number; name: string; lower: number; upper: number; action: string; urgency: string }

export type DamageKind = 'reference' | 'settlement-system' | 'settlement' | 'tilt' | 'spalling' | 'landslide' | 'hinge' | 'anchors' | 'tendons' | 'unknown'

export type Damage = { kind: DamageKind; amount: number; of: number }

export type Scenario = {
  label: number
  name: string
  short: string
  group: string
  dsi: number
  tier: string
  damage: Damage
}

export type Catalog = { scenarios: Scenario[]; tiers: Tier[]; totalTendons: number; spans: number[]; settlements: number[]; spalling: number[]; anchors: number; ruptures: number[] }

const CUMULATIVE: DamageKind[] = ['spalling', 'landslide', 'hinge', 'anchors', 'tendons']

function section(md: string, heading: RegExp) {
  const lines = md.split(/\r?\n/)
  const start = lines.findIndex((l) => /^#{1,3}\s/.test(l) && heading.test(l))
  if (start < 0) return [] as string[]
  const out: string[] = []
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{1,2}\s/.test(lines[i])) break
    out.push(lines[i])
  }
  return out
}

function table(lines: string[]) {
  const rows = lines
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|'))
    .map((l) =>
      l
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim()),
    )
    .filter((cells) => !cells.every((c) => /^:?-{2,}:?$/.test(c)))
  return rows.slice(1)
}

function num(text: string) {
  const m = text.match(/-?\d+(?:\.\d+)?/)
  return m ? Number(m[0]) : NaN
}

export function parseDamage(name: string): Damage {
  const n = name.toLowerCase()
  let m: RegExpMatchArray | null
  if (n.includes('settlement system')) return { kind: 'settlement-system', amount: 1, of: 1 }
  if (n.includes('reference')) return { kind: 'reference', amount: 0, of: 0 }
  if ((m = n.match(/lowered\s+(\d+(?:\.\d+)?)\s*mm/))) return { kind: 'settlement', amount: Number(m[1]), of: 0 }
  if (n.includes('tilt')) return { kind: 'tilt', amount: 1, of: 1 }
  if ((m = n.match(/spalling.*?(\d+(?:\.\d+)?)\s*m/))) return { kind: 'spalling', amount: Number(m[1]), of: 0 }
  if (n.includes('landslide')) return { kind: 'landslide', amount: 1, of: 1 }
  if (n.includes('hinge')) return { kind: 'hinge', amount: 1, of: 1 }
  if ((m = n.match(/(\d+)\s+anchor/))) return { kind: 'anchors', amount: Number(m[1]), of: 0 }
  if ((m = n.match(/(\d+)\s+of\s+(\d+)\s+tendons/))) return { kind: 'tendons', amount: Number(m[1]), of: Number(m[2]) }
  return { kind: 'unknown', amount: 0, of: 0 }
}

export function parseCatalog(datasetMd: string, rulMd: string): Catalog {
  const names = new Map<number, string>()
  for (const [label, name] of table(section(datasetMd, /Classes/i))) {
    const k = num(label)
    if (Number.isFinite(k) && name) names.set(k, name)
  }
  const scenarios: Scenario[] = []
  for (const cells of table(section(rulMd, /Damage Severity Index per scenario/i))) {
    if (cells.length < 5) continue
    const [label, short, group, dsi, tier] = cells
    const k = num(label)
    if (!Number.isFinite(k)) continue
    const name = names.get(k) ?? short
    scenarios.push({ label: k, name, short, group, dsi: num(dsi), tier, damage: parseDamage(name) })
  }
  scenarios.sort((a, b) => a.label - b.label)
  const tiers: Tier[] = []
  for (const cells of table(section(rulMd, /Severity tiers/i))) {
    if (cells.length < 4) continue
    const [name, range, action, urgency] = cells
    const bounds = range.match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/)
    if (!bounds) continue
    tiers.push({ index: tiers.length, name, lower: Number(bounds[1]), upper: Number(bounds[2]), action, urgency })
  }
  const amounts = (kind: DamageKind) => scenarios.filter((s) => s.damage.kind === kind).map((s) => s.damage.amount)
  const totalTendons = Math.max(0, ...scenarios.filter((s) => s.damage.kind === 'tendons').map((s) => s.damage.of))
  const spanMatch = datasetMd.match(/spans?\s+of\s+(\d+(?:\.\d+)?)\s*m\s*\+\s*(\d+(?:\.\d+)?)\s*m\s*\+\s*(\d+(?:\.\d+)?)\s*m/i)
  const spans = spanMatch ? [Number(spanMatch[1]), Number(spanMatch[2]), Number(spanMatch[3])] : []
  return {
    scenarios,
    tiers,
    totalTendons,
    spans,
    settlements: amounts('settlement'),
    spalling: amounts('spalling'),
    anchors: Math.max(0, ...amounts('anchors')),
    ruptures: amounts('tendons'),
  }
}

export function damageLabels(d: DamageState, c: Catalog) {
  const out: string[] = []
  if (d.settle > 0.5) out.push(`Pier lowered ${Math.round(d.settle)} mm`)
  if (d.tilt > 0.5) out.push('Pier lifted, foundation tilted')
  if (d.equip > 0.5 && d.settle <= 0.5 && d.tilt <= 0.5) out.push('Settlement system installed')
  if (d.spall > 0.5) out.push(`Soffit spalling ${Math.round(d.spall)} m²`)
  if (d.slide > 0.5) out.push('Landslide at abutment')
  if (d.hinge > 0.5) out.push('Concrete hinge failed')
  if (d.anchors > 0.5) out.push(`${Math.round(d.anchors)} anchor heads failed`)
  if (d.tendons > 0.5) out.push(`${Math.round(d.tendons)} of ${c.totalTendons} tendons ruptured`)
  return out
}

export function tierFor(dsi: number, tiers: Tier[]) {
  if (!tiers.length) return undefined
  const last = tiers[tiers.length - 1]
  return tiers.find((t) => dsi >= t.lower && (dsi < t.upper || t === last)) ?? (dsi < tiers[0].lower ? tiers[0] : last)
}

export type DamageState = {
  settle: number
  tilt: number
  spall: number
  slide: number
  hinge: number
  anchors: number
  tendons: number
  equip: number
}

export const NO_DAMAGE: DamageState = { settle: 0, tilt: 0, spall: 0, slide: 0, hinge: 0, anchors: 0, tendons: 0, equip: 0 }

export function damageFor(scenario: Scenario, all: Scenario[]): DamageState {
  const state: DamageState = { ...NO_DAMAGE }
  const apply = (d: Damage) => {
    if (d.kind === 'settlement') {
      state.settle = Math.max(state.settle, d.amount)
      state.equip = 1
    }
    if (d.kind === 'settlement-system') state.equip = 1
    if (d.kind === 'tilt') {
      state.tilt = 1
      state.equip = 1
    }
    if (d.kind === 'spalling') state.spall = Math.max(state.spall, d.amount)
    if (d.kind === 'landslide') state.slide = 1
    if (d.kind === 'hinge') state.hinge = 1
    if (d.kind === 'anchors') state.anchors = Math.max(state.anchors, d.amount)
    if (d.kind === 'tendons') state.tendons = Math.max(state.tendons, d.amount)
  }
  if (CUMULATIVE.includes(scenario.damage.kind)) {
    for (const s of all) if (s.label <= scenario.label && CUMULATIVE.includes(s.damage.kind)) apply(s.damage)
  } else {
    apply(scenario.damage)
  }
  return state
}

export function isCumulative(scenario: Scenario) {
  return CUMULATIVE.includes(scenario.damage.kind)
}
