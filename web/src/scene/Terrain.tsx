import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { live, useStore } from '../state/store'
import { ASSUMED, DECK_TOP, HALF, SKEW } from './dims'
import { useBridgeTextures } from './Bridge'
import { DISSOLVE, dissolve, softSprite } from './materials'
import { atmosphere } from './Atmosphere'
import { collapseRegistry, trafficRegistry } from './registry'
import { seqClock } from '../state/seq'

const TAN = Math.tan(SKEW)
const COS = Math.cos(SKEW)
const SIN = Math.sin(SKEW)
const HW = ASSUMED.highwayWidth
const ROAD_LEN = 620
const ABUT_BACK = HALF + 1.3

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

export function noise(x: number, y: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy)
  const b = hash(ix + 1, iy)
  const c = hash(ix, iy + 1)
  const d = hash(ix + 1, iy + 1)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

export function highwayDist(x: number, z: number) {
  return Math.abs(x * COS - z * SIN)
}

export function groundHeight(x: number, z: number) {
  const u = x - z * TAN
  const au = Math.abs(u)
  const plateau = DECK_TOP - 0.17
  const az = Math.abs(z)
  const lateral = Math.max(0, az - 5.4) / 1.6
  let h = 0
  if (au >= ABUT_BACK - 0.05) {
    const along = 1 - smooth(85, 150, au)
    h = Math.max(0, plateau * along - lateral)
  } else {
    const run = ABUT_BACK - au
    h = Math.max(0, plateau - lateral - run / 1.6) * smooth(5.0, 6.4, az)
  }
  const r = Math.hypot(x, z)
  h += (noise(x * 0.012, z * 0.012) * 18 + noise(x * 0.04, z * 0.04) * 4 - 6) * smooth(170, 260, r) * smooth(22, 48, highwayDist(x, z))
  h += (noise(x * 0.08, z * 0.08) - 0.5) * 0.35 * smooth(16, 26, highwayDist(x, z))
  if (highwayDist(x, z) < 14.5) h = Math.min(h, au > ABUT_BACK - 0.05 ? h : 0)
  return h
}

function Ground() {
  const t = useBridgeTextures()
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(620, 620, 156, 156)
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i)))
    g.computeVertexNormals()
    return g
  }, [])
  const mat = useMemo(() => {
    const maps = [t.gMap, t.gNor, t.gArm].map((x) => {
      const c = x.clone()
      c.repeat.set(70, 70)
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.needsUpdate = true
      return c
    })
    const m = new THREE.MeshStandardMaterial({ map: maps[0], normalMap: maps[1], aoMap: maps[2], roughnessMap: maps[2], color: '#a7ad97', roughness: 1 })
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGw = position;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGw;\nfloat gh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nfloat gn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1.0, 0.0)), u.x), mix(gh(i + vec2(0.0, 1.0)), gh(i + vec2(1.0, 1.0)), u.x), u.y); }')
        .replace('#include <map_fragment>', '#include <map_fragment>\n float gm = gn(vGw.xz * 0.02) * 0.6 + gn(vGw.xz * 0.07) * 0.4;\n diffuseColor.rgb *= mix(vec3(0.78, 0.8, 0.7), vec3(1.08, 1.04, 0.94), gm);')
    }
    return m
  }, [t])
  return <mesh geometry={geo} material={mat} receiveShadow />
}

function highwayMaterial(tex: ReturnType<typeof useBridgeTextures>) {
  const maps = [tex.aMap, tex.aNor, tex.aArm].map((x) => {
    const c = x.clone()
    c.repeat.set(HW / 4, ROAD_LEN / 4)
    c.wrapS = c.wrapT = THREE.RepeatWrapping
    c.needsUpdate = true
    return c
  })
  const m = new THREE.MeshStandardMaterial({ map: maps[0], normalMap: maps[1], aoMap: maps[2], roughnessMap: maps[2], color: '#8c8c8c', roughness: 1 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vHw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHw = uv;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vHw;').replace(
      '#include <map_fragment>',
      `#include <map_fragment>
 float w = vHw.x * ${HW.toFixed(1)} - ${(HW / 2).toFixed(2)};
 float a = vHw.y * ${ROAD_LEN.toFixed(1)};
 float solid = 0.0;
 solid += step(abs(abs(w) - 9.0), 0.08);
 solid += step(abs(abs(w) - 1.5), 0.08);
 float dash = step(abs(abs(w) - 5.25), 0.07) * step(fract(a / 12.0), 0.25);
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86), clamp(solid + dash, 0.0, 1.0) * 0.9);
 diffuseColor.rgb *= mix(1.0, 1.12, step(9.0, abs(w)));`,
    )
  }
  return m
}

