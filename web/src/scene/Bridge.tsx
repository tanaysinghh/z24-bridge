import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { ThreeElements, ThreeEvent } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { live, useStore } from '../state/store'
import type { PartId } from '../state/store'
import { DECK_D, DECK_SOFFIT, DECK_TOP, DECK_W, HALF, MID, N_SEG, PIER_K, PIER_U, SECTION_HOLE, SECTION_OUTER, SEG, SKEW, SPANS, SUPPORTS, TENDONS } from './dims'
import { GU, dispAt, patch, setHighlight, setXray } from './materials'
import { damageParams } from './damage'
import { anim } from './anim'
import type { Patched } from './materials'

export const DECK_Y = DECK_TOP - DECK_D / 2

export const deckRegistry = {
  meshes: [] as THREE.InstancedMesh[],
  rest: Float32Array.from({ length: N_SEG }, (_, i) => -HALF + SEG * (i + 0.5)),
}

export function partForX(x: number): PartId {
  if (x < SUPPORTS[1]) return 'span1'
  if (x > SUPPORTS[2]) return 'span3'
  return 'span2'
}

export const PART_RANGE: Partial<Record<PartId, [number, number]>> = {
  span1: [SUPPORTS[0] - 1, SUPPORTS[1]],
  span2: [SUPPORTS[1], SUPPORTS[2]],
  span3: [SUPPORTS[2], SUPPORTS[3] + 1],
}

function sectionGeometry() {
  const shape = new THREE.Shape(SECTION_OUTER.map(([z, y]) => new THREE.Vector2(z, y)))
  shape.holes.push(new THREE.Path(SECTION_HOLE.map(([z, y]) => new THREE.Vector2(z, y))))
  const g = new THREE.ExtrudeGeometry(shape, { depth: SEG, bevelEnabled: false, steps: 1 })
  g.rotateY(Math.PI / 2)
  g.translate(-SEG / 2, DECK_D / 2, 0)
  return g
}

function railGeometry() {
  const parts: THREE.BufferGeometry[] = []
  for (const side of [-1, 1]) {
    const post = new THREE.BoxGeometry(0.08, 1.0, 0.08)
    post.translate(0, DECK_D / 2 + 0.25 + 0.5, side * (DECK_W / 2 - 0.12))
    parts.push(post)
    for (const h of [0.55, 1.0]) {
      const rail = new THREE.BoxGeometry(SEG, 0.06, 0.06)
      rail.translate(0, DECK_D / 2 + 0.25 + h, side * (DECK_W / 2 - 0.12))
      parts.push(rail)
    }
  }
  return mergeGeometries(parts)!
}

function curbGeometry() {
  const parts: THREE.BufferGeometry[] = []
  for (const side of [-1, 1]) {
    const c = new THREE.BoxGeometry(SEG, 0.25, 0.55)
    c.translate(0, DECK_D / 2 + 0.125, side * (DECK_W / 2 - 0.275))
    parts.push(c)
  }
  return mergeGeometries(parts)!
}

function withRest(g: THREE.BufferGeometry) {
  g.setAttribute('aRestX', new THREE.InstancedBufferAttribute(deckRegistry.rest, 1))
  return g
}

const TEXTURES = {
  cMap: '/assets/tex/concrete_diff.jpg',
  cNor: '/assets/tex/concrete_nor.jpg',
  cArm: '/assets/tex/concrete_arm.jpg',
  aMap: '/assets/tex/asphalt_diff.jpg',
  aNor: '/assets/tex/asphalt_nor.jpg',
  aArm: '/assets/tex/asphalt_arm.jpg',
  gMap: '/assets/tex/ground_diff.jpg',
  gNor: '/assets/tex/ground_nor.jpg',
  gArm: '/assets/tex/ground_arm.jpg',
}

export function useBridgeTextures() {
  const t = useTexture(TEXTURES)
  useMemo(() => {
    for (const [k, tex] of Object.entries(t)) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping
      tex.anisotropy = 8
      tex.colorSpace = k.endsWith('Map') ? THREE.SRGBColorSpace : THREE.NoColorSpace
      tex.needsUpdate = true
    }
  }, [t])
  return t
}

