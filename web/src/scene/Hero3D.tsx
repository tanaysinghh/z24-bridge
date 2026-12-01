import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { live, useStore } from '../state/store'
import type { Quality, SceneId } from '../state/store'
import { useReducedMotion } from '../hooks'
import { Atmosphere } from './Atmosphere'
import { Bridge, useMaterials } from './Bridge'
import { Environment3D } from './Terrain'
import { Collapse } from './Collapse'
import type { CollapseCfg } from './Collapse'
import { CameraRig } from './CameraRig'
import { Annotations } from './Annotations'
import { DiagnosticOverlay } from './Overlay'
import { Effects } from './Effects'
import { CrossingBridge, useCrossMaterials } from './Crossing'
import { CrossingEnv } from './CrossingEnv'
import { damageParams, focusKind } from './damage'
import { anim } from './anim'
import { GU } from './materials'
import { DECK_D, DECK_SOFFIT, DECK_W, MID, PIER_K, PIER_U, SKEW, SOFFIT_W, SUPPORTS, TENDONS, spallLength } from './dims'
import { C_BED_Y, C_DECK_D, C_DECK_W, C_HAUNCH, C_HAUNCH_LEN, C_PIER_K, C_PIER_U, C_SCALE, C_SOFFIT, C_SOFFIT_W, C_SUPPORTS } from './crossDims'
import { sceneDef } from './defs'
import { seqClock, seqElapsed, TIMING } from '../state/seq'

const DPR: Record<Quality, [number, number]> = { high: [1, 1.5], medium: [0.85, 1], low: [0.65, 0.8] }
const ORDER: Quality[] = ['low', 'medium', 'high']

const Z24_COLLAPSE: CollapseCfg = {
  cuts: [PIER_K, MID - 5, MID + 2, MID + 8, PIER_U],
  piers: [PIER_K, PIER_U],
  pierTop: DECK_SOFFIT,
  pierHalf: [0.5, 2.6],
  pierBase: 0,
  skew: SKEW,
  statics: [
    [SUPPORTS[0], PIER_K - 0.05],
    [PIER_U + 0.05, SUPPORTS[3]],
  ],
  deckD: DECK_D,
  deckW: DECK_W,
  groundY: 0,
  water: false,
  impactY: 0.5,
  debris: 150,
  scale: 1,
  simSeconds: 6,
}

const ck = C_SCALE
const CROSS_COLLAPSE: CollapseCfg = {
  cuts: [C_PIER_K, -5 * ck, 2 * ck, 8 * ck, C_PIER_U],
  piers: [C_PIER_K, C_PIER_U],
  pierTop: C_SOFFIT,
  pierHalf: [2.8, 5.0],
  pierBase: C_BED_Y,
  skew: 0,
  statics: [
    [C_SUPPORTS[0], C_PIER_K - 0.1],
    [C_PIER_U + 0.1, C_SUPPORTS[3]],
  ],
  deckD: C_DECK_D,
  deckW: C_DECK_W,
  groundY: C_BED_Y,
  water: true,
  impactY: -C_DECK_D / 2,
  debris: 220,
  scale: ck,
  simSeconds: 6.5,
}

function SceneUniforms({ scene }: { scene: SceneId }) {
  useMemo(() => {
    const d = sceneDef(scene)
    const s = d.supports
    GU.uSup.value.set(s[0], s[1], s[2], s[3])
    GU.uMid.value = d.mid
    GU.uSpallC.value = d.spallCenter
    GU.uK.value = d.widthK
    GU.uHaunch.value = scene === 'crossing' ? C_HAUNCH : 0
    GU.uHaunchLen.value = scene === 'crossing' ? C_HAUNCH_LEN : 1
    GU.uSoffitHW.value = (scene === 'crossing' ? C_SOFFIT_W : SOFFIT_W) / 2 - 0.05
    GU.uDepth.value = d.deckD
  }, [scene])
  return null
}

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function envelopes() {
  const ph = seqClock.phase
  const plan = seqClock.plan
  if (!plan || ph === 'idle' || ph === 'request') return null
  const mech: Record<string, number> = {}
  if (ph === 'pullback') {
    for (const m of plan.mechanisms) mech[m] = 0
    return { crack: 0, mech }
  }
  if (ph === 'playback') {
    const tau = Math.min(1, Math.max(0, (seqElapsed() - TIMING.lead) / plan.playback))
    const n = Math.max(1, plan.mechanisms.length)
    plan.mechanisms.forEach((m, i) => (mech[m] = sm(0.12 + (i * 0.82) / n, 0.12 + ((i + 1) * 0.82) / n, tau)))
    return { crack: sm(0, 0.55, tau), mech }
  }
  for (const m of plan.mechanisms) mech[m] = 1
  return { crack: 1, mech }
}

