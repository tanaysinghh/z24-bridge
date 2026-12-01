import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../state/store'
import type { Quality } from '../state/store'
import { useBridgeTextures } from './Bridge'
import { atmosphere } from './Atmosphere'
import { dispAt } from './materials'
import { mulberry, noise, trafficHalted } from './Terrain'
import { collapseRegistry, waterFx } from './registry'
import { C_DECK_TOP, C_HALF, C_LANES, C_PIER_K, C_PIER_U, C_SHORE } from './crossDims'

const BANK_TOP = C_DECK_TOP - 0.4
const ROAD_Y = C_DECK_TOP - 0.15
const FAR = 1500

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function bankHeight(x: number, z: number) {
  const ax = Math.abs(x)
  const az = Math.abs(z)
  const wob = (noise(z * 0.012 + (x > 0 ? 40 : 0), 3.1) - 0.5) * 9
  const shore = C_SHORE + wob
  const cliff = -2.5 + (BANK_TOP + 2.5) * Math.pow(sm(shore, shore + 24, ax), 0.85)
  const notch = ax < C_HALF + 2.5 ? -2.5 + 28 * sm(shore, C_HALF + 2.5, ax) : BANK_TOP
  const k = sm(10.5, 17, az)
  let h = notch * (1 - k) + cliff * k
  if (ax > C_HALF + 2.5 && az < 11) h = BANK_TOP
  h += (noise(x * 0.02, z * 0.02) - 0.5) * 2.2 * sm(shore + 4, shore + 40, ax) * sm(9, 20, az)
  h += noise(x * 0.004 + 9, z * 0.004) * 70 * sm(420, 1100, ax) * sm(30, 120, az)
  return h
}

function Banks() {
  const t = useBridgeTextures()
  const geos = useMemo(
    () =>
      [-1, 1].map((side) => {
        const w = FAR - 120
        const g = new THREE.PlaneGeometry(w, 5200, 170, 240)
        g.rotateX(-Math.PI / 2)
        g.translate(side * (120 + w / 2), 0, 0)
        const p = g.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < p.count; i++) p.setY(i, bankHeight(p.getX(i), p.getZ(i)))
        g.computeVertexNormals()
        const n = g.attributes.normal as THREE.BufferAttribute
        const col = new Float32Array(p.count * 3)
        const grass = new THREE.Color('#9aa38a')
        const rock = new THREE.Color('#8b8478')
        const c = new THREE.Color()
        for (let i = 0; i < p.count; i++) {
          const steep = sm(0.82, 0.55, n.getY(i))
          const wet = sm(1.5, -1.5, p.getY(i))
          c.copy(grass).lerp(rock, steep).multiplyScalar(1 - wet * 0.35)
          col.set([c.r, c.g, c.b], i * 3)
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3))
        return g
      }),
    [],
  )
  const mat = useMemo(() => {
    const maps = [t.gMap, t.gNor, t.gArm].map((x) => {
      const c = x.clone()
      c.repeat.set(90, 380)
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.needsUpdate = true
      return c
    })
    return new THREE.MeshStandardMaterial({ map: maps[0], normalMap: maps[1], aoMap: maps[2], roughnessMap: maps[2], vertexColors: true, roughness: 1 })
  }, [t])
  return (
    <group>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} material={mat} receiveShadow castShadow={false} />
      ))}
    </group>
  )
}

function Roads() {
  const t = useBridgeTextures()
  const mat = useMemo(() => {
    const maps = [t.aMap, t.aNor].map((x) => {
      const c = x.clone()
      c.repeat.set(400, 4)
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.needsUpdate = true
      return c
    })
    return new THREE.MeshStandardMaterial({ map: maps[0], normalMap: maps[1], color: '#8a8a8a', roughness: 0.95 })
  }, [t])
  const len = FAR - (C_HALF + 13)
  return (
    <group>
      {[-1, 1].map((d) => (
        <mesh key={d} rotation={[-Math.PI / 2, 0, 0]} position={[d * (C_HALF + 13 + len / 2), ROAD_Y, 0]} material={mat} receiveShadow>
          <planeGeometry args={[len, 15]} />
        </mesh>
      ))}
    </group>
  )
}