export type Mats = ReturnType<typeof useMaterials>

export function useMaterials() {
  const t = useBridgeTextures()
  return useMemo(() => {
    const concrete = (instanced: boolean, deform: boolean) =>
      patch(new THREE.MeshStandardMaterial({ map: t.cMap, normalMap: t.cNor, aoMap: t.cArm, roughnessMap: t.cArm, roughness: 1, metalness: 0, color: '#d9d6d0', normalScale: new THREE.Vector2(0.8, 0.8) }), {
        instanced,
        deform,
        texScale: 1 / 2.7,
        surface: 'concrete',
      })
    const asphalt = patch(new THREE.MeshStandardMaterial({ map: t.aMap, normalMap: t.aNor, aoMap: t.aArm, roughnessMap: t.aArm, roughness: 1, metalness: 0, color: '#9a9a9a' }), {
      instanced: true,
      deform: true,
      texScale: 1 / 3,
      surface: 'asphalt',
    })
    const steel = patch(new THREE.MeshStandardMaterial({ color: '#8d949c', metalness: 0.65, roughness: 0.42 }), { instanced: true, deform: true, surface: 'steel' })
    return {
      deck: concrete(true, true),
      curb: concrete(true, true),
      asphalt,
      steel,
      pier: concrete(false, false),
      pierU: concrete(false, false),
      cols: concrete(false, false),
      colsU: concrete(false, false),
      abut: concrete(false, false),
      abutU: concrete(false, false),
      approach: concrete(false, false),
      approachU: concrete(false, false),
      tex: t,
    }
  }, [t])
}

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

function Deck({ mats }: { mats: Mats }) {
  const geos = useMemo(() => ({ girder: withRest(sectionGeometry()), curb: withRest(curbGeometry()), rail: withRest(railGeometry()), road: withRest(new THREE.BoxGeometry(SEG, 0.09, DECK_W - 1.1).translate(0, DECK_D / 2 + 0.045, 0)) }), [])
  const refs = useRef<(THREE.InstancedMesh | null)[]>([])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const list = refs.current.filter(Boolean) as THREE.InstancedMesh[]
    for (const mesh of list) {
      for (let i = 0; i < N_SEG; i++) mesh.setMatrixAt(i, m.makeTranslation(deckRegistry.rest[i], DECK_Y, 0))
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
      mesh.frustumCulled = false
    }
    deckRegistry.meshes = list
  }, [])
  const handlers = pickHandlers((e) => partForX(deckRegistry.rest[e.instanceId ?? 0]))
  const items: [THREE.BufferGeometry, THREE.Material, boolean][] = [
    [geos.girder, mats.deck, true],
    [geos.curb, mats.curb, true],
    [geos.road, mats.asphalt, true],
    [geos.rail, mats.steel, false],
  ]
  return (
    <group>
      {items.map(([g, m, pick], i) => (
        <instancedMesh key={i} ref={(r) => void (refs.current[i] = r)} args={[g, m, N_SEG]} castShadow receiveShadow {...(pick ? handlers : {})} />
      ))}
    </group>
  )
}

function DeckEdges() {
  const geo = useMemo(() => {
    const base = new THREE.EdgesGeometry(sectionGeometry(), 25)
    const all: THREE.BufferGeometry[] = []
    for (let i = 0; i < N_SEG; i++) all.push(base.clone().translate(deckRegistry.rest[i], DECK_Y, 0))
    return mergeGeometries(all)!
  }, [])
  const mat = useMemo(() => patch(new THREE.LineBasicMaterial({ color: '#7cc4e8', transparent: true, opacity: 0.9 }), { deform: true }), [])
  const blueprint = useStore((s) => s.blueprint)
  const collapse = useStore((s) => s.collapsePhase)
  return <lineSegments geometry={geo} material={mat} visible={blueprint && collapse === 'idle'} />
}

function Edges({ geometry, visible }: { geometry: THREE.BufferGeometry; visible: boolean }) {
  const geo = useMemo(() => new THREE.EdgesGeometry(geometry, 25), [geometry])
  return (
    <lineSegments geometry={geo} visible={visible} raycast={() => null}>
      <lineBasicMaterial color="#7cc4e8" />
    </lineSegments>
  )
}

