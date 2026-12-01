import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Grid, Line } from '@react-three/drei'
import * as THREE from 'three'
import { live, useStore } from '../state/store'
import type { SceneId, V3 } from '../state/store'
import { ASSUMED, DECK_D, DECK_W, LENGTH, SPANS, TENDONS } from './dims'
import { C_DECK_D, C_DECK_W, C_LENGTH, C_SPANS } from './crossDims'
import { sceneDef } from './defs'
import type { SceneDef } from './defs'
import { tendonLayout } from './Tendons'
import { Z24_TENDONS } from './Bridge'
import { CROSS_TENDONS } from './Crossing'
import { clearLabels, setLabels } from './labels'
import type { LabelSpec } from './labels'
import { elementName } from '../overlay/mapping'

const C = '#8fd3ee'
const WARM: V3[] = [
  [0, 0, 0],
  [1, 0, 0],
]

type Seg = [V3, V3]

function useFade(ref: React.RefObject<THREE.Group | null>) {
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const a = live.annotAlpha
    g.visible = a > 0.01
    g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material & { opacity: number }
      if (m && 'opacity' in m) {
        if (m.userData.base === undefined) m.userData.base = m.opacity
        m.transparent = true
        m.opacity = m.userData.base * a
      }
    })
  })
}

function Segments({ segs, dashed = false, width = 1.3, opacity = 1 }: { segs: Seg[]; dashed?: boolean; width?: number; opacity?: number }) {
  const pts = useMemo(() => segs.flat(), [segs])
  return <Line points={pts} segments color={C} lineWidth={width} dashed={dashed} dashSize={0.4} gapSize={0.3} transparent opacity={opacity} depthTest={false} renderOrder={8} />
}

type DimSet = { segs: Seg[]; thin: Seg[]; labels: LabelSpec[] }

function sideDims(def: SceneDef, scene: SceneId): DimSet {
  const big = scene === 'crossing'
  const s = def.supports
  const z = big ? 16 : 10
  const yS = big ? -18 : -1.4
  const yT = big ? -27 : -3.2
  const tick = big ? 2.2 : 0.5
  const spans = big ? C_SPANS : SPANS
  const length = big ? C_LENGTH : LENGTH
  const segs: Seg[] = [
    [[s[0], yS, z], [s[3], yS, z]],
    [[s[0], yT, z], [s[3], yT, z]],
    [[s[0], yT - tick, z], [s[0], yT + tick, z]],
    [[s[3], yT - tick, z], [s[3], yT + tick, z]],
    ...s.map((x) => [[x, yS - tick, z], [x, yS + tick, z]] as Seg),
  ]
  const thin: Seg[] = s.map((x) => [[x, yS, z], [x, big ? -2 : 0.2, z]] as Seg)
  const clearX = def.mid + (big ? 34 : 7)
  segs.push([[clearX, big ? 0 : 0.05, z], [clearX, def.soffit, z]])
  const name = (id: 'abutK' | 'pierK' | 'pierU' | 'abutU') => (scene === 'crossing' ? elementName('crossing', id) : elementName('z24', id))
  const labels: LabelSpec[] = [
    ...spans.map((v, i) => ({ id: `dim-span-${i}`, text: `${v.toFixed(big ? 0 : 1)} m`, pos: [(s[i] + s[i + 1]) / 2, yS + (big ? 4 : 0.75), z] as V3, priority: 18, tone: 'dim' as const, group: 'dim' as const })),
    { id: 'dim-total', text: `${length.toFixed(big ? 0 : 1)} m overall`, pos: [def.mid, yT + (big ? 4 : 0.75), z], priority: 17, tone: 'dim', group: 'dim' },
    { id: 'dim-clear', text: big ? `${def.soffit.toFixed(1)} m above water · illustrative` : `${def.soffit.toFixed(1)} m clearance · assumed`, pos: [clearX + (big ? 30 : 3.2), def.soffit / 2, z], priority: 16, tone: 'dim', group: 'dim' },
    { id: 'dim-n0', text: name('abutK'), pos: [s[0], def.deckTop + (big ? 9 : 2.2), z], priority: 15, tone: 'name', group: 'dim' },
    { id: 'dim-n1', text: name('pierK'), pos: [s[1], def.deckTop + (big ? 9 : 2.2), z], priority: 15, tone: 'name', group: 'dim' },
    { id: 'dim-n2', text: name('pierU'), pos: [s[2], def.deckTop + (big ? 9 : 2.2), z], priority: 15, tone: 'name', group: 'dim' },
    { id: 'dim-n3', text: name('abutU'), pos: [s[3], def.deckTop + (big ? 9 : 2.2), z], priority: 15, tone: 'name', group: 'dim' },
    { id: 'dim-under', text: big ? 'Navigation channel under the main span' : 'A1 motorway under the main span', pos: [def.mid, big ? -36 : -5.2, z], priority: 14, tone: 'name', group: 'dim' },
  ]
  return { segs, thin, labels }
}