const WATER_VERT_HEAD = `
varying vec3 vWp;
`

function waterMaterial(octaves: number) {
  const m = new THREE.MeshStandardMaterial({ color: '#0d2a33', roughness: 0.08, metalness: 0.0, envMapIntensity: 0.35 })
  const u = {
    uWT: { value: 0 },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uZen: { value: new THREE.Color() },
    uHor: { value: new THREE.Color() },
    uSkyK: { value: 1 },
    uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0)) },
    uRipT: { value: 0 },
  }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${WATER_VERT_HEAD}`)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWp;
uniform float uWT; uniform vec3 uSun; uniform vec3 uZen; uniform vec3 uHor; uniform float uSkyK; uniform vec4 uRip[8]; uniform float uRipT;
float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 q = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), q.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), q.x), q.y); }
vec2 wg(vec2 p, vec2 d, float l, float a, float sp){ float k = 6.2831 / l; return a * k * cos(dot(d, p) * k + uWT * sp * k) * d; }
float boxD(vec2 p, vec2 c, vec2 h){ vec2 q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float vdFoam = 0.0;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
 {
 vec2 p = vWp.xz;
 float dist = length(cameraPosition - vWp);
 float fade = 1.0 - 0.75 * smoothstep(150.0, 2400.0, dist);
 vec2 g = vec2(0.0);
 g += wg(p, normalize(vec2(0.32, 0.95)), 41.0, 0.30, 1.1);
 g += wg(p, normalize(vec2(-0.55, 0.83)), 17.0, 0.12, 1.3);
 g += wg(p, normalize(vec2(0.9, 0.42)), 7.6, 0.05, 1.6) * fade;
 ${octaves > 3 ? 'g += wg(p, normalize(vec2(-0.2, -0.98)), 3.2, 0.018, 2.0) * fade * fade; g += wg(p + wn(p * 0.05) * 6.0, normalize(vec2(0.7, -0.7)), 1.4, 0.006, 2.4) * fade * fade * fade;' : ''}
 for (int i = 0; i < 8; i++) {
   vec4 r = uRip[i];
   float age = uRipT - r.z;
   if (age < 0.0 || age > 14.0) continue;
   vec2 dv = p - r.xy;
   float rr = length(dv) + 1e-3;
   float R = 8.0 + age * 11.0;
   float env = exp(-age * 0.32) * r.w;
   float ring = exp(-pow((rr - R) / 7.0, 2.0));
   g += dv / rr * sin((rr - R) * 0.8) * ring * env * 0.9;
   vdFoam += exp(-pow((rr - R) / 3.0, 2.0)) * env * 0.9 + smoothstep(R * 0.7, 0.0, rr) * env * 0.5 * smoothstep(9.0, 2.0, age);
 }
 vec3 nW = normalize(vec3(-g.x, 1.0, -g.y));
 normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
 float pf = min(boxD(p, vec2(${C_PIER_K.toFixed(1)}, 0.0), vec2(5.5, 7.5)), boxD(p, vec2(${C_PIER_U.toFixed(1)}, 0.0), vec2(5.5, 7.5)));
 float wake = min(boxD(vec2(p.x, p.y * 0.25), vec2(${C_PIER_K.toFixed(1)}, -4.0), vec2(4.0, 2.5)), boxD(vec2(p.x, p.y * 0.25), vec2(${C_PIER_U.toFixed(1)}, -4.0), vec2(4.0, 2.5)));
 float nz = wn(p * 0.7 + vec2(0.0, uWT * 1.4)) * 0.6 + wn(p * 2.1 - vec2(uWT, 0.0)) * 0.4;
 vdFoam += smoothstep(3.2, 0.0, pf) * (0.55 + 0.45 * nz) + smoothstep(2.5, 0.0, wake) * 0.45 * nz;
 float sx = ${C_SHORE.toFixed(1)} + (wn(vec2(p.y * 0.012 + (p.x > 0.0 ? 40.0 : 0.0), 3.1)) - 0.5) * 9.0;
 vdFoam += smoothstep(5.0, 0.0, abs(abs(p.x) - sx - 0.5)) * (0.35 + 0.4 * nz);
 vdFoam = clamp(vdFoam, 0.0, 1.0);
 }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
 float shoreK = smoothstep(${(C_SHORE - 40).toFixed(1)}, ${C_SHORE.toFixed(1)}, abs(vWp.x));
 diffuseColor.rgb = mix(vec3(0.035, 0.1, 0.12), vec3(0.07, 0.15, 0.13), shoreK);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
 roughnessFactor = mix(roughnessFactor, 0.9, vdFoam);
 {
 vec3 V = normalize(cameraPosition - vWp);
 vec3 nW = inverseTransformDirection(normal, viewMatrix);
 vec3 Rf = reflect(-V, nW);
 float fres = 0.02 + 0.98 * pow(1.0 - max(dot(nW, V), 0.0), 5.0);
 vec3 sky = mix(uHor, uZen, smoothstep(-0.02, 0.45, Rf.y));
 sky += uHor * pow(max(dot(normalize(Rf), uSun), 0.0), 24.0) * 0.6;
 totalEmissiveRadiance += sky * fres * uSkyK * (1.0 - vdFoam);
 }`,
      )
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.86, 0.9, 0.92) * (0.35 + 0.65 * uSkyK), vdFoam * 0.82);')
  }
  m.customProgramCacheKey = () => `vd-water-${octaves}`
  m.userData.u = u
  return m
}

