import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useStore } from '../state/store'
import type { PartId } from '../state/store'
import { patch, setHighlight, setXray } from './materials'
import type { Patched } from './materials'
import { anim } from './anim'
import { deckRegistry } from './registry'
import { Tendons, tendonLayout } from './Tendons'
import type { TendonGeo } from './Tendons'
import { GhostOutline } from './Ghost'
import { useBridgeTextures } from './Bridge'
import { atmosphere } from './Atmosphere'
import { C_BED_Y, C_DECK_D, C_DECK_TOP, C_DECK_W, C_DECK_Y, C_HALF, C_HAUNCH, C_HINGE_X, C_MID, C_N_SEG, C_PIER_K, C_PIER_U, C_SECTION_HOLE, C_SECTION_OUTER, C_SEG, C_SOFFIT, C_SUPPORTS, C_WEB_Z } from './crossDims'

export const C_REST = Float32Array.from({ length: C_N_SEG }, (_, i) => -C_HALF + C_SEG * (i + 0.5))

export function crossPartForX(x: number): PartId {
  if (x < C_PIER_K) return 'span1'
  if (x > C_PIER_U) return 'span3'
  return 'span2'
}

const RANGE: Partial<Record<PartId, [number, number]>> = {
  span1: [C_SUPPORTS[0] - 2, C_PIER_K],
  span2: [C_PIER_K, C_PIER_U],
  span3: [C_PIER_U, C_SUPPORTS[3] + 2],
}

export function crossSection() {
  const shape = new THREE.Shape(C_SECTION_OUTER.map(([z, y]) => new THREE.Vector2(z, y)))
  shape.holes.push(new THREE.Path(C_SECTION_HOLE.map(([z, y]) => new THREE.Vector2(z, y))))
  const g = new THREE.ExtrudeGeometry(shape, { depth: C_SEG, bevelEnabled: false, steps: 1 })
  g.rotateY(Math.PI / 2)
  g.translate(-C_SEG / 2, 0, 0)
  return g
}

function withRest(g: THREE.BufferGeometry) {
  g.setAttribute('aRestX', new THREE.InstancedBufferAttribute(C_REST, 1))
  return g
}

function railGeo() {
  const parts: THREE.BufferGeometry[] = []
  for (const side of [-1, 1]) {
    const post = new THREE.BoxGeometry(0.12, 1.2, 0.12)
    post.translate(0, C_DECK_D / 2 + 0.35 + 0.6, side * (C_DECK_W / 2 - 0.18))
    parts.push(post)
    for (const h of [0.6, 1.15]) {
      const rail = new THREE.BoxGeometry(C_SEG, 0.08, 0.08)
      rail.translate(0, C_DECK_D / 2 + 0.35 + h, side * (C_DECK_W / 2 - 0.18))
      parts.push(rail)
    }
  }
  return mergeGeometries(parts)!
}

function barrierGeo() {
  const parts: THREE.BufferGeometry[] = []
  for (const side of [-1, 1]) {
    const c = new THREE.BoxGeometry(C_SEG, 0.35, 0.7)
    c.translate(0, C_DECK_D / 2 + 0.175, side * (C_DECK_W / 2 - 0.35))
    parts.push(c)
    const m = new THREE.BoxGeometry(C_SEG, 0.8, 0.5)
    m.translate(0, C_DECK_D / 2 + 0.4, 0)
    if (side > 0) parts.push(m)
  }
  return mergeGeometries(parts)!
}

