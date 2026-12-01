import { catalog } from './bridge/catalog'
import type { PartId, SceneId } from './state/store'
import { elementName } from './overlay/mapping'

const labelsOf = (pred: (kind: string) => boolean) => catalog.scenarios.filter((s) => pred(s.damage.kind)).map((s) => s.label)
const list = (xs: number[], unit = '') => {
  const s = xs.map((x) => `${x}${unit}`)
  return s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s[s.length - 1]}` : s.join('')
}
const [s1, s2, s3] = catalog.spans
const n = catalog.totalTendons

export type PartInfo = { title: string; role: string; damage: string; scenarios: number[]; illustrative?: boolean }

export const PARTS: Record<PartId, PartInfo> = {
  pierK: {
    title: 'Koppigen pier',
    role: 'Intermediate support, clamped into the box girder. It carries the end of the side span and one end of the main span.',
    damage: `The tests lowered it by ${list(catalog.settlements, ' mm')}, then lifted it back with a tilted foundation. A sinking clamped support drags the girder down, redistributes bending moments and lowers the first bending frequency.`,
    scenarios: labelsOf((k) => k === 'settlement' || k === 'tilt' || k === 'settlement-system'),
  },
  pierU: {
    title: 'Utzenstorf pier',
    role: 'Intermediate support, clamped into the girder on the Utzenstorf side of the main span.',
    damage: 'Not damaged in the progressive damage tests. It keeps carrying the main span while the Koppigen support moves.',
    scenarios: [],
  },
  colsK: {
    title: 'End columns, Koppigen',
    role: 'Columns at the girder end carry it through concrete hinges that allow rotation but not translation.',
    damage: 'In the hinge-failure scenario the concrete hinge is cut, so the girder end loses this restraint and a gap opens. Hinge position is illustrative.',
    scenarios: labelsOf((k) => k === 'hinge'),
    illustrative: true,
  },
  colsU: {
    title: 'End columns, Utzenstorf',
    role: 'Columns at the Utzenstorf girder end, connected through concrete hinges.',
    damage: 'Not damaged in the tests.',
    scenarios: [],
  },
  abutK: {
    title: 'Koppigen abutment',
    role: 'Retains the embankment at the Koppigen end and carries the end columns and approach slab.',
    damage: 'The landslide scenario moved the ground at this abutment, so the end support lost part of its fixity. Location and magnitude are illustrative and exaggerated.',
    scenarios: labelsOf((k) => k === 'landslide'),
    illustrative: true,
  },
  abutU: {
    title: 'Utzenstorf abutment',
    role: 'Retains the embankment at the Utzenstorf end.',
    damage: 'Not damaged in the tests.',
    scenarios: [],
  },
  span1: {
    title: `Side span${s1 ? `, ${s1} m` : ''}`,
    role: 'Continuous with the main span; it balances the main-span moments over the Koppigen pier.',
    damage: 'Settlement of the Koppigen pier and the end-support damage change its curvature, which shows up as small shifts in the natural frequencies the models listen for.',
    scenarios: labelsOf((k) => k === 'settlement' || k === 'landslide' || k === 'hinge'),
  },
  span2: {
    title: `Main span${s2 ? `, ${s2} m` : ''}`,
    role: 'The longest span, over the A1 motorway. Post-tensioning keeps its concrete in compression.',
    damage: `${catalog.spalling.length ? `Soffit spalling (${list(catalog.spalling, ' m²')}) and ` : ''}tendon rupture reduce its bending stiffness. Drawn crack density follows the damage severity index, not a stress calculation.`,
    scenarios: labelsOf((k) => k === 'spalling' || k === 'tendons'),
  },
  span3: {
    title: `Side span${s3 ? `, ${s3} m` : ''}`,
    role: 'Continuous with the main span on the Utzenstorf side.',
    damage: 'Not directly damaged; it responds to the stiffness lost elsewhere in the continuous girder.',
    scenarios: [],
  },
  tendons: {
    title: `Post-tensioning tendons${n ? `, ${n}` : ''}`,
    role: 'Steel tendons draped through the two webs. They pre-compress the concrete so the girder can carry traffic without opening cracks.',
    damage: `${catalog.ruptures.length ? `The tests ruptured ${list(catalog.ruptures)} of ${n}. ` : ''}Each lost tendon removes prestress and stiffness; this is the most critical damage family, so it tops the severity scale.`,
    scenarios: labelsOf((k) => k === 'tendons'),
  },
  anchorsK: {
    title: 'Tendon anchor heads',
    role: 'Anchor heads at the girder ends lock the stressed tendons against the concrete.',
    damage: `The tests failed up to ${catalog.anchors} anchor heads, which loosens prestress along the whole tendon. Which heads failed is illustrative.`,
    scenarios: labelsOf((k) => k === 'anchors'),
    illustrative: true,
  },
  approachK: {
    title: 'Approach slab, Koppigen',
    role: 'Sliding slab bridging the joint between the embankment road and the girder end.',
    damage: 'Follows the abutment when the ground moves in the landslide scenario.',
    scenarios: labelsOf((k) => k === 'landslide'),
  },
  approachU: {
    title: 'Approach slab, Utzenstorf',
    role: 'Sliding slab between the embankment road and the girder end.',
    damage: 'Not damaged in the tests.',
    scenarios: [],
  },
  highway: {
    title: 'A1 motorway',
    role: 'The motorway passing under the main span. Its traffic is part of the ambient excitation the accelerometers record.',
    damage: 'Context only. The collapse visual is an illustration of end of service; it is not a predicted event.',
    scenarios: [],
  },
}

const CROSS_ROLE: Partial<Record<PartId, string>> = {
  pierK: 'Tall hollow pier founded in the river, clamped into the haunched box girder at the west end of the main span.',
  pierU: 'Tall hollow pier founded in the river at the east end of the main span.',
  colsK: 'Short bearing columns on the west abutment seat; the girder end sits on them through concrete hinges.',
  colsU: 'Bearing columns on the east abutment seat.',
  abutK: 'West abutment on the steep river bank. It carries the girder end and retains the approach fill.',
  abutU: 'East abutment on the far bank.',
  span1: 'West side span, continuous with the main span over pier P1.',
  span2: 'The main span over the navigation channel, deepest at the piers and shallowest at midspan.',
  span3: 'East side span, continuous with the main span over pier P2.',
  tendons: 'Post-tensioning tendons draped through the two webs of the box girder.',
  anchorsK: 'Anchor heads at the west girder end that lock the stressed tendons.',
  approachK: 'Slab between the bank road and the west girder end.',
  approachU: 'Slab between the bank road and the east girder end.',
}

const CROSS_NOTE = 'Illustrative crossing, not the Z24: the same scenario logic is drawn on a generic bridge, so positions and magnitudes are illustrative.'

const CROSS: Partial<Record<PartId, PartInfo>> = Object.fromEntries(
  (Object.keys(PARTS) as PartId[])
    .filter((id) => id !== 'highway')
    .map((id) => [id, { ...PARTS[id], title: elementName('crossing', id as Exclude<PartId, 'highway'>), role: CROSS_ROLE[id] ?? PARTS[id].role, damage: `${PARTS[id].damage} ${CROSS_NOTE}`, illustrative: true }]),
)

export function partsFor(scene: SceneId): Partial<Record<PartId, PartInfo>> {
  return scene === 'crossing' ? CROSS : PARTS
}