function sectionDims(def: SceneDef, scene: SceneId): DimSet {
  const big = scene === 'crossing'
  const x = -0.08
  const w = big ? C_DECK_W : DECK_W
  const d = big ? C_DECK_D : DECK_D
  const top = def.deckTop
  const o = big ? 2.2 : 0.9
  const segs: Seg[] = [
    [[x, top + o, -w / 2], [x, top + o, w / 2]],
    [[x, top + o * 0.66, -w / 2], [x, top + o * 1.33, -w / 2]],
    [[x, top + o * 0.66, w / 2], [x, top + o * 1.33, w / 2]],
    [[x, top, w / 2 + o], [x, top - d, w / 2 + o]],
  ]
  const labels: LabelSpec[] = [
    { id: 'sec-w', text: `${w.toFixed(1)} m deck · ${big ? 'illustrative' : 'assumed'}`, pos: [x, top + o * 1.75, 0], priority: 18, tone: 'dim', group: 'dim' },
    { id: 'sec-d', text: `${d.toFixed(2)} m${big ? ' at midspan' : ''} · ${big ? 'illustrative' : 'assumed'}`, pos: [x, top - d - o * 0.9, w / 2 - o * 0.6], priority: 17, tone: 'dim', group: 'dim' },
    { id: 'sec-n', text: big ? `Haunched box girder · ${TENDONS} tendons in two webs · illustrative crossing` : `Box girder · ${TENDONS} tendons in two webs · skew ${ASSUMED.skewDeg}° assumed`, pos: [x, top - d - (big ? 4.6 : 1.5), 0], priority: 16, tone: 'name', group: 'dim' },
  ]
  return { segs, thin: [], labels }
}

function planDims(def: SceneDef, scene: SceneId): DimSet {
  const big = scene === 'crossing'
  const s = def.supports
  const spans = big ? C_SPANS : SPANS
  const labels: LabelSpec[] = [
    ...spans.map((v, i) => ({ id: `plan-${i}`, text: `${v.toFixed(0)} m`, pos: [(s[i] + s[i + 1]) / 2, def.deckTop + 1, big ? 22 : 7.5] as V3, priority: 16, tone: 'dim' as const, group: 'dim' as const })),
    { id: 'plan-road', text: big ? 'River, flowing south' : 'A1 motorway', pos: big ? [0, 0, -120] : [0, 1, -26], priority: 15, tone: 'name', group: 'dim' },
  ]
  return { segs: [], thin: [], labels }
}

function Ducts({ scene }: { scene: SceneId }) {
  const geo = scene === 'crossing' ? CROSS_TENDONS : Z24_TENDONS
  const r = scene === 'crossing' ? 0.16 : 0.045
  return (
    <group>
      {Array.from({ length: TENDONS }, (_, i) => {
        const { row } = tendonLayout(i)
        return (
          <mesh key={i} position={[-0.05, geo.profile(0, row), geo.zOf(i)]} rotation={[0, Math.PI / 2, 0]} renderOrder={9}>
            <circleGeometry args={[r, 16]} />
            <meshBasicMaterial color={C} toneMapped={false} depthTest={false} transparent />
          </mesh>
        )
      })}
    </group>
  )
}

export function Annotations() {
  const view = useStore((s) => s.annotView)
  const blueprint = useStore((s) => s.blueprint)
  const detail = useStore((s) => s.detail)
  const collapse = useStore((s) => s.collapsePhase)
  const scene = useStore((s) => s.scene)
  const seq = useStore((s) => s.seq)
  const def = sceneDef(scene)
  const calm = collapse === 'idle' && (seq === 'idle' || seq === 'done')
  const technical = detail === 'technical'
  const persp = view !== 'side' && view !== 'section' && view !== 'plan'
  const mode = !calm ? null : view === 'side' ? 'side' : view === 'section' ? 'section' : view === 'plan' ? 'plan' : persp && (technical || blueprint) ? 'side' : null
  const set = useMemo<DimSet | null>(() => (mode === 'side' ? sideDims(def, scene) : mode === 'section' ? sectionDims(def, scene) : mode === 'plan' ? planDims(def, scene) : null), [mode, def, scene])
  useEffect(() => {
    if (set) setLabels('dims', set.labels)
    else clearLabels('dims')
  }, [set])
  useEffect(() => () => clearLabels('dims'), [])
  const ref = useRef<THREE.Group>(null)
  useFade(ref)
  return (
    <group>
      <group position={[0, -2000, 0]}>
        <Line points={WARM} segments color={C} lineWidth={1} transparent opacity={0} depthTest={false} />
        <Line points={WARM} segments color={C} lineWidth={1} dashed dashSize={0.4} gapSize={0.3} transparent opacity={0} depthTest={false} />
      </group>
      <group ref={ref}>
        {set && set.segs.length > 0 && <Segments segs={set.segs} />}
        {set && set.thin.length > 0 && <Segments segs={set.thin} dashed width={0.8} opacity={0.6} />}
        <group visible={mode === 'section'}>
          <Ducts scene={scene} />
        </group>
      </group>
      {(blueprint || technical) && <Grid position={[0, scene === 'crossing' ? 0.05 : 0.08, 0]} args={[400, 400]} cellSize={scene === 'crossing' ? 5 : 1} cellThickness={0.5} cellColor="#2a5878" sectionSize={scene === 'crossing' ? 50 : 10} sectionThickness={1} sectionColor="#5aa7d0" fadeDistance={scene === 'crossing' ? 1200 : 260} fadeStrength={1.2} infiniteGrid />}
    </group>
  )
}
