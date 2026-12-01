import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CameraControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import CameraControlsImpl from 'camera-controls'
import * as THREE from 'three'
import { live, useStore } from '../state/store'
import type { PartId, View } from '../state/store'
import { DECK_SOFFIT, DECK_TOP, HALF, HINGE_X, MID, PIER_K, PIER_U, SPALL_CENTER, SUPPORTS } from './dims'
import { focusKind } from './damage'
import { GU } from './materials'

type V3 = [number, number, number]
export type Pose = { pos: V3; target: V3; fov: number; ortho?: number }

export const POSES: Record<Exclude<View, 'tour' | 'focus'>, Pose> = {
  aerial: { pos: [-62, 52, 58], target: [0, 2, 0], fov: 38 },
  plan: { pos: [0, 400, 0.01], target: [0, 0, 0], fov: 36, ortho: 96 },
  side: { pos: [0, 4.2, 400], target: [0, 4.2, 0], fov: 36, ortho: 74 },
  front: { pos: [-50, 10.5, 0.01], target: [0, 6.0, 0], fov: 34 },
  rear: { pos: [50, 10.5, 0.01], target: [0, 6.0, 0], fov: 34 },
  obliqueL: { pos: [-44, 13, 50], target: [2, 4.5, 0], fov: 38 },
  obliqueR: { pos: [44, 13, -50], target: [-2, 4.5, 0], fov: 38 },
  section: { pos: [400, DECK_TOP - 0.6, 0.01], target: [0, DECK_TOP - 0.6, 0], fov: 36, ortho: 12.5 },
  under: { pos: [-11.5, 1.5, 6.2], target: [4, DECK_SOFFIT, -0.8], fov: 60 },
}

export const HERO: Pose = { pos: [-41, 11.5, 39], target: [3, 4.2, 0], fov: 40 }
export const LOW: Pose = { pos: [-60, 2.6, 50], target: [0, 8.2, 0], fov: 38 }
const INTRO: Pose = { pos: [-230, 110, 250], target: [0, 4, 0], fov: 36 }

export function focusPose(label: number): Pose {
  switch (focusKind(label)) {
    case 'pier':
      return { pos: [PIER_K - 11, 3.4, 15], target: [PIER_K, 3.2, 0], fov: 40 }
    case 'tilt':
      return { pos: [PIER_K - 9, 2.0, -14], target: [PIER_K, 2.6, 0], fov: 40 }
    case 'spall':
      return { pos: [-10.5, 1.5, 7], target: [SPALL_CENTER, DECK_SOFFIT, 0], fov: 58 }
    case 'slide':
      return { pos: [SUPPORTS[0] - 30, 12, -26], target: [SUPPORTS[0] - 5, 2.5, -4], fov: 40 }
    case 'hinge':
      return { pos: [HINGE_X + 7, 2.6, 11], target: [HINGE_X, DECK_SOFFIT - 0.4, 0], fov: 40 }
    case 'anchors':
      return { pos: [-HALF - 7, DECK_TOP + 1.4, 7.5], target: [-HALF, DECK_TOP - 0.6, 0], fov: 42 }
    case 'tendons':
      return { pos: [MID - 6, DECK_TOP + 7, 21], target: [MID + 1, DECK_TOP - 0.8, 0], fov: 40 }
    default:
      return POSES.aerial
  }
}

export const PART_POSES: Record<PartId, Pose> = {
  abutK: { pos: [SUPPORTS[0] - 20, 7, 22], target: [SUPPORTS[0], 3, 0], fov: 40 },
  abutU: { pos: [SUPPORTS[3] + 20, 7, -22], target: [SUPPORTS[3], 3, 0], fov: 40 },
  colsK: { pos: [HINGE_X + 8, 2.8, 12], target: [HINGE_X, 3, 0], fov: 40 },
  colsU: { pos: [SUPPORTS[3] - 8.6, 2.8, -12], target: [SUPPORTS[3] - 0.6, 3, 0], fov: 40 },
  pierK: { pos: [PIER_K - 11, 3.6, 15], target: [PIER_K, 3.2, 0], fov: 40 },
  pierU: { pos: [PIER_U + 11, 3.6, -15], target: [PIER_U, 3.2, 0], fov: 40 },
  span1: { pos: [(SUPPORTS[0] + PIER_K) / 2 - 6, 9, 22], target: [(SUPPORTS[0] + PIER_K) / 2, 5.5, 0], fov: 40 },
  span2: { pos: [MID - 4, 10, 34], target: [MID, 5.5, 0], fov: 40 },
  span3: { pos: [(PIER_U + SUPPORTS[3]) / 2 + 6, 9, -22], target: [(PIER_U + SUPPORTS[3]) / 2, 5.5, 0], fov: 40 },
  tendons: { pos: [MID - 6, DECK_TOP + 7, 21], target: [MID + 1, DECK_TOP - 0.8, 0], fov: 40 },
  anchorsK: { pos: [-HALF - 7, DECK_TOP + 1.4, 7.5], target: [-HALF, DECK_TOP - 0.6, 0], fov: 42 },
  approachK: { pos: [SUPPORTS[0] - 16, DECK_TOP + 4, 12], target: [SUPPORTS[0] - 3, DECK_TOP, 0], fov: 40 },
  approachU: { pos: [SUPPORTS[3] + 16, DECK_TOP + 4, -12], target: [SUPPORTS[3] + 3, DECK_TOP, 0], fov: 40 },
  highway: { pos: [26, 2.2, -36], target: [0, 3, 0], fov: 44 },
}