function Highway() {
  const t = useBridgeTextures()
  const mat = useMemo(() => highwayMaterial(t), [t])
  const posts = useRef<THREE.InstancedMesh>(null)
  const count = Math.floor(ROAD_LEN / 4) * 2
  useLayoutEffect(() => {
    if (!posts.current) return
    const m = new THREE.Matrix4()
    let k = 0
    for (const side of [-1, 1])
      for (let i = 0; i < count / 2; i++) {
        const along = -ROAD_LEN / 2 + i * 4
        m.makeTranslation(side * 11.2, 0.45, along)
        posts.current.setMatrixAt(k++, m)
      }
    posts.current.instanceMatrix.needsUpdate = true
  }, [count])
  return (
    <group rotation={[0, SKEW, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} material={mat} receiveShadow onClick={(e) => (e.stopPropagation(), useStore.getState().selectPart('highway'))}>
        <planeGeometry args={[HW, ROAD_LEN, 1, 1]} />
      </mesh>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.6, 0.85, ROAD_LEN]} />
        <meshStandardMaterial color="#b9b6ae" roughness={0.9} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 11.2, 0.72, 0]} castShadow>
          <boxGeometry args={[0.08, 0.3, ROAD_LEN]} />
          <meshStandardMaterial color="#a4abb2" metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
      <instancedMesh ref={posts} args={[undefined, undefined, count]} castShadow>
        <boxGeometry args={[0.12, 0.9, 0.12]} />
        <meshStandardMaterial color="#7d848b" metalness={0.6} roughness={0.5} />
      </instancedMesh>
    </group>
  )
}

function ApproachRoads() {
  const t = useBridgeTextures()
  const geos = useMemo(
    () =>
      [-1, 1].map((dir) => {
        const len = 150 - (ABUT_BACK + 5)
        const g = new THREE.PlaneGeometry(len, 7.4, 90, 1)
        g.rotateX(-Math.PI / 2)
        g.translate(dir * (ABUT_BACK + 5 + len / 2), 0, 0)
        const p = g.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i)
          const z = p.getZ(i)
          const sx = x + z * TAN
          p.setX(i, sx)
          p.setY(i, groundHeight(sx, z) + 0.06)
        }
        g.computeVertexNormals()
        return g
      }),
    [],
  )
  const mat = useMemo(() => {
    const maps = [t.aMap, t.aNor].map((x) => {
      const c = x.clone()
      c.repeat.set(30, 2)
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.needsUpdate = true
      return c
    })
    return new THREE.MeshStandardMaterial({ map: maps[0], normalMap: maps[1], color: '#8a8a8a', roughness: 0.95 })
  }, [t])
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={mat} receiveShadow />
      ))}
    </group>
  )
}

export function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function crownGeometry(cone: boolean) {
  const g = cone ? new THREE.ConeGeometry(1, 2.4, 9, 4) : new THREE.SphereGeometry(1, 12, 9)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const n = 1 + (noise(x * 2.1 + 3, z * 2.1 + y * 1.7) - 0.5) * 0.32
    p.setXYZ(i, x * n, y * (cone ? 1 : n), z * n)
  }
  g.computeVertexNormals()
  return g
}

