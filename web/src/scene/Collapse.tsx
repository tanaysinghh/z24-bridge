import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type * as CANNON from 'cannon-es'
import { atEndOfService, live, useStore } from '../state/store'
import type { Quality } from '../state/store'
import { collapseRegistry, deckRegistry, restMatrices, trafficRegistry, waterFx } from './registry'
import { softSprite } from './materials'
import { prefersReducedMotion } from '../hooks'
import { collapseTimeScale, seqClock } from '../state/seq'

export type CollapseCfg = {
  cuts: number[]
  piers: [number, number]
  pierTop: number
  pierHalf: [number, number]
  pierBase: number
  skew: number
  statics: [number, number][]
  deckD: number
  deckW: number
  groundY: number
  water: boolean
  impactY: number
  debris: number
  scale: number
  simSeconds: number
}

type Piece = { body: CANNON.Body; chunks: number[]; center: number; hinge: CANNON.HingeConstraint | null; impacted: boolean; x0: number; x1: number }
type Sim = { world: CANNON.World; pieces: Piece[]; t: number; C: typeof CANNON }
type Bit = { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; s: number; alive: boolean; wet: number }
type Puff = { p: THREE.Vector3; v: THREE.Vector3; age: number; s: number; alive: boolean; life: number }

const DUST = 40
const SPLASH = 160

function build(C: typeof CANNON, cfg: CollapseCfg): Sim {
  const world = new C.World({ gravity: new C.Vec3(0, -9.82, 0) })
  world.allowSleep = true
  world.defaultContactMaterial.friction = 0.45
  world.defaultContactMaterial.restitution = 0.04
  const ground = new C.Body({ type: C.Body.STATIC, shape: new C.Plane() })
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
  ground.position.set(0, cfg.groundY, 0)
  world.addBody(ground)
  const skew = new C.Quaternion().setFromEuler(0, cfg.skew, 0)
  const pierH = cfg.pierTop - cfg.pierBase
  const pierBodies = cfg.piers.map((x) => {
    const b = new C.Body({ type: C.Body.STATIC, shape: new C.Box(new C.Vec3(cfg.pierHalf[0], pierH / 2, cfg.pierHalf[1])) })
    b.position.set(x, cfg.pierBase + pierH / 2, 0)
    b.quaternion.copy(skew)
    world.addBody(b)
    return b
  })
  for (const [a, b] of cfg.statics) {
    const len = b - a
    const body = new C.Body({ type: C.Body.STATIC, shape: new C.Box(new C.Vec3(len / 2, cfg.deckD / 2, cfg.deckW / 2)) })
    body.position.set((a + b) / 2, deckRegistry.y, 0)
    world.addBody(body)
  }
  for (const o of trafficRegistry.obstacles) {
    const body = new C.Body({ type: C.Body.STATIC, shape: new C.Box(new C.Vec3(o.w / 2, o.h / 2, o.l / 2)) })
    body.position.set(o.x, cfg.groundY + o.h / 2, o.z)
    body.quaternion.setFromEuler(0, o.yaw, 0)
    world.addBody(body)
  }
  const pieces: Piece[] = []
  const cuts = cfg.cuts
  for (let k = 0; k < cuts.length - 1; k++) {
    const a = cuts[k]
    const b = cuts[k + 1]
    const chunks: number[] = []
    for (let i = 0; i < deckRegistry.rest.length; i++) if (deckRegistry.rest[i] > a && deckRegistry.rest[i] < b) chunks.push(i)
    const len = b - a
    const center = (a + b) / 2
    const body = new C.Body({ mass: len * 1.2, shape: new C.Box(new C.Vec3(len / 2 - 0.02, cfg.deckD / 2, cfg.deckW / 2)) })
    body.position.set(center, deckRegistry.y, 0)
    body.linearDamping = 0.02
    body.angularDamping = 0.08
    world.addBody(body)
    let hinge: CANNON.HingeConstraint | null = null
    if (k === 0 || k === cuts.length - 2) {
      const end = k === 0 ? a : b
      const pier = pierBodies[k === 0 ? 0 : 1]
      hinge = new C.HingeConstraint(body, pier, {
        pivotA: new C.Vec3(end - center, -cfg.deckD / 2, 0),
        axisA: new C.Vec3(0, 0, 1),
        pivotB: new C.Vec3(0, pierH / 2, 0),
        axisB: new C.Vec3(-Math.sin(cfg.skew), 0, Math.cos(cfg.skew)).unit(),
        maxForce: 1e7,
      })
      world.addConstraint(hinge)
      body.angularVelocity.set(0, 0, (k === 0 ? -0.25 : 0.25) / Math.sqrt(cfg.scale))
    } else {
      body.velocity.set(0, -0.8, 0)
      body.angularVelocity.set((Math.random() - 0.5) * 0.3 / cfg.scale, 0, ((k === 1 ? -1 : 1) * 0.35) / Math.sqrt(cfg.scale))
    }
    pieces.push({ body, chunks, center, hinge, impacted: false, x0: a, x1: b })
  }
  return { world, pieces, t: 0, C }
}