function Solid({ geometry, material, part, blueprint, ...rest }: { geometry: THREE.BufferGeometry; material: THREE.Material; part?: PartId; blueprint: boolean } & Omit<ThreeElements['mesh'], 'geometry' | 'material'>) {
  return (
    <mesh geometry={geometry} material={material} castShadow receiveShadow {...(part ? pickHandlers(part) : {})} {...rest}>
      <Edges geometry={geometry} visible={blueprint} />
    </mesh>
  )
}

const PIER_W = 5.2
const PIER_T = 1.0

function Pier({ x, mat, part, damaged, blueprint }: { x: number; mat: Patched; part: PartId; damaged: boolean; blueprint: boolean }) {
  const h = DECK_SOFFIT - 0.6
  const wall = useMemo(() => new THREE.BoxGeometry(PIER_T, h + 2.5, PIER_W).translate(0, (h + 2.5) / 2 - 2.5 + 0.6, 0), [h])
  const footing = useMemo(() => new THREE.BoxGeometry(2.8, 0.9, PIER_W + 1.6).translate(0, 0.15, 0), [])
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!g.current) return
    const settle = damaged ? anim.settleM : 0
    const tilt = damaged ? anim.tiltRad : 0
    g.current.position.y = -settle + tilt * 5
    g.current.rotation.z = tilt
  })
  return (
    <group position={[x, 0, 0]} rotation={[0, SKEW, 0]}>
      <Solid geometry={footing} material={mat} part={part} blueprint={blueprint} />
      <group ref={g}>
        <Solid geometry={wall} material={mat} part={part} blueprint={blueprint} />
      </group>
    </group>
  )
}