function Trees() {
  const trunk = useRef<THREE.InstancedMesh>(null)
  const crown = useRef<THREE.InstancedMesh>(null)
  const cone = useRef<THREE.InstancedMesh>(null)
  const geos = useMemo(() => ({ round: crownGeometry(false), cone: crownGeometry(true) }), [])
  const items = useMemo(() => {
    const rnd = mulberry(24)
    const out: { x: number; z: number; y: number; s: number; c: THREE.Color; conifer: boolean }[] = []
    const greens = ['#3b5636', '#46633a', '#32492c', '#51693f', '#2d4630', '#5a6b3c']
    let tries = 0
    while (out.length < 240 && tries++ < 6000) {
      const a = rnd() * Math.PI * 2
      const r = 34 + Math.pow(rnd(), 0.7) * 230
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const u = Math.abs(x - z * TAN)
      if (highwayDist(x, z) < 19) continue
      if (u > 22 && u < 160 && Math.abs(z) < 19) continue
      if (Math.abs(x) < 78 && Math.abs(z) < 64) continue
      out.push({ x, z, y: groundHeight(x, z), s: 0.7 + rnd() * 0.9, c: new THREE.Color(greens[Math.floor(rnd() * greens.length)]).multiplyScalar(0.85 + rnd() * 0.3), conifer: rnd() < 0.42 })
    }
    return out
  }, [])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const zero = new THREE.Matrix4().makeScale(0, 0, 0)
    items.forEach((it, i) => {
      m.compose(new THREE.Vector3(it.x, it.y + 1.2 * it.s, it.z), q, new THREE.Vector3(it.s, it.s, it.s))
      trunk.current?.setMatrixAt(i, m)
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.x * 0.37)
      if (it.conifer) {
        m.compose(new THREE.Vector3(it.x, it.y + 4.6 * it.s, it.z), q, new THREE.Vector3(2.1 * it.s, 2.6 * it.s, 2.1 * it.s))
        cone.current?.setMatrixAt(i, m)
        crown.current?.setMatrixAt(i, zero)
      } else {
        m.compose(new THREE.Vector3(it.x, it.y + 4.0 * it.s, it.z), q, new THREE.Vector3(2.6 * it.s, 2.9 * it.s, 2.6 * it.s))
        crown.current?.setMatrixAt(i, m)
        cone.current?.setMatrixAt(i, zero)
      }
      crown.current?.setColorAt(i, it.c)
      cone.current?.setColorAt(i, it.c.clone().multiplyScalar(0.8))
      q.identity()
    })
    for (const r of [trunk, crown, cone]) {
      if (!r.current) continue
      r.current.instanceMatrix.needsUpdate = true
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true
    }
  }, [items])
  const group = useRef<THREE.Group>(null)
  const mats = useMemo(() => ({ trunk: dissolve(new THREE.MeshStandardMaterial({ color: '#4a3b2e', roughness: 1 }), 'trunk'), crown: dissolve(new THREE.MeshStandardMaterial({ roughness: 0.95 }), 'crown'), cone: dissolve(new THREE.MeshStandardMaterial({ roughness: 0.95 }), 'cone') }), [])
  useFrame(() => {
    DISSOLVE.value = live.ortho ? 1 : live.draft
    if (group.current) group.current.visible = DISSOLVE.value < 0.999
  })
  return (
    <group ref={group}>
      <instancedMesh ref={trunk} args={[undefined, mats.trunk, items.length]} castShadow>
        <cylinderGeometry args={[0.14, 0.22, 2.4, 6]} />
      </instancedMesh>
      <instancedMesh ref={crown} args={[geos.round, mats.crown, items.length]} castShadow receiveShadow />
      <instancedMesh ref={cone} args={[geos.cone, mats.cone, items.length]} castShadow receiveShadow />
    </group>
  )
}

const LAMP_ALONG = Array.from({ length: 9 }, (_, i) => -160 + i * 40)

