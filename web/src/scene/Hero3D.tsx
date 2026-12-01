import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { live, useStore } from '../state/store'
import type { Quality } from '../state/store'
import { useReducedMotion } from '../hooks'
import { Atmosphere } from './Atmosphere'
import { Bridge, useMaterials } from './Bridge'
import { Environment3D } from './Terrain'
import { Collapse } from './Collapse'
import { CameraRig } from './CameraRig'
import { Annotations } from './Annotations'
import { Effects } from './Effects'
import { damageParams, focusKind } from './damage'
import { anim } from './anim'
import { GU } from './materials'
import { spallLength } from './dims'

const DPR: Record<Quality, [number, number]> = { high: [1, 1.5], medium: [0.85, 1], low: [0.65, 0.8] }
const ORDER: Quality[] = ['low', 'medium', 'high']

function DamageDriver({ reduced }: { reduced: boolean }) {
  useFrame((st, dt) => {
    const s = useStore.getState()
    const d = damageParams(s.scenario, s.dsi)
    const k = reduced ? 1 : 1 - Math.exp(-dt * 2.6)
    anim.dsi += (d.dsi - anim.dsi) * k
    anim.settleM += (d.settleM - anim.settleM) * k
    anim.tiltRad += (d.tiltRad - anim.tiltRad) * k
    anim.hingeGap += (d.hingeGap - anim.hingeGap) * k
    anim.slideM += (d.slideM - anim.slideM) * k
    anim.tendonLoss += (d.tendonLoss - anim.tendonLoss) * k
    anim.spall += (d.spall - anim.spall) * k
    GU.uTime.value = st.clock.elapsedTime
    GU.uDsi.value = anim.dsi
    GU.uSettle.value = anim.settleM
    GU.uSlide.value = anim.slideM
    GU.uHinge.value = anim.hingeGap
    GU.uTendon.value = anim.tendonLoss
    GU.uSpallL.value = spallLength(anim.spall)
    GU.uCrackK.value = d.settle > 0 || d.tilt > 0 ? 1 : 0.25
    GU.uCrackT.value = d.tendons > 0 || d.anchors > 0 ? 1 : 0.35
    GU.uCrackH.value = d.hinge > 0 || d.slide > 0 ? 1 : 0.2
    GU.uBlue.value += ((s.blueprint ? 1 : 0) - GU.uBlue.value) * (reduced ? 1 : 1 - Math.exp(-dt * 5))
    const ambient = s.ambient && !reduced ? Math.sin(st.clock.elapsedTime * 2 * Math.PI * 0.55) * 0.004 : 0
    GU.uVib.value = live.vibration * 0.22 + ambient
  })
  return null
}

function FpsMeter() {
  const acc = useRef({ t: 0, n: 0 })
  useFrame((_, dt) => {
    acc.current.t += dt
    acc.current.n += 1
    if (acc.current.t > 0.5) {
      useStore.getState().setFps(Math.round(acc.current.n / acc.current.t))
      acc.current = { t: 0, n: 0 }
    }
  })
  return null
}

function Capture() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const w = window as unknown as { __vdCapture?: (q?: number) => string; __vdScene?: THREE.Scene; __vdStore?: typeof useStore }
    w.__vdCapture = (q = 0.86) => gl.domElement.toDataURL('image/jpeg', q)
    w.__vdScene = scene
    w.__vdStore = useStore
    return () => {
      delete w.__vdStore
      delete w.__vdCapture
      delete w.__vdScene
    }
  }, [gl, scene])
  return null
}

function Content({ reduced }: { reduced: boolean }) {
  const mats = useMaterials()
  const scenario = useStore((s) => s.scenario)
  const dsi = useStore((s) => s.dsi)
  const view = useStore((s) => s.view)
  const selected = useStore((s) => s.selectedPart)
  const xrayToggle = useStore((s) => s.xray)
  const d = useMemo(() => damageParams(scenario, dsi), [scenario, dsi])
  const kind = focusKind(scenario)
  const wantsXray = xrayToggle || view === 'section' || selected === 'tendons' || selected === 'anchorsK' || (view === 'focus' && (kind === 'tendons' || kind === 'anchors'))
  return (
    <>
      <Bridge mats={mats} d={{ tendons: d.tendons, anchors: d.anchors, equip: d.equip }} xray={wantsXray && view !== 'section' ? 1 : 0} tendons={wantsXray} reduced={reduced} />
      <Environment3D />
      <Collapse />
      <Annotations />
    </>
  )
}

export default function Hero3D({ capture = false }: { capture?: boolean }) {
  const reduced = useReducedMotion()
  const quality = useStore((s) => s.quality)
  const time = useStore((s) => s.time)
  const blueprint = useStore((s) => s.blueprint)
  const paused = useStore((s) => s.heroPaused)
  const setQuality = useStore((s) => s.setQuality)
  const step = (dir: 1 | -1) => {
    const q = useStore.getState().quality
    const i = ORDER.indexOf(q) + dir
    if (i >= 0 && i < ORDER.length) setQuality(ORDER[i])
  }
  return (
    <Canvas
      className="vd-canvas"
      shadows={quality === 'low' ? false : 'soft'}
      dpr={DPR[quality]}
      frameloop={paused ? 'never' : 'always'}
      gl={{ antialias: quality === 'low', powerPreference: 'high-performance', preserveDrawingBuffer: capture, stencil: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.outputColorSpace = THREE.SRGBColorSpace
      }}
      onPointerMissed={() => useStore.getState().selectPart(null)}
      aria-hidden="true"
    >
      <PerformanceMonitor bounds={() => [40, 58]} flipflops={4} onDecline={() => step(-1)} onIncline={() => step(1)} onFallback={() => setQuality('low')} />
      <Suspense fallback={null}>
        <Atmosphere time={time} quality={quality} blueprint={blueprint} instant={reduced} />
        <Content reduced={reduced} />
        <Effects quality={quality} />
      </Suspense>
      <CameraRig reduced={reduced} />
      <DamageDriver reduced={reduced} />
      <FpsMeter />
      {capture && <Capture />}
    </Canvas>
  )
}