export function useCrossMaterials() {
  const t = useBridgeTextures()
  return useMemo(() => {
    const concrete = (instanced: boolean, deform: boolean, haunch = false) =>
      patch(new THREE.MeshStandardMaterial({ map: t.cMap, normalMap: t.cNor, aoMap: t.cArm, roughnessMap: t.cArm, roughness: 1, metalness: 0, color: '#d6d3cc', normalScale: new THREE.Vector2(0.8, 0.8) }), { instanced, deform, texScale: 1 / 3.4, surface: 'concrete', haunch })
    return {
      deck: concrete(true, true, true),
      barrier: concrete(true, true),
      asphalt: patch(new THREE.MeshStandardMaterial({ map: t.aMap, normalMap: t.aNor, aoMap: t.aArm, roughnessMap: t.aArm, roughness: 1, metalness: 0, color: '#8e8e8e' }), { instanced: true, deform: true, texScale: 1 / 3, surface: 'asphalt4' }),
      steel: patch(new THREE.MeshStandardMaterial({ color: '#8d949c', metalness: 0.65, roughness: 0.42 }), { instanced: true, deform: true, surface: 'steel' }),
      pier: concrete(false, false),
      pierU: concrete(false, false),
      cols: concrete(false, false),
      colsU: concrete(false, false),
      abut: concrete(false, false),
      abutU: concrete(false, false),
      approach: concrete(false, false),
      approachU: concrete(false, false),
    }
  }, [t])
}

type CMats = ReturnType<typeof useCrossMaterials>

function pickHandlers(part: PartId | ((e: ThreeEvent<PointerEvent>) => PartId)) {
  const resolve = (e: ThreeEvent<PointerEvent>) => (typeof part === 'function' ? part(e) : part)
  return {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      useStore.getState().setHoverPart(resolve(e))
      document.body.style.cursor = 'pointer'
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      if (typeof part !== 'function') return
      e.stopPropagation()
      const p = resolve(e)
      if (useStore.getState().hoverPart !== p) useStore.getState().setHoverPart(p)
    },
    onPointerOut: () => {
      useStore.getState().setHoverPart(null)
      document.body.style.cursor = ''
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation()
      useStore.getState().selectPart(resolve(e as unknown as ThreeEvent<PointerEvent>))
    },
  }
}

const SECTION = crossSection()

function stripGeo() {
  const parts = [-1, 1].map((side) => new THREE.BoxGeometry(C_SEG, 0.07, 0.07).translate(0, C_DECK_D / 2 + 0.36, side * (C_DECK_W / 2 - 0.02)))
  return mergeGeometries(parts)!
}

const STRIP = patch(new THREE.MeshStandardMaterial({ color: '#2a2622', emissive: '#ffcf8a', emissiveIntensity: 0, toneMapped: false }), { instanced: true, deform: true })

function Deck({ mats }: { mats: CMats }) {
  const geos = useMemo(() => ({ girder: withRest(crossSection()), barrier: withRest(barrierGeo()), rail: withRest(railGeo()), strip: withRest(stripGeo()), road: withRest(new THREE.BoxGeometry(C_SEG, 0.1, C_DECK_W - 1.4).translate(0, C_DECK_D / 2 + 0.05, 0)) }), [])
  useFrame(() => {
    STRIP.emissiveIntensity = 0.2 + atmosphere.night * 3.2
  })
  const refs = useRef<(THREE.InstancedMesh | null)[]>([])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const list = refs.current.filter(Boolean) as THREE.InstancedMesh[]
    for (const mesh of list) {
      for (let i = 0; i < C_N_SEG; i++) mesh.setMatrixAt(i, m.makeTranslation(C_REST[i], C_DECK_Y, 0))
      mesh.instanceMatrix.needsUpdate = true
      mesh.frustumCulled = false
    }
    deckRegistry.meshes = list
    deckRegistry.rest = C_REST
    deckRegistry.y = C_DECK_Y
  }, [])
  const handlers = pickHandlers((e) => crossPartForX(C_REST[e.instanceId ?? 0]))
  const items: [THREE.BufferGeometry, THREE.Material, boolean][] = [
    [geos.girder, mats.deck, true],
    [geos.barrier, mats.barrier, true],
    [geos.road, mats.asphalt, true],
    [geos.rail, mats.steel, false],
    [geos.strip, STRIP, false],
  ]
  return (
    <group>
      {items.map(([g, m, pick], i) => (
        <instancedMesh key={i} ref={(r) => void (refs.current[i] = r)} args={[g, m, C_N_SEG]} castShadow receiveShadow {...(pick ? handlers : {})} />
      ))}
    </group>
  )
}

const PIER_X = 4.4
const PIER_Z = 8.6