function StreetLights() {
  const head = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e9dcc2', emissive: '#ffc983', emissiveIntensity: 0.2, toneMapped: false }), [])
  const pole = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6d747b', metalness: 0.6, roughness: 0.5 }), [])
  useFrame(() => {
    head.emissiveIntensity = 0.15 + atmosphere.night * 7
  })
  return (
    <group rotation={[0, SKEW, 0]}>
      {LAMP_ALONG.filter((a) => Math.abs(a) > 30).flatMap((a) =>
        [-1, 1].map((side) => (
          <group key={`${a}-${side}`} position={[side * 12.6, 0, a]}>
            <mesh position={[0, 4.5, 0]} material={pole} castShadow>
              <cylinderGeometry args={[0.09, 0.13, 9, 8]} />
            </mesh>
            <mesh position={[-side * 1.1, 8.9, 0]} material={pole}>
              <boxGeometry args={[2.2, 0.12, 0.12]} />
            </mesh>
            <mesh position={[-side * 2.1, 8.8, 0]} material={head}>
              <boxGeometry args={[0.7, 0.14, 0.32]} />
            </mesh>
          </group>
        )),
      )}
    </group>
  )
}

type Car = { lane: number; along: number; speed: number; v: number; color: THREE.Color; len: number }
const LANES = [-7.125, -3.375, 3.375, 7.125]
const PALETTE = ['#d9d9d6', '#2b2f36', '#7b8794', '#8c1f24', '#1f3b5c', '#c9c4b8', '#3a4a3a', '#a7a9ac', '#5a6470', '#b8b2a4']

export const trafficHalted = () => collapseRegistry.active || useStore.getState().collapsePhase !== 'idle' || seqClock.phase === 'collapse'

