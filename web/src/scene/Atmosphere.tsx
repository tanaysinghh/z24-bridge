import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Sky, Stars } from '@react-three/drei'
import * as THREE from 'three'
import { live } from '../state/store'
import type { Quality, SceneId, TimeOfDay } from '../state/store'

type Preset = {
  skyElev: number
  azim: number
  lightElev: number
  light: string
  lightI: number
  hemiSky: string
  hemiGround: string
  hemiI: number
  env: number
  turbidity: number
  rayleigh: number
  mie: number
  fog: string
  fogDensity: number
  wisps: number
  stars: number
}

export const PRESETS: Record<TimeOfDay, Preset> = {
  dawn: { skyElev: 6, azim: -70, lightElev: 9, light: '#ffc29a', lightI: 2.3, hemiSky: '#c7b6c6', hemiGround: '#4a4038', hemiI: 0.55, env: 0.38, turbidity: 7, rayleigh: 2.6, mie: 0.012, fog: '#a9a3a6', fogDensity: 0.0026, wisps: 0.1, stars: 0 },
  noon: { skyElev: 52, azim: 160, lightElev: 52, light: '#fff3df', lightI: 3.3, hemiSky: '#cfe0f5', hemiGround: '#5d5a4c', hemiI: 0.7, env: 0.85, turbidity: 3.5, rayleigh: 1.2, mie: 0.005, fog: '#bfcad6', fogDensity: 0.0017, wisps: 0.04, stars: 0 },
  dusk: { skyElev: 3.2, azim: 250, lightElev: 6, light: '#ff9d62', lightI: 2.1, hemiSky: '#9b8aa7', hemiGround: '#3a3030', hemiI: 0.48, env: 0.32, turbidity: 9, rayleigh: 3.2, mie: 0.016, fog: '#5d5864', fogDensity: 0.0028, wisps: 0.1, stars: 0.15 },
  night: { skyElev: -14, azim: 210, lightElev: 38, light: '#a9bde0', lightI: 0.42, hemiSky: '#1b2740', hemiGround: '#0b0d10', hemiI: 0.28, env: 0.06, turbidity: 2, rayleigh: 0.5, mie: 0.003, fog: '#0b1019', fogDensity: 0.0034, wisps: 0.06, stars: 1 },
}

const dir = (elev: number, azim: number) => {
  const e = THREE.MathUtils.degToRad(elev)
  const a = THREE.MathUtils.degToRad(azim)
  return new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a))
}

type Live = Omit<Preset, 'light' | 'hemiSky' | 'hemiGround' | 'fog'> & { light: THREE.Color; hemiSky: THREE.Color; hemiGround: THREE.Color; fog: THREE.Color }

function toLive(p: Preset): Live {
  return { ...p, light: new THREE.Color(p.light), hemiSky: new THREE.Color(p.hemiSky), hemiGround: new THREE.Color(p.hemiGround), fog: new THREE.Color(p.fog) }
}

export const atmosphere = { fog: new THREE.Color(), wisps: 0, night: 0, sunDir: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Color(), zenith: new THREE.Color(), lightI: 1, env: 1 }