function DamageDriver({ reduced, scene }: { reduced: boolean; scene: SceneId }) {
  const snap = useRef(seqClock.snap)
  useFrame((st, dt) => {
    const s = useStore.getState()
    const def = sceneDef(scene)
    const d = damageParams(s.scenario, s.dsi)
    const env = envelopes()
    const e = (k: string) => (env ? (env.mech[k] ?? 1) : 1)
    const crack = env ? env.crack : 1
    const playing = seqClock.phase === 'playback' || seqClock.phase === 'pullback'
    let k = reduced ? 1 : 1 - Math.exp(-dt * (playing ? 7 : 2.6))
    if (snap.current !== seqClock.snap) {
      snap.current = seqClock.snap
      k = 1
    }
    const K = def.dispK
    const tShown = d.tendons * e('tendons')
    const aShown = d.anchors * e('anchors')
    anim.dsi += (d.dsi * crack - anim.dsi) * k
    anim.settleM += (d.settleM * K * e('settlement') - anim.settleM) * k
    anim.tiltRad += (d.tiltRad * e('tilt') - anim.tiltRad) * k
    anim.hingeGap += (d.hingeGap * K * e('hinge') - anim.hingeGap) * k
    anim.slideM += (d.slideM * K * e('landslide') - anim.slideM) * k
    anim.tendonLoss += ((TENDONS ? (Math.floor(tShown + 1e-6) + aShown * 0.35) / TENDONS : 0) * K - anim.tendonLoss) * k
    anim.spall += (d.spall * e('spalling') - anim.spall) * k
    anim.ruptured = Math.floor(tShown + 1e-6)
    anim.anchorsShown = Math.floor(aShown + 1e-6)
    GU.uTime.value = st.clock.elapsedTime
    GU.uDsi.value = anim.dsi
    GU.uSettle.value = anim.settleM
    GU.uSlide.value = anim.slideM
    GU.uHinge.value = anim.hingeGap
    GU.uTendon.value = anim.tendonLoss
    GU.uSpallL.value = spallLength(anim.spall) * (scene === 'crossing' ? SOFFIT_W / C_SOFFIT_W * def.widthK : 1)
    GU.uCrackK.value = d.settle > 0 || d.tilt > 0 ? 1 : 0.25
    GU.uCrackT.value = d.tendons > 0 || d.anchors > 0 ? 1 : 0.35
    GU.uCrackH.value = d.hinge > 0 || d.slide > 0 ? 1 : 0.2
    GU.uBlue.value += ((s.blueprint ? 1 : 0) - GU.uBlue.value) * (reduced ? 1 : 1 - Math.exp(-dt * 5))
    const ambient = s.ambient && !reduced ? Math.sin(st.clock.elapsedTime * 2 * Math.PI * 0.55) * 0.004 : 0
    GU.uVib.value = (live.vibration * 0.22 + ambient) * K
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

function Prewarm({ sceneId }: { sceneId: SceneId }) {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    const r = gl as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<unknown> }
    const compile = (cam: THREE.Camera | null) => {
      if (!cam) return
      if (r.compileAsync) void r.compileAsync(scene, cam).catch(() => undefined)
      else r.compile(scene, cam)
    }
    const onWarm = () => compile(camera)
    const full = window.setTimeout(() => {
      const hidden: THREE.Object3D[] = []
      const mats = new Set<THREE.Material>()
      scene.traverse((o) => {
        if (!o.visible) {
          o.visible = true
          hidden.push(o)
        }
        const m = (o as THREE.Mesh).material as THREE.Material | undefined
        if (m && !Array.isArray(m) && m.userData?.xray && !m.transparent) mats.add(m)
      })
      try {
        r.compile(scene, camera)
        mats.forEach((m) => {
          m.transparent = true
          m.depthWrite = false
          m.needsUpdate = true
        })
        r.compile(scene, camera)
      } finally {
        mats.forEach((m) => {
          m.transparent = false
          m.depthWrite = true
          m.needsUpdate = true
        })
        hidden.forEach((o) => (o.visible = false))
      }
    }, 1200)
    window.addEventListener('vd:prewarm', onWarm)
    return () => {
      window.clearTimeout(full)
      window.removeEventListener('vd:prewarm', onWarm)
    }
  }, [gl, scene, camera, sceneId])
  return null
}