function Traffic() {
  const lower = useRef<THREE.InstancedMesh>(null)
  const upper = useRef<THREE.InstancedMesh>(null)
  const head = useRef<THREE.InstancedMesh>(null)
  const tail = useRef<THREE.InstancedMesh>(null)
  const headMat = useRef<THREE.MeshStandardMaterial>(null)
  const tailMat = useRef<THREE.MeshStandardMaterial>(null)
  const cars = useMemo<Car[]>(() => {
    const rnd = mulberry(7)
    return Array.from({ length: 30 }, (_, i) => {
      const speed = 26 + rnd() * 7
      return { lane: i % 4, along: -ROAD_LEN / 2 + rnd() * ROAD_LEN, speed, v: speed, color: new THREE.Color(PALETTE[Math.floor(rnd() * PALETTE.length)]), len: 4.2 + rnd() * 0.5 }
    })
  }, [])
  useLayoutEffect(() => {
    cars.forEach((c, i) => {
      lower.current?.setColorAt(i, c.color)
      upper.current?.setColorAt(i, c.color.clone().multiplyScalar(0.55))
    })
    for (const r of [lower, upper]) if (r.current?.instanceColor) r.current.instanceColor.needsUpdate = true
  }, [cars])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const sc = useMemo(() => new THREE.Vector3(), [])
  const fwd = useMemo(() => new THREE.Vector3(SIN, 0, COS), [])
  const lat = useMemo(() => new THREE.Vector3(COS, 0, -SIN), [])
  const yAxis = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  useFrame((st, dtRaw) => {
    const s = useStore.getState()
    const dt = Math.min(dtRaw, 0.05) * (s.slowmo ? 0.25 : 1)
    const halted = trafficHalted()
    const obstacles: typeof trafficRegistry.obstacles = []
    cars.forEach((c, i) => {
      const dir = LANES[c.lane] > 0 ? 1 : -1
      const want = halted || !s.ambient ? 0 : c.speed
      c.v = THREE.MathUtils.damp(c.v, want, want < c.v ? 9 : 0.9, dt)
      if (c.v < 0.05 && want === 0) c.v = 0
      c.along += dir * c.v * dt
      if (c.along > ROAD_LEN / 2) c.along -= ROAD_LEN
      if (c.along < -ROAD_LEN / 2) c.along += ROAD_LEN
      const yaw = SKEW + (dir > 0 ? 0 : Math.PI)
      q.setFromAxisAngle(yAxis, yaw)
      const base = v.copy(fwd).multiplyScalar(c.along).addScaledVector(lat, LANES[c.lane])
      if (Math.abs(base.x) < 19 && Math.abs(base.z) < 8) obstacles.push({ x: base.x, z: base.z, yaw, l: c.len, w: 1.8, h: 1.45 })
      m.compose(base.clone().add(new THREE.Vector3(0, 0.75, 0)), q, sc.set(1.8, 0.8, c.len))
      lower.current?.setMatrixAt(i, m)
      m.compose(base.clone().add(new THREE.Vector3(0, 1.45, 0)).addScaledVector(fwd, -dir * 0.3), q, sc.set(1.65, 0.6, 2.3))
      upper.current?.setMatrixAt(i, m)
      for (const side of [-1, 1]) {
        const front = base.clone().addScaledVector(fwd, dir * (c.len / 2 + 0.02)).addScaledVector(lat, side * 0.6 * dir)
        front.y = 0.7
        m.compose(front, q, sc.set(0.28, 0.14, 0.05))
        head.current?.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m)
        const back = base.clone().addScaledVector(fwd, -dir * (c.len / 2 + 0.02)).addScaledVector(lat, side * 0.65 * dir)
        back.y = 0.75
        m.compose(back, q, sc.set(0.26, 0.14, 0.05))
        tail.current?.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m)
      }
    })
    trafficRegistry.obstacles = obstacles
    for (const r of [lower, upper, head, tail]) if (r.current) r.current.instanceMatrix.needsUpdate = true
    if (headMat.current) headMat.current.emissiveIntensity = 0.6 + atmosphere.night * 9
    const hazard = halted ? (Math.sin(st.clock.elapsedTime * 7) > 0 ? 5 : 0.4) : 0
    if (tailMat.current) tailMat.current.emissiveIntensity = 0.8 + atmosphere.night * 5 + hazard
  })
  return (
    <group>
      <instancedMesh ref={lower} args={[undefined, undefined, cars.length]} castShadow receiveShadow frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial metalness={0.45} roughness={0.38} />
      </instancedMesh>
      <instancedMesh ref={upper} args={[undefined, undefined, cars.length]} castShadow frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial metalness={0.5} roughness={0.25} />
      </instancedMesh>
      <instancedMesh ref={head} args={[undefined, undefined, cars.length * 2]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial ref={headMat} color="#fff6e0" emissive="#fff1d0" emissiveIntensity={1} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={tail} args={[undefined, undefined, cars.length * 2]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial ref={tailMat} color="#ff3b30" emissive="#ff2a1f" emissiveIntensity={1} toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

function FogWisps() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const wisps = useMemo(() => {
    const rnd = mulberry(91)
    return Array.from({ length: 7 }, () => ({ x: (rnd() - 0.5) * 320, z: (rnd() - 0.5) * 320, y: 1.5 + rnd() * 4, s: 30 + rnd() * 40, v: 0.6 + rnd() * 1.2 }))
  }, [])
  const m = useMemo(() => new THREE.Matrix4(), [])
  useFrame((st, dt) => {
    const reduced = !useStore.getState().ambient
    wisps.forEach((w, i) => {
      if (!reduced) w.x += w.v * dt
      if (w.x > 170) w.x -= 340
      m.compose(new THREE.Vector3(w.x, w.y, w.z), st.camera.quaternion, new THREE.Vector3(w.s, w.s * 0.35, 1))
      ref.current?.setMatrixAt(i, m)
    })
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
    if (mat.current) {
      mat.current.color.copy(atmosphere.fog)
      mat.current.opacity = live.ortho ? 0 : atmosphere.wisps * (1 - live.draft)
    }
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, wisps.length]} frustumCulled={false} renderOrder={2} raycast={() => null}>
      <planeGeometry />
      <meshBasicMaterial ref={mat} map={softSprite()} transparent depthWrite={false} opacity={0.08} />
    </instancedMesh>
  )
}

export function Environment3D() {
  return (
    <group>
      <Ground />
      <Highway />
      <ApproachRoads />
      <Trees />
      <StreetLights />
      <Traffic />
      <FogWisps />
    </group>
  )
}