export function Atmosphere({ time, quality, blueprint, instant, sceneId }: { time: TimeOfDay; quality: Quality; blueprint: boolean; instant: boolean; sceneId: SceneId }) {
  const { scene } = useThree()
  const big = sceneId === 'crossing'
  const backdrop = useRef<THREE.Mesh>(null)
  const backMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#0d131b', transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.BackSide }), [])
  const cur = useRef<Live>(toLive(PRESETS[time]))
  const sun = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const sky = useRef<THREE.Mesh>(null)
  const stars = useRef<THREE.Points>(null)
  const fog = useMemo(() => new THREE.FogExp2('#8a7380', 0.004), [])
  const blueBg = useMemo(() => new THREE.Color('#0b1a2c'), [])
  const draftBg = useMemo(() => new THREE.Color('#0d131b'), [])
  scene.fog = fog
  const shadowSize = quality === 'high' ? 2048 : 1024
  useFrame((st, dt) => {
    const target = toLive(PRESETS[time])
    const c = cur.current
    const k = instant ? 1 : 1 - Math.exp(-dt * 2.2)
    const num = ['skyElev', 'azim', 'lightElev', 'lightI', 'hemiI', 'env', 'turbidity', 'rayleigh', 'mie', 'fogDensity', 'wisps', 'stars'] as const
    for (const key of num) c[key] += (target[key] - c[key]) * k
    c.light.lerp(target.light, k)
    c.hemiSky.lerp(target.hemiSky, k)
    c.hemiGround.lerp(target.hemiGround, k)
    c.fog.lerp(target.fog, k)
    const ld = dir(c.lightElev, c.azim)
    if (sun.current) {
      sun.current.position.copy(ld).multiplyScalar(big ? 700 : 140)
      sun.current.color.copy(c.light)
      sun.current.intensity = c.lightI
    }
    if (hemi.current) {
      hemi.current.color.copy(c.hemiSky)
      hemi.current.groundColor.copy(c.hemiGround)
      hemi.current.intensity = c.hemiI
    }
    scene.environmentIntensity = c.env
    fog.color.copy(blueprint ? blueBg : c.fog)
    fog.density = (blueprint ? 0.0035 : c.fogDensity) * live.fogScale * (big ? 0.42 : 1)
    const mat = sky.current?.material as THREE.ShaderMaterial | undefined
    if (mat?.uniforms) {
      mat.uniforms.sunPosition.value.copy(dir(c.skyElev, c.azim))
      mat.uniforms.turbidity.value = c.turbidity
      mat.uniforms.rayleigh.value = c.rayleigh
      mat.uniforms.mieCoefficient.value = c.mie
    }
    if (sky.current) {
      sky.current.visible = !blueprint && !live.ortho
      sky.current.position.copy(st.camera.position)
    }
    if (backdrop.current) {
      backdrop.current.position.copy(st.camera.position)
      const far = (st.camera as THREE.PerspectiveCamera).far ?? 6000
      backdrop.current.scale.setScalar(far * 0.85)
      backMat.color.copy(blueprint ? blueBg : draftBg)
      backMat.opacity = live.ortho ? 0 : live.draft
      backdrop.current.visible = backMat.opacity > 0.002
    }
    if (stars.current) {
      const sm = stars.current.material as THREE.ShaderMaterial
      sm.opacity = c.stars
      sm.transparent = true
      stars.current.visible = c.stars > 0.02 && !blueprint && live.draft < 0.5
      stars.current.position.copy(st.camera.position)
    }
    scene.background = blueprint ? blueBg : live.ortho ? draftBg : null
    atmosphere.fog.copy(c.fog)
    atmosphere.wisps = blueprint ? 0 : c.wisps
    atmosphere.night = c.stars
    atmosphere.sunDir.copy(dir(c.skyElev, c.azim))
    atmosphere.sunColor.copy(c.light)
    atmosphere.zenith.copy(c.hemiSky)
    atmosphere.lightI = c.lightI
    atmosphere.env = c.env
  })
  return (
    <>
      <mesh ref={backdrop} material={backMat} renderOrder={-5} raycast={() => null} visible={false}>
        <sphereGeometry args={[1, 24, 12]} />
      </mesh>
      <Sky ref={sky as never} distance={4500} sunPosition={dir(PRESETS[time].skyElev, PRESETS[time].azim).toArray()} mieDirectionalG={0.86} />
      <Stars ref={stars as never} radius={900} depth={60} count={2500} factor={5} fade speed={0.3} />
      <Environment files="/assets/hdri/sky_1k.hdr" environmentIntensity={PRESETS[time].env} />
      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={sun}
        castShadow={quality !== 'low'}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={big ? -240 : -70}
        shadow-camera-right={big ? 240 : 70}
        shadow-camera-top={big ? 240 : 70}
        shadow-camera-bottom={big ? -240 : -70}
        shadow-camera-near={10}
        shadow-camera-far={big ? 1500 : 320}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
    </>
  )
}