function Capture() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const w = window as unknown as { __vdCapture?: (q?: number) => string; __vdScene?: THREE.Scene }
    w.__vdCapture = (q = 0.86) => gl.domElement.toDataURL('image/jpeg', q)
    w.__vdScene = scene
    return () => {
      delete w.__vdCapture
      delete w.__vdScene
    }
  }, [gl, scene])
  return null
}

function useXray() {
  const scenario = useStore((s) => s.scenario)
  const view = useStore((s) => s.annotView)
  const selected = useStore((s) => s.selectedPart)
  const xrayToggle = useStore((s) => s.xray)
  const detail = useStore((s) => s.detail)
  const seq = useStore((s) => s.seq)
  const kind = focusKind(scenario)
  const calm = seq === 'idle'
  const wants = xrayToggle || view === 'section' || selected === 'tendons' || selected === 'anchorsK' || (calm && view === 'focus' && (kind === 'tendons' || kind === 'anchors'))
  return { wants, xray: wants && view !== 'section' ? 1 : 0, layer: detail !== 'clean' }
}

function Z24Content({ reduced, quality }: { reduced: boolean; quality: Quality }) {
  const mats = useMaterials()
  const scenario = useStore((s) => s.scenario)
  const dsi = useStore((s) => s.dsi)
  const d = useMemo(() => damageParams(scenario, dsi), [scenario, dsi])
  const x = useXray()
  return (
    <>
      <Bridge mats={mats} equip={d.equip} xray={x.xray} tendons={x.wants} layer={x.layer} reduced={reduced} />
      <Environment3D />
      <Collapse cfg={Z24_COLLAPSE} quality={quality} />
    </>
  )
}

function CrossContent({ reduced, quality }: { reduced: boolean; quality: Quality }) {
  const mats = useCrossMaterials()
  const scenario = useStore((s) => s.scenario)
  const dsi = useStore((s) => s.dsi)
  const d = useMemo(() => damageParams(scenario, dsi), [scenario, dsi])
  const x = useXray()
  return (
    <>
      <CrossingBridge mats={mats} equip={d.equip} xray={x.xray} tendons={x.wants} layer={x.layer} reduced={reduced} />
      <CrossingEnv quality={quality} />
      <Collapse cfg={CROSS_COLLAPSE} quality={quality} />
    </>
  )
}

export default function Hero3D({ capture = false }: { capture?: boolean }) {
  const reduced = useReducedMotion()
  const quality = useStore((s) => s.quality)
  const time = useStore((s) => s.time)
  const blueprint = useStore((s) => s.blueprint)
  const paused = useStore((s) => s.heroPaused)
  const scene = useStore((s) => s.scene)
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
      gl={{ antialias: quality === 'low', powerPreference: 'high-performance', preserveDrawingBuffer: capture, stencil: false, logarithmicDepthBuffer: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.outputColorSpace = THREE.SRGBColorSpace
      }}
      onPointerMissed={() => useStore.getState().selectPart(null)}
      aria-hidden="true"
    >
      <PerformanceMonitor bounds={() => [40, 58]} flipflops={4} onDecline={() => step(-1)} onIncline={() => step(1)} onFallback={() => setQuality('low')} />
      <SceneUniforms scene={scene} />
      <Suspense fallback={null}>
        <Atmosphere time={time} quality={quality} blueprint={blueprint} instant={reduced} sceneId={scene} />
        {scene === 'crossing' ? <CrossContent key="crossing" reduced={reduced} quality={quality} /> : <Z24Content key="z24" reduced={reduced} quality={quality} />}
        <Annotations />
        <DiagnosticOverlay />
        <Effects quality={quality} />
      </Suspense>
      <CameraRig reduced={reduced} />
      <DamageDriver reduced={reduced} scene={scene} />
      <FpsMeter />
      <Prewarm sceneId={scene} />
      {capture && <Capture />}
    </Canvas>
  )
}