const tmpM = new THREE.Matrix4()
const tmpOff = new THREE.Matrix4()
const tmpQ = new THREE.Quaternion()
const tmpP = new THREE.Vector3()
const ONE = new THREE.Vector3(1, 1, 1)

function apply(sim: Sim) {
  collapseRegistry.pieces = sim.pieces.map((piece) => {
    const b = piece.body
    tmpQ.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w)
    tmpP.set(b.position.x, b.position.y, b.position.z)
    const m = new THREE.Matrix4().compose(tmpP, tmpQ, ONE)
    for (const i of piece.chunks) {
      tmpOff.makeTranslation(deckRegistry.rest[i] - piece.center, 0, 0)
      tmpM.multiplyMatrices(m, tmpOff)
      for (const mesh of deckRegistry.meshes) mesh.setMatrixAt(i, tmpM)
    }
    const m0inv = new THREE.Matrix4().makeTranslation(piece.center, deckRegistry.y, 0).invert()
    return { x0: piece.x0, x1: piece.x1, m, m0inv }
  })
  for (const mesh of deckRegistry.meshes) mesh.instanceMatrix.needsUpdate = true
}

function step(sim: Sim, cfg: CollapseCfg, dt: number, onImpact: (p: THREE.Vector3, len: number) => void) {
  sim.world.step(1 / 90, dt, 8)
  sim.t += dt
  for (const piece of sim.pieces) {
    const b = piece.body
    if (piece.hinge) {
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w))
      if (Math.abs(e.z) > 0.42 || sim.t > 1.6 * Math.sqrt(cfg.scale)) {
        sim.world.removeConstraint(piece.hinge)
        piece.hinge = null
      }
    }
    if (cfg.water && b.position.y < 0) {
      const k = Math.exp(-dt * 2.2)
      b.velocity.scale(k, b.velocity)
      b.angularVelocity.scale(Math.exp(-dt * 1.6), b.angularVelocity)
      b.applyForce(new sim.C.Vec3(0, b.mass * 9.82 * 0.55, 0), b.position)
    }
    if (!piece.impacted && b.position.y - cfg.deckD < cfg.impactY) {
      piece.impacted = true
      onImpact(new THREE.Vector3(b.position.x, cfg.water ? 0 : cfg.groundY + 0.4, b.position.z), piece.x1 - piece.x0)
    }
  }
}

