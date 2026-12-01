import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../state/store'
import { TENDONS } from './dims'
import { patch } from './materials'
import { anim } from './anim'

export type TendonGeo = {
  half: number
  step: number
  radius: number
  profile: (x: number, row: number) => number
  zOf: (i: number) => number
  cutOf: (i: number) => number
  gapW: number
  flashY: number
  flashDist: number
  anchorR: number
  anchorDrop: number
}

export function tendonLayout(i: number) {
  const side = i < TENDONS / 2 ? -1 : 1
  const j = i % (TENDONS / 2)
  const row = Math.floor(j / 2)
  const col = j % 2
  return { side, row, col }
}

export const RUPTURE_ORDER = [0, TENDONS / 2, 3, TENDONS / 2 + 3, 5, TENDONS / 2 + 5, 1, TENDONS / 2 + 1]

const pick = {
  onPointerOver: (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    useStore.getState().setHoverPart('tendons')
    document.body.style.cursor = 'pointer'
  },
  onPointerOut: () => {
    useStore.getState().setHoverPart(null)
    document.body.style.cursor = ''
  },
  onClick: (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    useStore.getState().selectPart('tendons')
  },
}

export function Tendons({ geo, visible, layer }: { geo: TendonGeo; visible: boolean; layer: boolean }) {
  const data = useMemo(() => {
    return Array.from({ length: TENDONS }, (_, i) => {
      const { row } = tendonLayout(i)
      const z = geo.zOf(i)
      const pts: THREE.Vector3[] = []
      for (let x = -geo.half + 0.1; x <= geo.half - 0.1 + 1e-6; x += geo.step) pts.push(new THREE.Vector3(x, geo.profile(x, row), z))
      const curve = new THREE.CatmullRomCurve3(pts)
      const geom = new THREE.TubeGeometry(curve, 160, geo.radius, 6, false)
      const cut = geo.cutOf(i)
      const mat = patch(new THREE.MeshStandardMaterial({ color: '#9fb4c6', metalness: 0.7, roughness: 0.35, emissive: '#5cc8e6', emissiveIntensity: 0.25 }), { deform: true })
      const gap = { value: 0 }
      const gw = { value: geo.gapW }
      mat.onBeforeCompile = ((orig) => (shader: THREE.WebGLProgramParametersWithUniforms, r: THREE.WebGLRenderer) => {
        orig(shader, r)
        shader.uniforms.uGapX = { value: cut }
        shader.uniforms.uGap = gap
        shader.uniforms.uGapW = gw
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGapX; uniform float uGap; uniform float uGapW;').replace('transformed.y += vdDisp(vdX);', 'transformed.y += vdDisp(vdX) - 0.18 * uGapW * uGap * exp(-pow((vdX - uGapX) / (1.4 * uGapW), 2.0));')
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGapX; uniform float uGap; uniform float uGapW;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (abs(vVd.x - uGapX) < uGap * 0.7 * uGapW) discard;\n if (vVd.x > uCutX + 0.01) discard;')
      })(mat.onBeforeCompile)
      mat.customProgramCacheKey = () => 'vd-tendon'
      return { geom, mat, gap, cut, z, row }
    })
  }, [geo])
  const anchors = useMemo(
    () =>
      Array.from({ length: TENDONS }, (_, i) => {
        const { row } = tendonLayout(i)
        return { y: geo.profile(-geo.half + 0.1, row), yU: geo.profile(geo.half - 0.1, row), z: geo.zOf(i) }
      }),
    [geo],
  )
  const anchorRefs = useRef<(THREE.Mesh | null)[]>([])
  const anchorMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b8c2cc', metalness: 0.7, roughness: 0.35 }), [])
  const badMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f06a6a', emissive: '#f06a6a', emissiveIntensity: 0.8, metalness: 0.7, roughness: 0.35 }), [])
  const flash = useRef<THREE.PointLight>(null)
  const prev = useRef(0)
  const flashAt = useRef({ t: -10, x: 0, z: 0 })
  const layerK = useRef(layer ? 1 : 0)
  useFrame((st, dt) => {
    const ruptured = Math.round(anim.ruptured)
    const failed = Math.round(anim.anchorsShown)
    const order = RUPTURE_ORDER.slice(0, ruptured)
    layerK.current = THREE.MathUtils.damp(layerK.current, layer ? 1 : 0, 6, dt)
    const asLayer = layerK.current > 0.02
    data.forEach((d, i) => {
      const broken = order.includes(i)
      d.gap.value = THREE.MathUtils.damp(d.gap.value, broken ? 1 : 0, 6, dt)
      d.mat.color.set(broken ? '#f06a6a' : '#9fb4c6')
      d.mat.emissive.set(broken ? '#f06a6a' : '#5cc8e6')
      d.mat.emissiveIntensity = asLayer ? 0.7 : 0.25
      if (d.mat.depthTest === asLayer) {
        d.mat.depthTest = !asLayer
        d.mat.transparent = asLayer
        d.mat.needsUpdate = true
      }
      d.mat.opacity = asLayer ? 0.35 + 0.4 * layerK.current : 1
    })
    const failedSet = RUPTURE_ORDER.slice(0, failed)
    anchorRefs.current.forEach((mesh, i) => {
      if (!mesh) return
      const bad = failedSet.includes(i)
      mesh.material = bad ? badMat : anchorMat
      mesh.position.x = -geo.half - 0.04 - (bad ? geo.anchorDrop : 0)
      mesh.rotation.z = Math.PI / 2 + (bad ? 0.4 : 0)
    })
    if (ruptured > prev.current) {
      const d = data[RUPTURE_ORDER[ruptured - 1]]
      if (d) flashAt.current = { t: st.clock.elapsedTime, x: d.cut, z: d.z }
    }
    prev.current = ruptured
    if (flash.current) {
      const age = st.clock.elapsedTime - flashAt.current.t
      flash.current.intensity = age < 0.6 ? 60 * geo.flashDist * (1 - age / 0.6) : 0
      flash.current.position.set(flashAt.current.x, geo.flashY, flashAt.current.z)
    }
  })
  return (
    <group visible={visible}>
      {data.map((d, i) => (
        <mesh key={i} geometry={d.geom} material={d.mat} renderOrder={layer ? 6 : 0} {...pick} />
      ))}
      <pointLight ref={flash} color="#ffb070" distance={8 * geo.flashDist} intensity={0} />
      {anchors.map((a, i) => (
        <group key={i}>
          <mesh ref={(r) => void (anchorRefs.current[i] = r)} position={[-geo.half - 0.04, a.y, a.z]} rotation={[0, 0, Math.PI / 2]} material={anchorMat} {...pick} onClick={(e) => (e.stopPropagation(), useStore.getState().selectPart('anchorsK'))}>
            <cylinderGeometry args={[geo.anchorR, geo.anchorR * 1.2, geo.anchorR * 1.5, 10]} />
          </mesh>
          <mesh position={[geo.half + 0.04, a.yU, a.z]} rotation={[0, 0, Math.PI / 2]} material={anchorMat}>
            <cylinderGeometry args={[geo.anchorR, geo.anchorR * 1.2, geo.anchorR * 1.5, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}