const TOUR: Pose[] = [
  { pos: [-120, 40, 120], target: [0, 4, 0], fov: 34 },
  { pos: [-60, 9, 46], target: [-10, 5, 0], fov: 38 },
  { pos: [-18, 1.6, 14], target: [-6, 5.4, 0], fov: 52 },
  { pos: [-4, 1.4, 2.5], target: [12, DECK_SOFFIT, -1], fov: 60 },
  { pos: [20, 2.4, -14], target: [8, 5, 0], fov: 46 },
  { pos: [52, 12, -40], target: [0, 5, 0], fov: 38 },
  { pos: [70, 30, 30], target: [0, 4, 0], fov: 36 },
  { pos: [-40, 22, 70], target: [0, 4, 0], fov: 36 },
  { pos: [-120, 40, 120], target: [0, 4, 0], fov: 34 },
]
const TOUR_SECONDS = 42

const ease = (t: number) => 1 - Math.pow(1 - t, 3)

export function fitPose(p: Pose, aspect: number): Pose {
  if (p.ortho || aspect >= 1.2) return p
  const k = Math.min(2.3, 1.2 / Math.max(0.35, aspect))
  const t = new THREE.Vector3(...p.target)
  const pos = new THREE.Vector3(...p.pos).sub(t).multiplyScalar(k).add(t)
  pos.y = Math.max(1.6, pos.y)
  return { ...p, pos: pos.toArray() as [number, number, number] }
}
const v = (a: V3) => new THREE.Vector3(...a)

type Tween = { from: Pose; to: Pose; t: number; dur: number; toOrtho: boolean }