function Jacks({ visible }: { visible: boolean }) {
  return (
    <group position={[PIER_K, 0, 0]} rotation={[0, SKEW, 0]} visible={visible}>
      {[-1.9, 0, 1.9].map((z) => (
        <group key={z} position={[1.25, 0.95, z]}>
          <mesh castShadow>
            <boxGeometry args={[0.5, 0.7, 0.5]} />
            <meshStandardMaterial color="#c08a2c" metalness={0.5} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.45, 0]} castShadow>
            <cylinderGeometry args={[0.12, 0.12, 0.3, 12]} />
            <meshStandardMaterial color="#9aa2aa" metalness={0.8} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

const COL_OFFS = [-2.7, 0, 2.7]

function EndColumns({ x, mat, part, damaged, blueprint }: { x: number; mat: Patched; part: PartId; damaged: boolean; blueprint: boolean }) {
  const top = DECK_SOFFIT
  const col = useMemo(() => new THREE.BoxGeometry(0.6, top - 0.35 - 0.25, 0.6).translate(0, (top - 0.35 - 0.25) / 2 + 0.35, 0), [top])
  const base = useMemo(() => new THREE.BoxGeometry(1.6, 0.7, 8.6).translate(0, 0, 0), [])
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
  return (
    <group position={[x, 0, 0]} rotation={[0, SKEW, 0]}>
      <Solid geometry={base} material={mat} part={part} blueprint={blueprint} />
      <group ref={hingeRef}>
        {COL_OFFS.map((o) => (
          <group key={o} position={[0, 0, o]}>
            <Solid geometry={col} material={mat} part={part} blueprint={blueprint} />
            <mesh position={[0, top - 0.125, 0]} {...pickHandlers(part)}>
              <boxGeometry args={[0.36, 0.25, 0.42]} />
              <meshStandardMaterial ref={glow} color="#8a8780" emissive="#f06a6a" emissiveIntensity={0} roughness={0.9} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}

function Abutment({ x, dir, mat, part, damaged, blueprint }: { x: number; dir: 1 | -1; mat: Patched; part: PartId; damaged: boolean; blueprint: boolean }) {
  const h = DECK_TOP - 0.15
  const wall = useMemo(() => new THREE.BoxGeometry(1.3, h + 1, 11.2).translate(0, (h + 1) / 2 - 1, 0), [h])
  const wing = useMemo(() => new THREE.BoxGeometry(7, h + 1, 0.6).translate(dir * 3.5, (h + 1) / 2 - 1, 0), [h, dir])
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!g.current) return
    const slide = damaged ? anim.slideM : 0
    g.current.position.y = -slide * 0.9
    g.current.rotation.z = dir * slide * 0.06
  })
  return (
    <group position={[x + dir * 0.65, 0, 0]} rotation={[0, SKEW, 0]}>
      <group ref={g}>
        <Solid geometry={wall} material={mat} part={part} blueprint={blueprint} />
        <Solid geometry={wing} material={mat} part={part} blueprint={blueprint} position={[0, 0, 5.3]} />
        <Solid geometry={wing} material={mat} part={part} blueprint={blueprint} position={[0, 0, -5.3]} />
      </group>
    </group>
  )
}

function ApproachSlab({ x, dir, mat, part, damaged, blueprint }: { x: number; dir: 1 | -1; mat: Patched; part: PartId; damaged: boolean; blueprint: boolean }) {
  const geo = useMemo(() => new THREE.BoxGeometry(5, 0.3, DECK_W - 0.4).translate(dir * 2.5, -0.15, 0), [dir])
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!g.current) return
    const slide = damaged ? anim.slideM : 0
    g.current.position.y = DECK_TOP - 0.02 - slide * 0.9
    g.current.rotation.z = dir * (0.01 + slide * 0.08)
  })
  return (
    <group position={[x + dir * 1.3, 0, 0]}>
      <group ref={g}>
        <Solid geometry={geo} material={mat} part={part} blueprint={blueprint} />
      </group>
    </group>
  )
}

function Slump() {
  const t = useBridgeTextures()
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (!ref.current) return
    const k = Math.max(0.001, anim.slideM / 0.45)
    ref.current.scale.set(1.6, 0.16 * k, 1)
    ref.current.visible = k > 0.01
  })
  return (
    <mesh ref={ref} position={[SUPPORTS[0] - 7, -0.2, -9]} rotation={[0, SKEW, 0]} scale={[1.6, 0.001, 1]} receiveShadow>
      <sphereGeometry args={[7, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <meshStandardMaterial map={t.gMap} normalMap={t.gNor} color="#8f8670" roughness={1} />
    </mesh>
  )
}

export function tendonLayout(i: number) {
  const side = i < TENDONS / 2 ? -1 : 1
  const j = i % (TENDONS / 2)
  const row = Math.floor(j / 2)
  const col = j % 2
  return { side, row, col }
}

export function tendonY(x: number, row: number) {
  const high = DECK_TOP - 0.3 - row * 0.09
  const low = DECK_SOFFIT + 0.14 + row * 0.08
  const end = DECK_TOP - DECK_D / 2 - row * 0.06
  const [x0, x1, x2, x3] = SUPPORTS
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

export const RUPTURE_ORDER = [0, TENDONS / 2, 3, TENDONS / 2 + 3, 5, TENDONS / 2 + 5, 1, TENDONS / 2 + 1]

function Tendons({ ruptured, anchors, visible }: { ruptured: number; anchors: number; visible: boolean }) {
  const data = useMemo(() => {
    return Array.from({ length: TENDONS }, (_, i) => {
      const { side, row, col } = tendonLayout(i)
      const z = side * (2.42 + (col ? 0.08 : -0.08))
      const pts: THREE.Vector3[] = []
      for (let x = -HALF + 0.1; x <= HALF - 0.1 + 1e-6; x += 1) pts.push(new THREE.Vector3(x, tendonY(x, row), z))
      const curve = new THREE.CatmullRomCurve3(pts)
      const geo = new THREE.TubeGeometry(curve, 160, 0.035, 6, false)
      const cut = MID + 1.5 + (i % 5) * 0.9
      const mat = patch(new THREE.MeshStandardMaterial({ color: '#9fb4c6', metalness: 0.7, roughness: 0.35, emissive: '#5cc8e6', emissiveIntensity: 0.25 }), { deform: true })
      const gap = { value: 0 }
      mat.onBeforeCompile = ((orig) => (shader: THREE.WebGLProgramParametersWithUniforms, r: THREE.WebGLRenderer) => {
        orig(shader, r)
        shader.uniforms.uGapX = { value: cut }
        shader.uniforms.uGap = gap
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGapX; uniform float uGap;').replace('transformed.y += vdDisp(vdX);', 'transformed.y += vdDisp(vdX) - 0.18 * uGap * exp(-pow((vdX - uGapX) / 1.4, 2.0));')
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGapX; uniform float uGap;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (abs(vVd.x - uGapX) < uGap * 0.7) discard;\n if (vVd.x > uCutX + 0.01) discard;')
      })(mat.onBeforeCompile)
      mat.customProgramCacheKey = () => 'vd-tendon'
      return { geo, mat, gap, cut, z, row }
    })
  }, [])
  const flash = useRef<THREE.PointLight>(null)
  const prev = useRef(0)
  const flashAt = useRef({ t: -10, x: 0, z: 0 })
  useFrame((st, dt) => {
    const order = RUPTURE_ORDER.slice(0, ruptured)
    data.forEach((d, i) => {
      const broken = order.includes(i)
      d.gap.value = THREE.MathUtils.damp(d.gap.value, broken ? 1 : 0, 6, dt)
      d.mat.color.set(broken ? '#f06a6a' : '#9fb4c6')
      d.mat.emissive.set(broken ? '#f06a6a' : '#5cc8e6')
    })
    if (ruptured > prev.current) {
      const d = data[RUPTURE_ORDER[ruptured - 1]]
      flashAt.current = { t: st.clock.elapsedTime, x: d.cut, z: d.z }
    }
    prev.current = ruptured
    if (flash.current) {
      const age = st.clock.elapsedTime - flashAt.current.t
      flash.current.intensity = age < 0.6 ? 60 * (1 - age / 0.6) : 0
      flash.current.position.set(flashAt.current.x, DECK_SOFFIT + 0.3, flashAt.current.z)
    }
  })
  return (
    <group visible={visible}>
      {data.map((d, i) => (
        <mesh key={i} geometry={d.geo} material={d.mat} {...pickHandlers('tendons')} />
      ))}
      <pointLight ref={flash} color="#ffb070" distance={8} intensity={0} />
      <Anchors failed={anchors} />
    </group>
  )
}

function Anchors({ failed }: { failed: number }) {
  const items = useMemo(
    () =>
      Array.from({ length: TENDONS }, (_, i) => {
        const { side, row, col } = tendonLayout(i)
        return { y: tendonY(-HALF + 0.1, row), z: side * (2.42 + (col ? 0.08 : -0.08)) }
      }),
    [],
  )
  return (
    <group>
      {items.map((a, i) => {
        const bad = RUPTURE_ORDER.slice(0, failed).includes(i)
        return (
          <group key={i}>
            <mesh position={[-HALF - 0.04 - (bad ? 0.18 : 0), a.y, a.z]} rotation={[0, 0, Math.PI / 2 + (bad ? 0.4 : 0)]} {...pickHandlers('anchorsK')}>
              <cylinderGeometry args={[0.09, 0.11, 0.14, 10]} />
              <meshStandardMaterial color={bad ? '#f06a6a' : '#b8c2cc'} emissive={bad ? '#f06a6a' : '#000000'} emissiveIntensity={bad ? 0.8 : 0} metalness={0.7} roughness={0.35} />
            </mesh>
            <mesh position={[HALF + 0.04, a.y, a.z]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.09, 0.11, 0.14, 10]} />
              <meshStandardMaterial color="#b8c2cc" metalness={0.7} roughness={0.35} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

function Ghost() {
  const prediction = useStore((s) => s.prediction)
  const ghost = useStore((s) => s.ghost)
  const geo = useMemo(() => {
    const g = sectionGeometry()
    const all: THREE.BufferGeometry[] = []
    for (let i = 0; i < N_SEG; i++) all.push(new THREE.EdgesGeometry(g, 25).translate(deckRegistry.rest[i], DECK_Y, 0))
    return mergeGeometries(all)!
  }, [])
  const mat = useMemo(() => {
    const m = new THREE.LineBasicMaterial({ color: '#4cc39a', transparent: true, opacity: 0.55, depthTest: false })
    const u = { uS: { value: 0 }, uT: { value: 0 }, uH: { value: 0 }, uL: { value: 0 } }
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, GU, u)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform vec4 uSup; uniform float uS; uniform float uT; uniform float uH; uniform float uL;`)
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = vec3(position);
 float x = position.x;
 float k1 = smoothstep(uSup.x, uSup.y, x) * (1.0 - smoothstep(uSup.y, uSup.z, x));
 float m = clamp((x - uSup.y) / (uSup.z - uSup.y), 0.0, 1.0);
 transformed.y += -uS * k1 - uL * (1.0 - smoothstep(uSup.x, uSup.y, x)) - uH * (1.0 - smoothstep(uSup.x, uSup.x + 7.0, x)) - uT * 0.9 * sin(3.14159265 * m);`,
        )
    }
    m.userData.u = u
    return m
  }, [])
  const truth = prediction?.truth
  const show = ghost && !!truth && truth.label !== prediction?.prediction.label
  useEffect(() => {
    if (!truth) return
    const d = damageParams(truth.label, truth.defined_dsi)
    const u = mat.userData.u
    u.uS.value = d.settleM
    u.uT.value = d.tendonLoss
    u.uH.value = d.hingeGap
    u.uL.value = d.slideM
  }, [truth, mat])
  return <lineSegments geometry={geo} material={mat} visible={show} renderOrder={10} raycast={() => null} />
}

export function Bridge({ mats, d, xray, tendons, reduced }: { mats: Mats; d: { tendons: number; anchors: number; equip: number }; xray: number; tendons: boolean; reduced: boolean }) {
  const xr = useRef(0)
  const blueprint = useStore((s) => s.blueprint)
  const hoverPart = useStore((s) => s.hoverPart)
  const selectedPart = useStore((s) => s.selectedPart)
  const collapse = useStore((s) => s.collapsePhase)
  useFrame(() => {
    const focus = hoverPart ?? selectedPart
    const range = focus ? PART_RANGE[focus] : undefined
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 260)
    setHighlight(mats.deck, range ? range[0] : 0, range ? range[1] : 0, range ? pulse : 0)
    setHighlight(mats.curb, range ? range[0] : 0, range ? range[1] : 0, range ? pulse * 0.6 : 0)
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
    for (const m of [mats.deck, mats.curb, mats.asphalt]) setXray(m, xv)
    setXray(mats.steel, xv * 0.6)
    live.cameraTarget[1] = dispAt(MID)
  })
  return (
    <group>
      <Deck mats={mats} />
      <DeckEdges />
      <Ghost />
      <Pier x={PIER_K} mat={mats.pier} part="pierK" damaged blueprint={blueprint} />
      <Pier x={PIER_U} mat={mats.pierU} part="pierU" damaged={false} blueprint={blueprint} />
      <Jacks visible={d.equip > 0.5} />
      <EndColumns x={SUPPORTS[0] + 0.6} mat={mats.cols} part="colsK" damaged blueprint={blueprint} />
      <EndColumns x={SUPPORTS[3] - 0.6} mat={mats.colsU} part="colsU" damaged={false} blueprint={blueprint} />
      <Abutment x={SUPPORTS[0]} dir={-1} mat={mats.abut} part="abutK" damaged blueprint={blueprint} />
      <Abutment x={SUPPORTS[3]} dir={1} mat={mats.abutU} part="abutU" damaged={false} blueprint={blueprint} />
      <ApproachSlab x={SUPPORTS[0]} dir={-1} mat={mats.approach} part="approachK" damaged blueprint={blueprint} />
      <ApproachSlab x={SUPPORTS[3]} dir={1} mat={mats.approachU} part="approachU" damaged={false} blueprint={blueprint} />
      <Slump />
      <Tendons ruptured={d.tendons} anchors={d.anchors} visible={tendons && collapse === 'idle'} />
    </group>
  )
}

export const SPAN_LABELS = SPANS.map((s, i) => ({ length: s, x: (SUPPORTS[i] + SUPPORTS[i + 1]) / 2 }))
