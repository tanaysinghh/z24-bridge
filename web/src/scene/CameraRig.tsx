import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CameraControls, PerspectiveCamera } from '@react-three/drei'
import CameraControlsImpl from 'camera-controls'
import * as THREE from 'three'
import { live, useStore } from '../state/store'
import type { PartId, Pose, V3, View } from '../state/store'
import { sceneDef } from './defs'
import type { SceneDef } from './defs'
import { focusKind } from './damage'
import { GU } from './materials'

export const FOV_O = 2.4

export function focusPose(def: SceneDef, label: number): Pose {
  return def.focus[focusKind(label)]
}

export function partPose(def: SceneDef, part: PartId): Pose {
  return def.parts[part]
}

export function viewPose(def: SceneDef, view: View, scenario: number): Pose {
  if (view === 'focus') return focusPose(def, scenario)
  if (view === 'tour') return def.tour[0]
  return def.poses[view]
}

export function fitPose(p: Pose, aspect: number): Pose {
  if (p.ortho || aspect >= 1.2) return p
  const k = Math.min(2.3, 1.2 / Math.max(0.35, aspect))
  const t = new THREE.Vector3(...p.target)
  const pos = new THREE.Vector3(...p.pos).sub(t).multiplyScalar(k).add(t)
  pos.y = Math.max(1.6, pos.y)
  return { ...p, pos: pos.toArray() as V3 }
}

const v = (a: V3) => new THREE.Vector3(...a)
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const halfTan = (fov: number) => Math.tan(THREE.MathUtils.degToRad(fov / 2))

type CamState = { target: THREE.Vector3; quat: THREE.Quaternion; h: number; fov: number; draft: number; cut: number; depth: number }

const BACK = new THREE.Vector3(0, 0, 1)
const dirOf = (q: THREE.Quaternion) => BACK.clone().applyQuaternion(q)

function lookQuat(pos: THREE.Vector3, target: THREE.Vector3) {
  const d = pos.clone().sub(target).normalize()
  const up = Math.abs(d.y) > 0.995 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0)
  const m = new THREE.Matrix4().lookAt(pos, target, up)
  return new THREE.Quaternion().setFromRotationMatrix(m)
}
type Tween = { a: CamState; b: CamState; t: number; dur: number; ortho: number; view: View; section: 0 | 1 | -1; ease: (t: number) => number; annotSet: boolean; fade0: number }

function stateFromPose(p: Pose, aspect: number): CamState {
  const target = v(p.target)
  const pos = v(p.pos)
  const r = Math.max(0.5, pos.distanceTo(target))
  const quat = lookQuat(pos, target)
  if (p.ortho) return { target, quat, h: p.ortho / aspect, fov: FOV_O, draft: 1, cut: p.cut ?? 14, depth: p.depth ?? 5200 }
  return { target, quat, h: 2 * r * halfTan(p.fov), fov: p.fov, draft: 0, cut: p.cut ?? 14, depth: 5200 }
}

function travel(a: CamState, b: CamState, scale: number) {
  const angle = a.quat.angleTo(b.quat)
  const zoom = Math.abs(Math.log(b.h / a.h))
  const move = a.target.distanceTo(b.target) / scale
  return Math.min(2.9, Math.max(0.95, 0.85 + 0.42 * angle + 0.3 * zoom + 0.018 * move + (a.draft !== b.draft ? 0.45 : 0)))
}