function Water({ quality }: { quality: Quality }) {
  const mat = useMemo(() => waterMaterial(quality === 'low' ? 3 : 5), [quality])
  useFrame((st, dt) => {
    const u = mat.userData.u
    const s = useStore.getState()
    waterFx.time += Math.min(dt, 0.05) * (s.slowmo ? 0.25 : 1)
    u.uWT.value = s.ambient ? st.clock.elapsedTime : u.uWT.value
    u.uRipT.value = waterFx.time
    u.uSun.value.copy(atmosphere.sunDir)
    u.uZen.value.copy(atmosphere.zenith)
    u.uHor.value.copy(atmosphere.fog)
    u.uSkyK.value = 0.25 + 1.1 * Math.min(1, atmosphere.env * 1.3)
    for (let i = 0; i < 8; i++) {
      const r = waterFx.ripples[i]
      u.uRip.value[i].set(r ? r.x : 0, r ? r.z : 0, r ? r.t0 : -100, r ? r.amp : 0)
    }
  })
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} material={mat} receiveShadow>
      <planeGeometry args={[7000, 7000, 1, 1]} />
    </mesh>
  )
}

type DCar = { lane: number; x: number; speed: number; v: number; color: THREE.Color; len: number; piece: number; local: THREE.Matrix4 }
const PALETTE = ['#d9d9d6', '#2b2f36', '#7b8794', '#8c1f24', '#1f3b5c', '#c9c4b8', '#3a4a3a', '#a7a9ac', '#5a6470', '#b8b2a4']
const SPAN = FAR - 60