export function Collapse({ cfg, quality }: { cfg: CollapseCfg; quality: Quality }) {
  const run = useStore((s) => s.collapseRun)
  const instant = useStore((s) => s.collapseInstant)
  const dsi = useStore((s) => s.dsi)
  const phase = useStore((s) => s.collapsePhase)
  const reduced = useRef(prefersReducedMotion())
  const sim = useRef<Sim | null>(null)
  const debris = useRef<THREE.InstancedMesh>(null)
  const dust = useRef<THREE.InstancedMesh>(null)
  const dustMat = useRef<THREE.MeshBasicMaterial>(null)
  const splash = useRef<THREE.InstancedMesh>(null)
  const splashMat = useRef<THREE.MeshBasicMaterial>(null)
  const nDebris = quality === 'low' ? Math.round(cfg.debris * 0.45) : cfg.debris
  const nSplash = quality === 'low' ? 60 : quality === 'medium' ? 110 : SPLASH
  const bits = useMemo<Bit[]>(() => Array.from({ length: cfg.debris }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1, alive: false, wet: -1 })), [cfg.debris])
  const puffs = useMemo<Puff[]>(() => Array.from({ length: DUST }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 99, s: 1, alive: false, life: 6 })), [])
  const drops = useMemo<Puff[]>(() => Array.from({ length: SPLASH }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 99, s: 1, alive: false, life: 2 })), [])
  const atEnd = atEndOfService(dsi)
  const firstRun = useRef(true)

  const clearFx = () => {
    sim.current = null
    collapseRegistry.active = false
    collapseRegistry.pieces = []
    bits.forEach((b) => (b.alive = false))
    puffs.forEach((p) => (p.alive = false))
    drops.forEach((p) => (p.alive = false))
    waterFx.clear()
  }

  useEffect(() => {
    if (dsi > 0.85) void import('cannon-es')
  }, [dsi])

  useEffect(() => {
    const onWarm = () => void import('cannon-es')
    window.addEventListener('vd:prewarm', onWarm)
    return () => window.removeEventListener('vd:prewarm', onWarm)
  }, [])

  useEffect(() => {
    if (atEnd) return
    clearFx()
    if (deckRegistry.meshes.length) restMatrices()
    if (useStore.getState().collapsePhase !== 'idle') useStore.getState().setCollapsePhase('idle')
  }, [atEnd])

  const finishOffline = (s: Sim) => {
    for (let i = 0; i < cfg.simSeconds * 60; i++) step(s, cfg, 1 / 60, () => undefined)
    apply(s)
    bits.forEach((b) => (b.alive = false))
    for (const p of [...puffs, ...drops]) p.alive = false
    collapseRegistry.active = true
    sim.current = null
    useStore.getState().setCollapsePhase('settled')
  }

  useEffect(() => {
    const first = firstRun.current
    firstRun.current = false
    if (!atEndOfService(useStore.getState().dsi) || run === 0) {
      clearFx()
      if (deckRegistry.meshes.length) restMatrices()
      if (useStore.getState().collapsePhase !== 'idle') useStore.getState().setCollapsePhase('idle')
      return
    }
    let cancelled = false
    const offline = reduced.current || first || seqClock.instantCollapse
    seqClock.instantCollapse = false
    const timer = window.setTimeout(
      () => {
        import('cannon-es').then((C) => {
          if (cancelled) return
          clearFx()
          restMatrices()
          const s = build(C, cfg)
          sim.current = s
          collapseRegistry.active = true
          apply(s)
          const spawn = (x: number, n: number) => {
            let k = 0
            for (const b of bits) {
              if (b.alive || k >= n) continue
              k++
              b.alive = true
              b.wet = -1
              b.p.set(x + (Math.random() - 0.5) * 0.6 * cfg.scale, deckRegistry.y + (Math.random() - 0.5) * cfg.deckD, (Math.random() - 0.5) * cfg.deckW)
              b.v.set((Math.random() - 0.5) * 4, Math.random() * 2.5, (Math.random() - 0.5) * 4)
              b.w.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)
              b.s = (0.12 + Math.random() * 0.32) * Math.sqrt(cfg.scale)
            }
          }
          cfg.cuts.forEach((x) => spawn(x, Math.floor(nDebris / cfg.cuts.length)))
          useStore.getState().setCollapsePhase('falling')
          if (offline) finishOffline(s)
        })
      },
      offline ? 0 : seqClock.phase === 'collapse' ? 120 : 450,
    )
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [run])

  useEffect(() => {
    if (!instant || !sim.current) return
    finishOffline(sim.current)
  }, [instant])

  useEffect(() => {
    if (phase === 'idle' && !sim.current && deckRegistry.meshes.length && !atEndOfService(useStore.getState().dsi)) restMatrices()
  }, [phase])

  useEffect(() => () => clearFx(), [])

  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const sc = useMemo(() => new THREE.Vector3(), [])
  useFrame((st, dtRaw) => {
    const s = sim.current
    const dt = Math.min(dtRaw, 1 / 30) * (useStore.getState().slowmo ? 0.25 : 1) * collapseTimeScale()
    const spray = (p: THREE.Vector3, len: number) => {
      let n = 0
      const want = Math.round(nSplash * Math.min(1, len / (30 * cfg.scale)) * 0.9) + 10
      for (const d of drops) {
        if (d.alive || n >= want) continue
        n++
        d.alive = true
        d.age = 0
        d.life = 1.6 + Math.random() * 1.4
        const along = (Math.random() - 0.5) * len
        d.p.set(p.x + along, 0.2, (Math.random() - 0.5) * cfg.deckW * 1.4)
        const up = 9 + Math.random() * 14
        d.v.set((Math.random() - 0.5) * 6, up, (Math.random() - 0.5) * 8)
        d.s = 1.4 + Math.random() * 3.4
      }
      for (let i = 0; i < 3; i++) waterFx.addRipple(p.x + (i - 1) * len * 0.3, p.z, 1)
    }
    if (s) {
      step(s, cfg, dt, (p, len) => {
        live.shake = Math.min(1.2, live.shake + 0.7)
        if (cfg.water) spray(p, len)
        let n = 0
        for (const puff of puffs) {
          if (puff.alive || n >= (cfg.water ? 4 : 5)) continue
          n++
          puff.alive = true
          puff.age = 0
          puff.life = 6
          puff.s = (3.5 + Math.random() * 4) * (cfg.water ? 2.4 : 1)
          puff.p.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * 8 * cfg.scale * 0.5, Math.random() * 1.5, (Math.random() - 0.5) * 8))
        }
      })
      apply(s)
      if (s.t > cfg.simSeconds) {
        useStore.getState().setCollapsePhase('settled')
        sim.current = null
      }
    }
    if (debris.current) {
      bits.forEach((b, i) => {
        if (b.alive && i < nDebris) {
          if (cfg.water && b.p.y < 0) {
            if (b.wet < 0) {
              b.wet = 0
              b.v.multiplyScalar(0.25)
            }
            b.wet += dt
            const sink = Math.max(0, b.wet - 2.5) * 0.25
            const bob = Math.sin(st.clock.elapsedTime * 1.3 + i) * 0.12
            b.v.multiplyScalar(Math.exp(-dt * 2.5))
            b.p.x += b.v.x * dt
            b.p.z += b.v.z * dt
            b.p.y = THREE.MathUtils.damp(b.p.y, -0.15 + bob - sink, 3, dt)
            b.w.multiplyScalar(Math.exp(-dt * 1.5))
            if (b.p.y < -6) b.alive = false
          } else {
            b.v.y -= 9.82 * dt
            b.p.addScaledVector(b.v, dt)
            const floor = cfg.water ? -99 : cfg.groundY
            if (b.p.y < floor + b.s * 0.5) {
              b.p.y = floor + b.s * 0.5
              b.v.multiplyScalar(0.35)
              b.v.y = Math.abs(b.v.y) * 0.3
              b.w.multiplyScalar(0.6)
            }
          }
          b.r.x += b.w.x * dt
          b.r.y += b.w.y * dt
          b.r.z += b.w.z * dt
          m.compose(b.p, q.setFromEuler(b.r), sc.set(b.s, b.s, b.s))
        } else m.makeScale(0, 0, 0)
        debris.current!.setMatrixAt(i, m)
      })
      debris.current.instanceMatrix.needsUpdate = true
    }
    if (dust.current) {
      let oldest = 99
      puffs.forEach((p, i) => {
        if (p.alive) {
          p.age += dt
          if (p.age > p.life) p.alive = false
          oldest = Math.min(oldest, p.age)
          const k = 1 + p.age * 0.9
          p.p.y += dt * (cfg.water ? 1.4 : 0.6)
          m.compose(p.p, st.camera.quaternion, sc.set(p.s * k, p.s * k * 0.7, 1))
        } else m.makeScale(0, 0, 0)
        dust.current!.setMatrixAt(i, m)
      })
      dust.current.instanceMatrix.needsUpdate = true
      if (dustMat.current) dustMat.current.opacity = oldest < 99 ? Math.max(0, (cfg.water ? 0.42 : 0.3) - oldest * 0.05) : 0
    }
    if (splash.current) {
      let any = false
      drops.forEach((d, i) => {
        if (d.alive && i < nSplash) {
          d.age += dt
          if (d.age > d.life) d.alive = false
          d.v.y -= 9.82 * dt
          d.p.addScaledVector(d.v, dt)
          if (d.p.y < -0.5) d.alive = false
          const k = 1 + d.age * 1.6
          any = true
          m.compose(d.p, st.camera.quaternion, sc.set(d.s * k, d.s * k, 1))
        } else m.makeScale(0, 0, 0)
        splash.current!.setMatrixAt(i, m)
      })
      splash.current.instanceMatrix.needsUpdate = true
      if (splashMat.current) splashMat.current.opacity = any ? 0.62 : 0
    }
    live.shake = Math.max(0, live.shake - dt * 1.6)
  })

  return (
    <group>
      <instancedMesh ref={debris} args={[undefined, undefined, cfg.debris]} castShadow frustumCulled={false}>
        <dodecahedronGeometry args={[0.6, 0]} />
        <meshStandardMaterial color="#9b968d" roughness={1} flatShading />
      </instancedMesh>
      <instancedMesh ref={dust} args={[undefined, undefined, DUST]} frustumCulled={false} renderOrder={3} raycast={() => null}>
        <planeGeometry />
        <meshBasicMaterial ref={dustMat} map={softSprite()} color={cfg.water ? '#d9e2ea' : '#8f877a'} transparent depthWrite={false} opacity={0} />
      </instancedMesh>
      <instancedMesh ref={splash} args={[undefined, undefined, SPLASH]} frustumCulled={false} renderOrder={4} raycast={() => null} visible={cfg.water}>
        <planeGeometry />
        <meshBasicMaterial ref={splashMat} map={softSprite()} color="#f1f6fa" transparent depthWrite={false} opacity={0} />
      </instancedMesh>
    </group>
  )
}