function pierGeometry(h: number) {
  const s = new THREE.Shape()
  const hx = PIER_X / 2
  const hz = PIER_Z / 2
  const c = 0.9
  s.moveTo(-hx + c, -hz)
  s.lineTo(hx - c, -hz)
  s.lineTo(hx, -hz + c)
  s.lineTo(hx, hz - c)
  s.lineTo(hx - c, hz)
  s.lineTo(-hx + c, hz)
  s.lineTo(-hx, hz - c)
  s.lineTo(-hx, -hz + c)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false })
  g.rotateX(-Math.PI / 2)
  return g
}

function CPier({ x, mat, part, damaged }: { x: number; mat: Patched; part: PartId; damaged: boolean }) {
  const top = C_SOFFIT - C_HAUNCH
  const h = top - C_BED_Y
  const shaft = useMemo(() => pierGeometry(h - 2.2).translate(0, C_BED_Y, 0), [h])
  const head = useMemo(() => new THREE.BoxGeometry(PIER_X + 1.2, 2.2, PIER_Z + 1.4).translate(0, top - 1.1, 0), [top])
  const cap = useMemo(() => new THREE.BoxGeometry(11, 3.2, 15).translate(0, -0.4, 0), [])
  const g = useRef<THREE.Group>(null)
  const lamp = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(() => {
    if (g.current) {
      const settle = damaged ? anim.settleM : 0
      const tilt = damaged ? anim.tiltRad : 0
      g.current.position.y = -settle + tilt * 5
      g.current.rotation.z = tilt
    }
    if (lamp.current) lamp.current.emissiveIntensity = 0.4 + atmosphere.night * 8
  })
  const handlers = pickHandlers(part)
  return (
    <group position={[x, 0, 0]}>
      <mesh geometry={cap} material={mat} castShadow receiveShadow {...handlers} />
      <group ref={g}>
        <mesh geometry={shaft} material={mat} castShadow receiveShadow {...handlers} />
        <mesh geometry={head} material={mat} castShadow receiveShadow {...handlers} />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0, top - 0.6, s * (PIER_Z / 2 + 0.75)]}>
            <sphereGeometry args={[0.22, 10, 8]} />
            <meshStandardMaterial ref={s < 0 ? lamp : undefined} color="#ff5a4a" emissive="#ff2a1f" emissiveIntensity={1} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function CEndColumns({ x, mat, part, damaged }: { x: number; mat: Patched; part: PartId; damaged: boolean }) {
  const top = C_SOFFIT
  const colH = 3.4
  const col = useMemo(() => new THREE.BoxGeometry(1.4, colH, 1.4).translate(0, top - colH / 2 - 0.35, 0), [top])
  const hingeRef = useRef<THREE.Group>(null)
  const glow = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((st) => {
    const hinge = damaged ? anim.hingeGap : 0
    if (hingeRef.current) hingeRef.current.position.y = -hinge * 2.2
    if (glow.current) {
      glow.current.emissiveIntensity = hinge > 0.05 ? 1.2 + 0.6 * Math.sin(st.clock.elapsedTime * 4) : 0
      glow.current.color.set(hinge > 0.05 ? '#7a3b2e' : '#8a8780')
    }
  })
  const handlers = pickHandlers(part)
  return (
    <group position={[x, 0, 0]}>
      <group ref={hingeRef}>
        {[-4.4, 0, 4.4].map((o) => (
          <group key={o} position={[0, 0, o]}>
            <mesh geometry={col} material={mat} castShadow receiveShadow {...handlers} />
            <mesh position={[0, top - 0.17, 0]} {...handlers}>
              <boxGeometry args={[0.9, 0.34, 1.0]} />
              <meshStandardMaterial ref={o === 0 ? glow : undefined} color="#8a8780" emissive="#f06a6a" emissiveIntensity={0} roughness={0.9} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

function CAbutment({ x, dir, mat, part, damaged }: { x: number; dir: 1 | -1; mat: Patched; part: PartId; damaged: boolean }) {
  const seat = C_SOFFIT - 3.75
  const wall = useMemo(() => new THREE.BoxGeometry(6, seat - 14, 19).translate(dir * 0.6, (seat + 14) / 2, 0), [dir, seat])
  const back = useMemo(() => new THREE.BoxGeometry(1.0, C_DECK_TOP - seat + 0.1, 16).translate(dir * 0.95, (C_DECK_TOP + seat) / 2 - 0.05, 0), [dir, seat])
  const wing = useMemo(() => new THREE.BoxGeometry(14, C_DECK_TOP - 18, 1.0).translate(dir * 9, (C_DECK_TOP + 18) / 2 - 0.2, 0), [dir])
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!g.current) return
    const slide = damaged ? anim.slideM : 0
    g.current.position.y = -slide * 0.9
    g.current.rotation.z = dir * slide * 0.02
  })
  const handlers = pickHandlers(part)
  return (
    <group position={[x, 0, 0]}>
      <group ref={g}>
        <mesh geometry={wall} material={mat} castShadow receiveShadow {...handlers} />
        <mesh geometry={back} material={mat} castShadow receiveShadow {...handlers} />
        <mesh geometry={wing} material={mat} castShadow receiveShadow position={[0, 0, 9.0]} {...handlers} />
        <mesh geometry={wing} material={mat} castShadow receiveShadow position={[0, 0, -9.0]} {...handlers} />
      </group>
    </group>
  )
}

function CApproach({ x, dir, mat, part, damaged }: { x: number; dir: 1 | -1; mat: Patched; part: PartId; damaged: boolean }) {
  const geo = useMemo(() => new THREE.BoxGeometry(12, 0.5, C_DECK_W - 0.6).translate(dir * 6, -0.25, 0), [dir])
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!g.current) return
    const slide = damaged ? anim.slideM : 0
    g.current.position.y = C_DECK_TOP - 0.02 - slide * 0.9
    g.current.rotation.z = dir * (0.004 + slide * 0.03)
  })
  return (
    <group position={[x + dir * 1.45, 0, 0]}>
      <group ref={g}>
        <mesh geometry={geo} material={mat} castShadow receiveShadow {...pickHandlers(part)} />
      </group>
    </group>
  )
}