function DeckTraffic() {
  const lower = useRef<THREE.InstancedMesh>(null)
  const upper = useRef<THREE.InstancedMesh>(null)
  const head = useRef<THREE.InstancedMesh>(null)
  const tail = useRef<THREE.InstancedMesh>(null)
  const headMat = useRef<THREE.MeshStandardMaterial>(null)
  const tailMat = useRef<THREE.MeshStandardMaterial>(null)
  const cars = useMemo<DCar[]>(() => {
    const rnd = mulberry(19)
    const out: DCar[] = []
    for (let i = 0; i < 36; i++) {
      const speed = 22 + rnd() * 7
      out.push({ lane: i % 4, x: -SPAN + rnd() * SPAN * 2, speed, v: speed, color: new THREE.Color(PALETTE[Math.floor(rnd() * PALETTE.length)]), len: 4.2 + rnd() * 0.5, piece: -1, local: new THREE.Matrix4() })
    }
    for (const [i, x] of [
      [0, -60],
      [1, 20],
      [2, -10],
      [3, 55],
      [4, 110],
      [5, -120],
    ])
      out[i].x = x
    return out
  }, [])
  useLayoutEffect(() => {
    cars.forEach((c, i) => {
      lower.current?.setColorAt(i, c.color)
      upper.current?.setColorAt(i, c.color.clone().multiplyScalar(0.55))
    })
    for (const r of [lower, upper]) if (r.current?.instanceColor) r.current.instanceColor.needsUpdate = true
  }, [cars])
  const tmp = useMemo(
    () => ({ base: new THREE.Matrix4(), part: new THREE.Matrix4(), out: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), y: new THREE.Vector3(0, 1, 0), one: new THREE.Vector3(1, 1, 1) }),
    [],
  )
  const wasActive = useRef(false)
  useFrame((st, dtRaw) => {
    const s = useStore.getState()
    const dt = Math.min(dtRaw, 0.05) * (s.slowmo ? 0.25 : 1)
    const halted = trafficHalted()
    const active = collapseRegistry.active && collapseRegistry.pieces.length > 0
    const pieces = collapseRegistry.pieces
    if (!active && wasActive.current) cars.forEach((c) => (c.piece = -1))
    const attachNow = active && !wasActive.current
    wasActive.current = active
    const { base, part, out, q, p, s: sc, y, one } = tmp
    const put = (mesh: THREE.InstancedMesh | null, i: number, ox: number, oy: number, oz: number, sx: number, sy: number, sz: number) => {
      if (!mesh) return
      part.compose(p.set(ox, oy, oz), q.identity(), sc.set(sx, sy, sz))
      out.multiplyMatrices(base, part)
      mesh.setMatrixAt(i, out)
    }
    cars.forEach((c, i) => {
      const dir = C_LANES[c.lane] < 0 ? 1 : -1
      const want = halted || !s.ambient ? 0 : c.speed
      c.v = THREE.MathUtils.damp(c.v, want, want < c.v ? 9 : 0.9, dt)
      if (c.v < 0.05 && want === 0) c.v = 0
      if (c.piece < 0) {
        c.x += dir * c.v * dt
        if (c.x > SPAN) c.x -= SPAN * 2
        if (c.x < -SPAN) c.x += SPAN * 2
      }
      const onDeck = Math.abs(c.x) < C_HALF + 1
      const yy = onDeck ? C_DECK_TOP + dispAt(c.x) : ROAD_Y
      q.setFromAxisAngle(y, dir > 0 ? Math.PI / 2 : -Math.PI / 2)
      base.compose(p.set(c.x, yy, C_LANES[c.lane]), q, one)
      if (attachNow) {
        const k = pieces.findIndex((pc) => c.x > pc.x0 && c.x < pc.x1)
        if (k >= 0) {
          c.piece = k
          c.local.multiplyMatrices(pieces[k].m0inv, base)
          c.v = 0
        }
      }
      if (c.piece >= 0 && pieces[c.piece]) base.multiplyMatrices(pieces[c.piece].m, c.local)
      put(lower.current, i, 0, 0.75, 0, 1.8, 0.8, c.len)
      put(upper.current, i, 0, 1.45, -0.3, 1.65, 0.6, 2.3)
      put(head.current, i * 2, -0.6, 0.7, c.len / 2 + 0.02, 0.28, 0.14, 0.05)
      put(head.current, i * 2 + 1, 0.6, 0.7, c.len / 2 + 0.02, 0.28, 0.14, 0.05)
      put(tail.current, i * 2, -0.65, 0.75, -(c.len / 2 + 0.02), 0.26, 0.14, 0.05)
      put(tail.current, i * 2 + 1, 0.65, 0.75, -(c.len / 2 + 0.02), 0.26, 0.14, 0.05)
    })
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

export function CrossingEnv({ quality }: { quality: Quality }) {
  return (
    <group>
      <Water quality={quality} />
      <Banks />
      <Roads />
      <DeckTraffic />
    </group>
  )
}