export function CameraRig({ reduced }: { reduced: boolean }) {
  const { size, gl } = useThree()
  const controls = useRef<CameraControls>(null)
  const persp = useRef<THREE.PerspectiveCamera>(null)
  const orthoCam = useRef<THREE.OrthographicCamera>(null)
  const [ortho, setOrtho] = useState(false)
  const view = useStore((s) => s.view)
  const viewNonce = useStore((s) => s.viewNonce)
  const selectedPart = useStore((s) => s.selectedPart)
  const scenario = useStore((s) => s.scenario)
  const tween = useRef<Tween | null>(null)
  const tourT = useRef(-1)
  const lastInput = useRef(performance.now())
  const shakeOff = useRef(new THREE.Vector3())
  const scrollBase = useRef<Pose | null>(null)
  const lastScroll = useRef(0)
  const orthoWidth = useRef(0)
  const intro = useRef(true)
  const pendingInit = useRef(false)
  const clip = useMemo(() => new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.02), [])

  const current = (): Pose => {
    const cam = persp.current!
    const t = new THREE.Vector3()
    controls.current?.getTarget(t)
    return { pos: cam.position.toArray() as V3, target: t.toArray() as V3, fov: cam.fov }
  }

  const goTo = (to: Pose, dur = 1.7) => {
    if (!persp.current) return
    tourT.current = -1
    let from = current()
    if (ortho && orthoCam.current) {
      const oc = orthoCam.current
      const t = new THREE.Vector3()
      controls.current?.getTarget(t)
      const dirV = oc.position.clone().sub(t).normalize()
      const width = (oc.right - oc.left) / oc.zoom
      const fov = 3
      const dist = width / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2)) / (size.width / size.height)
      from = { pos: t.clone().addScaledVector(dirV, dist).toArray() as V3, target: t.toArray() as V3, fov }
      persp.current.position.set(...from.pos)
      persp.current.fov = fov
      persp.current.updateProjectionMatrix()
      setOrtho(false)
    }
    let dest = fitPose(to, size.width / size.height)
    if (to.ortho) {
      const fov = 3
      const dirV = v(to.pos).sub(v(to.target)).normalize()
      const aspect = size.width / size.height
      const dist = to.ortho / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2)) / aspect
      dest = { pos: v(to.target).addScaledVector(dirV, dist).toArray() as V3, target: to.target, fov, ortho: to.ortho }
    }
    tween.current = { from, to: dest, t: 0, dur: reduced ? 0 : dur, toOrtho: !!to.ortho }
    if (controls.current) controls.current.enabled = false
  }

  useEffect(() => {
    if (!persp.current) return
    if (intro.current && !reduced) {
      persp.current.position.set(...INTRO.pos)
      persp.current.lookAt(...INTRO.target)
      tween.current = { from: INTRO, to: fitPose(HERO, size.width / size.height), t: 0, dur: 4.6, toOrtho: false }
      if (controls.current) controls.current.enabled = false
    } else {
      pendingInit.current = true
    }
    intro.current = false
  }, [reduced])

  useEffect(() => {
    if (viewNonce === 0) return
    if (view === 'tour') {
      if (ortho) goTo(TOUR[0], 0.8)
      tourT.current = 0
      return
    }
    const pose = view === 'focus' ? focusPose(useStore.getState().scenario) : POSES[view]
    goTo(pose)
  }, [view, viewNonce])

  useEffect(() => {
    if (selectedPart) goTo(PART_POSES[selectedPart], 1.5)
  }, [selectedPart])

  useEffect(() => {
    if (useStore.getState().view === 'focus') goTo(focusPose(scenario), 1.4)
  }, [scenario])

  useEffect(() => {
    const el = gl.domElement
    const mark = () => {
      lastInput.current = performance.now()
      if (tourT.current >= 0) tourT.current = -1
    }
    el.addEventListener('pointerdown', mark)
    el.addEventListener('wheel', mark, { passive: true })
    return () => {
      el.removeEventListener('pointerdown', mark)
      el.removeEventListener('wheel', mark)
    }
  }, [gl])

  const configured = useRef<{ c: CameraControls | null; ortho: boolean }>({ c: null, ortho: false })
  const configure = (c: CameraControls) => {
    if (configured.current.c === c && configured.current.ortho === ortho) return
    configured.current = { c, ortho }
    c.mouseButtons.wheel = CameraControlsImpl.ACTION.NONE
    c.touches.one = CameraControlsImpl.ACTION.NONE
    c.touches.three = CameraControlsImpl.ACTION.TOUCH_TRUCK
    gl.domElement.style.touchAction = 'pan-y'
    if (ortho) {
      c.mouseButtons.left = CameraControlsImpl.ACTION.TRUCK
      c.touches.two = CameraControlsImpl.ACTION.TOUCH_ZOOM_TRUCK
      c.minZoom = 0.2
      c.maxZoom = 40
    } else {
      c.mouseButtons.left = CameraControlsImpl.ACTION.ROTATE
      c.touches.two = CameraControlsImpl.ACTION.TOUCH_DOLLY_ROTATE
      c.minDistance = 2
      c.maxDistance = 420
      c.maxPolarAngle = Math.PI * 0.53
    }
  }

  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const c = controls.current
      if (!c || !(e.ctrlKey || e.metaKey || e.shiftKey)) return
      e.preventDefault()
      lastInput.current = performance.now()
      const k = Math.sign(e.deltaY || e.deltaX)
      if (live.ortho) c.zoom(-k * c.camera.zoom * 0.12, true)
      else c.dolly(-k * Math.max(2, c.distance * 0.12), true)
    }
    gl.domElement.addEventListener('wheel', onWheel, { passive: false })
    return () => gl.domElement.removeEventListener('wheel', onWheel)
  }, [gl])

  useEffect(() => {
    gl.localClippingEnabled = true
    gl.clippingPlanes = view === 'section' ? [clip] : []
    GU.uCutX.value = view === 'section' ? 0 : 9999
  }, [view, gl, clip])

  useFrame((st, dt) => {
    const cam = persp.current
    const c = controls.current
    if (!cam || !c) return
    configure(c)
    if (pendingInit.current) {
      pendingInit.current = false
      const h = fitPose(HERO, st.size.width / st.size.height)
      c.setLookAt(...h.pos, ...h.target, false)
      useStore.getState().setHeroReady(true)
    }
    const tw = tween.current
    if (tw) {
      tw.t = tw.dur ? Math.min(1, tw.t + dt / tw.dur) : 1
      const k = ease(tw.t)
      const p = v(tw.from.pos).lerp(v(tw.to.pos), k)
      const tg = v(tw.from.target).lerp(v(tw.to.target), k)
      const logFov = Math.exp(Math.log(tw.from.fov) + (Math.log(tw.to.fov) - Math.log(tw.from.fov)) * k)
      cam.position.copy(p)
      cam.fov = logFov
      cam.updateProjectionMatrix()
      cam.lookAt(tg)
      if (tw.t >= 1) {
        tween.current = null
        if (tw.toOrtho && orthoCam.current && tw.to.ortho) {
          const oc = orthoCam.current
          const back = p.clone().sub(tg).normalize()
          const op = tg.clone().addScaledVector(back, 150)
          oc.position.copy(op)
          oc.near = 150 - (tw.to.ortho > 50 ? 14 : 60)
          oc.far = 150 + 700
          oc.up.set(0, 1, 0)
          oc.lookAt(tg)
          orthoWidth.current = tw.to.ortho
          oc.zoom = size.width / tw.to.ortho
          oc.updateProjectionMatrix()
          setOrtho(true)
          requestAnimationFrame(() => {
            controls.current?.setLookAt(op.x, op.y, op.z, tg.x, tg.y, tg.z, false)
            controls.current?.zoomTo(size.width / (tw.to.ortho ?? 1), false)
            if (controls.current) controls.current.enabled = true
          })
        } else {
          c.setLookAt(p.x, p.y, p.z, tg.x, tg.y, tg.z, false)
          c.enabled = true
        }
        useStore.getState().setHeroReady(true)
      }
    } else if (tourT.current >= 0 && !ortho) {
      tourT.current = (tourT.current + dt / TOUR_SECONDS) % 1
      const n = TOUR.length - 1
      const f = tourT.current * n
      const i = Math.floor(f)
      const u = f - i
      const s = u * u * (3 - 2 * u)
      const a = TOUR[i]
      const b = TOUR[Math.min(n, i + 1)]
      const p = v(a.pos).lerp(v(b.pos), s)
      const tg = v(a.target).lerp(v(b.target), s)
      c.setLookAt(p.x, p.y, p.z, tg.x, tg.y, tg.z, false)
      cam.fov = a.fov + (b.fov - a.fov) * s
      cam.updateProjectionMatrix()
    } else if (!ortho) {
      const idle = performance.now() - lastInput.current > 6000
      const st2 = useStore.getState()
      if (idle && st2.ambient && !reduced && live.scroll < 0.02 && !st2.selectedPart) c.rotate(dt * 0.018, 0, false)
    }

    const sc = live.scroll
    if (!tween.current && tourT.current < 0 && !ortho && Math.abs(sc - lastScroll.current) > 1e-4) {
      if (lastScroll.current <= 0.001 && sc > 0.001) scrollBase.current = current()
      const base = scrollBase.current
      if (base) {
        const k = ease(Math.min(1, sc))
        const low = fitPose(LOW, st.size.width / st.size.height)
        const p = v(base.pos).lerp(v(low.pos), k)
        const tg = v(base.target).lerp(v(LOW.target), k)
        c.setLookAt(p.x, p.y, p.z, tg.x, tg.y, tg.z, false)
        if (sc <= 0.001) scrollBase.current = null
      }
      lastScroll.current = sc
    }

    const active = ortho ? orthoCam.current! : cam
    active.position.sub(shakeOff.current)
    shakeOff.current.set(0, 0, 0)
    if (live.shake > 0.001 && !reduced) {
      shakeOff.current.set((Math.random() - 0.5) * live.shake * 0.5, (Math.random() - 0.5) * live.shake * 0.4, (Math.random() - 0.5) * live.shake * 0.5)
      active.position.add(shakeOff.current)
    }
    const t = new THREE.Vector3()
    c.getTarget(t)
    live.cameraPos = active.position.toArray() as V3
    live.cameraTarget = t.toArray() as V3
    live.heading = Math.atan2(active.position.x - t.x, active.position.z - t.z)
    if (ortho && orthoCam.current) {
      live.metersPerPx = 1 / orthoCam.current.zoom
      live.fogScale = 0
    } else {
      const d = active.position.distanceTo(t)
      live.metersPerPx = (2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / st.size.height
      live.fogScale = cam.fov < 8 ? 0 : 1
    }
    live.ortho = ortho
  })

  return (
    <>
      <PerspectiveCamera ref={persp} makeDefault={!ortho} fov={36} near={0.4} far={6000} position={INTRO.pos} />
      <OrthographicCamera ref={orthoCam} makeDefault={ortho} near={0.1} far={2000} />
      <CameraControls ref={controls} makeDefault smoothTime={0.35} draggingSmoothTime={0.12} />
    </>
  )
}