export function CameraRig({ reduced }: { reduced: boolean }) {
  const { size, gl, raycaster } = useThree()
  const controls = useRef<CameraControls>(null)
  const persp = useRef<THREE.PerspectiveCamera>(null)
  const orthoOn = useRef(false)
  const view = useStore((s) => s.view)
  const viewNonce = useStore((s) => s.viewNonce)
  const selectedPart = useStore((s) => s.selectedPart)
  const scenario = useStore((s) => s.scenario)
  const flight = useStore((s) => s.flight)
  const sceneId = useStore((s) => s.scene)
  const def = sceneDef(sceneId)
  const tween = useRef<Tween | null>(null)
  const cur = useRef<CamState | null>(null)
  const tourT = useRef(-1)
  const lastInput = useRef(performance.now())
  const shakeOff = useRef(new THREE.Vector3())
  const scrollBase = useRef<Pose | null>(null)
  const lastScroll = useRef(0)
  const intro = useRef(true)
  const pendingInit = useRef(false)
  const orthoInfo = useRef({ cut: 14, h: 1, depth: 5200 })
  const clip = useMemo(() => new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.02), [])
  const sectionCut = useRef(0)
  const lastFrame = useRef(performance.now())
  const firstScene = useRef(sceneId)
  const aspect = () => size.width / size.height

  const liveState = (): CamState => {
    if (tween.current && cur.current) return { ...cur.current, target: cur.current.target.clone(), quat: cur.current.quat.clone() }
    const t = new THREE.Vector3()
    controls.current?.getTarget(t)
    const cam = persp.current!
    if (orthoOn.current) return { target: t, quat: cam.quaternion.clone(), h: 2 * cam.position.distanceTo(t) * halfTan(FOV_O), fov: FOV_O, draft: 1, cut: orthoInfo.current.cut, depth: orthoInfo.current.depth }
    const r = cam.position.distanceTo(t)
    return { target: t, quat: cam.quaternion.clone(), h: 2 * r * halfTan(cam.fov), fov: cam.fov, draft: live.draft, cut: orthoInfo.current.cut, depth: 5200 }
  }

  const applyPersp = (s: CamState) => {
    const cam = persp.current!
    const r = s.h / (2 * halfTan(s.fov))
    const dir = dirOf(s.quat)
    cam.position.copy(s.target).addScaledVector(dir, r)
    const minY = def.id === 'crossing' ? 2 : 1.2
    if (s.draft < 0.5 && cam.position.y < minY) cam.position.y = minY
    cam.quaternion.copy(s.quat)
    cam.up.set(0, 1, 0)
    cam.fov = s.fov
    const keep = def.half * (def.id === 'crossing' ? 2.6 : 3.2)
    const base = Math.max(0.4, r - keep)
    cam.near = Math.max(0.4, THREE.MathUtils.lerp(base, Math.max(base, r - s.cut), Math.pow(s.draft, 0.6)))
    cam.far = s.depth < 5200 ? THREE.MathUtils.lerp(Math.max(7000, r + 5200), r + s.depth, Math.pow(s.draft, 2)) : Math.max(7000, r + 5200)
    cam.updateProjectionMatrix()
    live.draft = s.draft
  }

  const goTo = (to: Pose, targetView: View, dur?: number, ease = easeInOut) => {
    if (!persp.current) return
    tourT.current = -1
    const a = liveState()
    if (orthoOn.current) {
      orthoOn.current = false
      applyPersp(a)
    }
    const fitted = fitPose(to, aspect())
    const b = stateFromPose(fitted, aspect())
    if (!to.ortho && a.draft > 0) b.cut = a.cut
    const fromSection = useStore.getState().annotView === 'section' || sectionCut.current > 0.01
    const toSection = targetView === 'section'
    const d = reduced ? 0 : (dur ?? travel(a, b, def.widthK))
    tween.current = { a, b, t: 0, dur: d, ortho: to.ortho ?? 0, view: targetView, section: toSection ? 1 : fromSection ? -1 : 0, ease, annotSet: false, fade0: live.annotAlpha }
    cur.current = { ...a }
    if (controls.current) controls.current.enabled = false
  }

  useEffect(() => {
    if (!persp.current) return
    if (intro.current && !reduced) {
      const ip = stateFromPose(def.intro, aspect())
      applyPersp(ip)
      tween.current = { a: ip, b: stateFromPose(fitPose(def.hero, aspect()), aspect()), t: 0, dur: 4.6, ortho: 0, view: 'aerial', section: 0, ease: easeOut, annotSet: true, fade0: 0 }
      cur.current = { ...ip }
      if (controls.current) controls.current.enabled = false
    } else {
      pendingInit.current = true
    }
    intro.current = false
  }, [reduced])

  useEffect(() => {
    if (firstScene.current === sceneId) return
    firstScene.current = sceneId
    goTo(def.hero, 'aerial', reduced ? 0 : 0.01)
    if (tween.current) tween.current.t = 1
  }, [sceneId])

  useEffect(() => {
    if (viewNonce === 0) return
    const st = useStore.getState()
    if (view === 'tour') {
      goTo(def.tour[0], 'tour', 1.2)
      tourT.current = -2
      return
    }
    goTo(viewPose(def, view, st.scenario), view)
  }, [view, viewNonce])

  useEffect(() => {
    if (flight) goTo(flight.pose, useStore.getState().view, flight.dur)
  }, [flight])

  useEffect(() => {
    if (selectedPart && useStore.getState().seq === 'idle') goTo(partPose(def, selectedPart), useStore.getState().view, 1.5)
  }, [selectedPart])

  useEffect(() => {
    const st = useStore.getState()
    if (st.view === 'focus' && st.seq === 'idle') goTo(focusPose(def, scenario), 'focus', 1.4)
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

  const configured = useRef<{ c: CameraControls | null; ortho: boolean; scene: string }>({ c: null, ortho: false, scene: '' })
  const configure = (c: CameraControls) => {
    const ortho = orthoOn.current
    if (configured.current.c === c && configured.current.ortho === ortho && configured.current.scene === sceneId) return
    configured.current = { c, ortho, scene: sceneId }
    c.mouseButtons.wheel = CameraControlsImpl.ACTION.NONE
    c.touches.one = CameraControlsImpl.ACTION.NONE
    c.touches.three = CameraControlsImpl.ACTION.TOUCH_TRUCK
    c.smoothTime = 0.35
    c.draggingSmoothTime = 0.12
    gl.domElement.style.touchAction = 'pan-y'
    if (ortho) {
      c.mouseButtons.left = CameraControlsImpl.ACTION.TRUCK
      c.touches.two = CameraControlsImpl.ACTION.TOUCH_DOLLY_TRUCK
      c.minDistance = orthoInfo.current.cut + 4
      c.maxDistance = 20000
    } else {
      c.mouseButtons.left = CameraControlsImpl.ACTION.ROTATE
      c.touches.two = CameraControlsImpl.ACTION.TOUCH_DOLLY_ROTATE
      c.minDistance = 2
      c.maxDistance = def.maxDistance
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
      c.dolly(-k * Math.max(2, c.distance * 0.12), true)
    }
    gl.domElement.addEventListener('wheel', onWheel, { passive: false })
    return () => gl.domElement.removeEventListener('wheel', onWheel)
  }, [gl])

  useEffect(() => {
    const orig = raycaster.setFromCamera.bind(raycaster)
    raycaster.setFromCamera = (coords: THREE.Vector2, camera: THREE.Camera) => {
      if (!orthoOn.current) return orig(coords, camera)
      raycaster.ray.origin.set(coords.x, coords.y, -1).unproject(camera)
      raycaster.ray.direction.set(0, 0, -1).transformDirection(camera.matrixWorld)
      raycaster.camera = camera
    }
    return () => {
      raycaster.setFromCamera = orig
    }
  }, [raycaster])

  useEffect(() => {
    gl.localClippingEnabled = true
    gl.clippingPlanes = [clip]
  }, [gl, clip])

  useFrame((st, dt) => {
    const now = performance.now()
    const fm = now - lastFrame.current
    lastFrame.current = now
    if (fm < 1000) {
      live.frameMs.push(fm)
      if (live.frameMs.length > 600) live.frameMs.shift()
    }
    const cam = persp.current
    const c = controls.current
    if (!cam || !c) return
    configure(c)
    if (pendingInit.current) {
      pendingInit.current = false
      const h = fitPose(def.hero, st.size.width / st.size.height)
      c.setLookAt(...h.pos, ...h.target, false)
      useStore.getState().setHeroReady(true)
    }
    const tw = tween.current
    if (tw) {
      tw.t = tw.dur ? Math.min(1, tw.t + dt / tw.dur) : 1
      const k = tw.ease(tw.t)
      const quat = tw.a.quat.clone().slerp(tw.b.quat, k)
      const target = tw.a.target.clone().lerp(tw.b.target, k)
      const h = Math.exp(THREE.MathUtils.lerp(Math.log(tw.a.h), Math.log(tw.b.h), k))
      const fov = Math.exp(THREE.MathUtils.lerp(Math.log(tw.a.fov), Math.log(tw.b.fov), k))
      const draft = tw.b.draft > tw.a.draft ? THREE.MathUtils.lerp(tw.a.draft, tw.b.draft, smooth(0.5, 1, tw.t)) : tw.b.draft < tw.a.draft ? THREE.MathUtils.lerp(tw.a.draft, tw.b.draft, smooth(0, 0.42, tw.t)) : tw.b.draft
      const cut = tw.b.draft >= tw.a.draft ? tw.b.cut : tw.a.cut
      const depth = tw.b.draft >= tw.a.draft ? tw.b.depth : tw.a.depth
      const s: CamState = { target, quat, h, fov, draft, cut, depth }
      cur.current = s
      applyPersp(s)
      if (tw.section === 1) sectionCut.current = draft
      else if (tw.section === -1) sectionCut.current = draft
      const elapsed = tw.t * tw.dur
      if (!tw.annotSet) {
        live.annotAlpha = tw.dur ? Math.max(0, tw.fade0 * (1 - elapsed / Math.min(0.28, tw.dur * 0.3))) : 0
        if (live.annotAlpha <= 0.001) {
          tw.annotSet = true
          if (useStore.getState().annotView !== tw.view) useStore.getState().setAnnotView(tw.view)
        }
      } else live.annotAlpha = smooth(0.8, 1, tw.t)
      live.moving = true
      if (tw.t >= 1) {
        tween.current = null
        cur.current = null
        live.moving = false
        live.annotAlpha = 1
        if (!tw.annotSet && useStore.getState().annotView !== tw.view) useStore.getState().setAnnotView(tw.view)
        if (tw.ortho) {
          orthoInfo.current = { cut, h, depth }
          orthoOn.current = true
          const p = cam.position
          c.setLookAt(p.x, p.y, p.z, target.x, target.y, target.z, false)
          c.enabled = true
        } else {
          orthoInfo.current.cut = cut
          live.draft = 0
          cam.near = 0.4
          cam.far = 7000
          cam.updateProjectionMatrix()
          const p = cam.position
          c.setLookAt(p.x, p.y, p.z, target.x, target.y, target.z, false)
          c.enabled = true
          if (tw.view === 'tour' && tourT.current === -2) tourT.current = 0
        }
        useStore.getState().setHeroReady(true)
      }
    } else if (tourT.current >= 0 && !orthoOn.current) {
      const tour = def.tour
      tourT.current = (tourT.current + dt / def.tourSeconds) % 1
      const n = tour.length - 1
      const f = tourT.current * n
      const i = Math.floor(f)
      const u = f - i
      const sm = u * u * (3 - 2 * u)
      const a = tour[i]
      const b = tour[Math.min(n, i + 1)]
      const p = v(a.pos).lerp(v(b.pos), sm)
      const tg = v(a.target).lerp(v(b.target), sm)
      c.setLookAt(p.x, p.y, p.z, tg.x, tg.y, tg.z, false)
      cam.fov = a.fov + (b.fov - a.fov) * sm
      cam.updateProjectionMatrix()
      live.annotAlpha = Math.min(1, live.annotAlpha + dt * 4)
    } else {
      live.moving = false
      live.annotAlpha = Math.min(1, live.annotAlpha + dt * 4)
      if (!orthoOn.current) {
        const idle = performance.now() - lastInput.current > 6000
        const s2 = useStore.getState()
        if (idle && s2.ambient && !reduced && live.scroll < 0.02 && !s2.selectedPart && (s2.seq === 'idle' || s2.seq === 'done')) c.rotate(dt * 0.018, 0, false)
      }
    }

    const sc = live.scroll
    if (!tween.current && tourT.current < 0 && !orthoOn.current && Math.abs(sc - lastScroll.current) > 1e-4) {
      if (lastScroll.current <= 0.001 && sc > 0.001) {
        const t = new THREE.Vector3()
        c.getTarget(t)
        scrollBase.current = { pos: cam.position.toArray() as V3, target: t.toArray() as V3, fov: cam.fov }
      }
      const base = scrollBase.current
      if (base) {
        const k = easeOut(Math.min(1, sc))
        const low = fitPose(def.low, st.size.width / st.size.height)
        const p = v(base.pos).lerp(v(low.pos), k)
        const tg = v(base.target).lerp(v(def.low.target), k)
        c.setLookAt(p.x, p.y, p.z, tg.x, tg.y, tg.z, false)
        if (sc <= 0.001) scrollBase.current = null
      }
      lastScroll.current = sc
    }

    const annot = useStore.getState().annotView
    if (!tween.current) sectionCut.current = annot === 'section' ? 1 : 0
    const cutK = sectionCut.current
    const reach = def.half * 1.4
    clip.constant = 0.02 + (1 - smooth(0, 1, cutK)) * reach
    if (gl.clippingPlanes.length !== 1 || gl.clippingPlanes[0] !== clip) gl.clippingPlanes = [clip]
    if (cutK <= 0.001) clip.constant = 1e6
    GU.uCutX.value = cutK > 0.001 ? clip.constant : 9999

    const active = cam
    if (orthoOn.current && !tween.current) {
      const tg = new THREE.Vector3()
      c.getTarget(tg)
      const d = cam.position.distanceTo(tg)
      const hh = 2 * d * halfTan(FOV_O)
      const ww = hh * (st.size.width / st.size.height)
      cam.near = Math.max(0.4, d - orthoInfo.current.cut)
      cam.far = d + orthoInfo.current.depth
      cam.projectionMatrix.makeOrthographic(-ww / 2, ww / 2, hh / 2, -hh / 2, cam.near, cam.far)
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      orthoInfo.current.h = hh
    }
    active.position.sub(shakeOff.current)
    shakeOff.current.set(0, 0, 0)
    if (live.shake > 0.001 && !reduced) {
      const amp = live.shake * (def.id === 'crossing' ? 2.2 : 1)
      shakeOff.current.set((Math.random() - 0.5) * amp * 0.5, (Math.random() - 0.5) * amp * 0.4, (Math.random() - 0.5) * amp * 0.5)
      active.position.add(shakeOff.current)
    }
    const t = new THREE.Vector3()
    if (tween.current && cur.current) t.copy(cur.current.target)
    else c.getTarget(t)
    active.updateMatrixWorld()
    const vp = new THREE.Matrix4().multiplyMatrices(active.projectionMatrix, active.matrixWorldInverse)
    live.viewProj.set(vp.elements)
    live.viewW = st.size.width
    live.viewH = st.size.height
    live.camReady = true
    live.cameraPos = active.position.toArray() as V3
    live.cameraTarget = t.toArray() as V3
    live.heading = Math.atan2(active.position.x - t.x, active.position.z - t.z)
    if (orthoOn.current) {
      live.metersPerPx = orthoInfo.current.h / st.size.height
      live.draft = 1
    } else {
      const d = active.position.distanceTo(t)
      live.metersPerPx = (2 * d * halfTan(cam.fov)) / st.size.height
    }
    live.fogScale = Math.min(1 - live.draft, smooth(3, 22, cam.fov))
    live.ortho = orthoOn.current
  })

  return (
    <>
      <PerspectiveCamera ref={persp} makeDefault fov={36} near={0.4} far={7000} position={def.intro.pos} />
      <CameraControls ref={controls} makeDefault smoothTime={0.35} draggingSmoothTime={0.12} />
    </>
  )
}