function CSlump() {
  const t = useBridgeTextures()
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (!ref.current) return
    const k = Math.max(0.001, anim.slideM / (0.45 * 3))
    ref.current.scale.set(1.5, 0.32 * k, 1.2)
    ref.current.visible = k > 0.01
  })
  return (
    <mesh ref={ref} position={[C_SUPPORTS[0] + 13, 13, -11]} rotation={[0, 0, -0.95]} scale={[1.5, 0.001, 1.2]} receiveShadow castShadow>
      <sphereGeometry args={[9, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <meshStandardMaterial map={t.gMap} normalMap={t.gNor} color="#7d7362" roughness={1} />
    </mesh>
  )
}

export function crossTendonY(x: number, row: number) {
  const k = 3.1
  const high = C_DECK_TOP - 0.3 * k - row * 0.09 * k
  const low = C_SOFFIT + 0.2 * k + row * 0.08 * k
  const end = C_DECK_Y - row * 0.06 * k
  const [x0, x1, x2, x3] = C_SUPPORTS
  if (x < x1) {
    const m = (x - x0) / (x1 - x0)
    const base = end + (high - end) * m
    return base - (base - low) * Math.sin(Math.PI * m) * 0.85
  }
  if (x > x2) {
    const m = (x - x2) / (x3 - x2)
    const base = high + (end - high) * m
    return base - (base - low) * Math.sin(Math.PI * m) * 0.85
  }
  const m = (x - x1) / (x2 - x1)
  return high - (high - low) * Math.sin(Math.PI * m)
}

export const CROSS_TENDONS: TendonGeo = {
  half: C_HALF,
  step: 3,
  radius: 0.11,
  profile: crossTendonY,
  zOf: (i) => {
    const { side, col } = tendonLayout(i)
    return side * (C_WEB_Z + (col ? 0.22 : -0.22))
  },
  cutOf: (i) => C_MID + 6 + (i % 5) * 4,
  gapW: 3.2,
  flashY: C_SOFFIT + 1,
  flashDist: 4,
  anchorR: 0.26,
  anchorDrop: 0.5,
}

function DeckEdges() {
  const geo = useMemo(() => {
    const base = new THREE.EdgesGeometry(SECTION, 25)
    const all: THREE.BufferGeometry[] = []
    for (let i = 0; i < C_N_SEG; i += 1) all.push(base.clone().translate(C_REST[i], C_DECK_Y, 0))
    return mergeGeometries(all)!
  }, [])
  const mat = useMemo(() => patch(new THREE.LineBasicMaterial({ color: '#7cc4e8', transparent: true, opacity: 0.9 }), { deform: true, haunch: true }), [])
  const blueprint = useStore((s) => s.blueprint)
  const collapse = useStore((s) => s.collapsePhase)
  return <lineSegments geometry={geo} material={mat} visible={blueprint && collapse === 'idle'} position={[0, 0, 0]} />
}

export function CrossingBridge({ mats, equip, xray, tendons, layer, reduced }: { mats: CMats; equip: number; xray: number; tendons: boolean; layer: boolean; reduced: boolean }) {
  const xr = useRef(0)
  const hoverPart = useStore((s) => s.hoverPart)
  const selectedPart = useStore((s) => s.selectedPart)
  const collapse = useStore((s) => s.collapsePhase)
  useFrame(() => {
    const focus = hoverPart ?? selectedPart
    const range = focus ? RANGE[focus] : undefined
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 260)
    setHighlight(mats.deck, range ? range[0] : 0, range ? range[1] : 0, range ? pulse : 0)
    setHighlight(mats.barrier, range ? range[0] : 0, range ? range[1] : 0, range ? pulse * 0.6 : 0)
    const whole = (p: PartId) => (focus === p ? pulse : 0)
    setHighlight(mats.pier, -1e5, 1e5, whole('pierK'))
    setHighlight(mats.pierU, -1e5, 1e5, whole('pierU'))
    setHighlight(mats.cols, -1e5, 1e5, whole('colsK'))
    setHighlight(mats.colsU, -1e5, 1e5, whole('colsU'))
    setHighlight(mats.abut, -1e5, 1e5, whole('abutK'))
    setHighlight(mats.abutU, -1e5, 1e5, whole('abutU'))
    setHighlight(mats.approach, -1e5, 1e5, whole('approachK'))
    setHighlight(mats.approachU, -1e5, 1e5, whole('approachU'))
    xr.current += (xray - xr.current) * (reduced ? 1 : 0.12)
    const xv = xr.current < 0.01 ? 0 : xr.current
    for (const m of [mats.deck, mats.barrier, mats.asphalt]) setXray(m, xv)
    setXray(mats.steel, xv * 0.6)
  })
  return (
    <group>
      <Deck mats={mats} />
      <DeckEdges />
      <GhostOutline section={SECTION} rest={C_REST} y={C_DECK_Y} dispK={3} haunch />
      <CPier x={C_PIER_K} mat={mats.pier} part="pierK" damaged />
      <CPier x={C_PIER_U} mat={mats.pierU} part="pierU" damaged={false} />
      <group visible={equip > 0.5} position={[C_PIER_K + 3.4, 1.2, 0]}>
        {[-3.6, 0, 3.6].map((z) => (
          <mesh key={z} position={[0, 0.6, z]} castShadow>
            <boxGeometry args={[1.2, 1.6, 1.2]} />
            <meshStandardMaterial color="#c08a2c" metalness={0.5} roughness={0.5} />
          </mesh>
        ))}
      </group>
      <CEndColumns x={C_HINGE_X} mat={mats.cols} part="colsK" damaged />
      <CEndColumns x={C_SUPPORTS[3] - 1.6} mat={mats.colsU} part="colsU" damaged={false} />
      <CAbutment x={C_SUPPORTS[0]} dir={-1} mat={mats.abut} part="abutK" damaged />
      <CAbutment x={C_SUPPORTS[3]} dir={1} mat={mats.abutU} part="abutU" damaged={false} />
      <CApproach x={C_SUPPORTS[0]} dir={-1} mat={mats.approach} part="approachK" damaged />
      <CApproach x={C_SUPPORTS[3]} dir={1} mat={mats.approachU} part="approachU" damaged={false} />
      <CSlump />
      <Tendons geo={CROSS_TENDONS} visible={(tendons || layer) && collapse === 'idle'} layer={layer && !tendons} />
    </group>
  )
}
