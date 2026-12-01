import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type * as CANNON from 'cannon-es'
import { live, MAX_DSI, useStore } from '../state/store'
import { DECK_D, DECK_SOFFIT, DECK_W, MID, N_SEG, PIER_K, PIER_U, SKEW, SUPPORTS } from './dims'
import { DECK_Y, deckRegistry } from './Bridge'
import { softSprite } from './materials'
import { prefersReducedMotion } from '../hooks'

const CUTS = [PIER_K, MID - 5, MID + 2, MID + 8, PIER_U]
const SIM_SECONDS = 7
const DEBRIS = 150
const DUST = 36

type Piece = { body: CANNON.Body; chunks: number[]; center: number; hinge: CANNON.HingeConstraint | null; impacted: boolean }
type Sim = { world: CANNON.World; pieces: Piece[]; t: number; C: typeof CANNON }
type Bit = { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; s: number; alive: boolean }
type Puff = { p: THREE.Vector3; age: number; s: number; alive: boolean }

function restMatrices() {
  const m = new THREE.Matrix4()
  for (const mesh of deckRegistry.meshes) {
    for (let i = 0; i < N_SEG; i++) mesh.setMatrixAt(i, m.makeTranslation(deckRegistry.rest[i], DECK_Y, 0))
    mesh.instanceMatrix.needsUpdate = true
  }
}

function build(C: typeof CANNON): Sim {
  const world = new C.World({ gravity: new C.Vec3(0, -9.82, 0) })
  world.allowSleep = true
  world.defaultContactMaterial.friction = 0.45
  world.defaultContactMaterial.restitution = 0.04
  const ground = new C.Body({ type: C.Body.STATIC, shape: new C.Plane() })
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
  world.addBody(ground)
  const skew = new C.Quaternion().setFromEuler(0, SKEW, 0)
  const pierH = DECK_SOFFIT - 0.6
  const pierBodies = [PIER_K, PIER_U].map((x) => {
    const b = new C.Body({ type: C.Body.STATIC, shape: new C.Box(new C.Vec3(0.5, pierH / 2 + 0.3, 2.6)) })
    b.position.set(x, (pierH + 0.6) / 2, 0)
    b.quaternion.copy(skew)
    world.addBody(b)
    return b
  })
  for (const [a, b] of [
    [SUPPORTS[0], PIER_K - 0.05],
    [PIER_U + 0.05, SUPPORTS[3]],
  ]) {
    const len = b - a
    const body = new C.Body({ type: C.Body.STATIC, shape: new C.Box(new C.Vec3(len / 2, DECK_D / 2, DECK_W / 2)) })
    body.position.set((a + b) / 2, DECK_Y, 0)
    world.addBody(body)
  }
  const pieces: Piece[] = []
  for (let k = 0; k < CUTS.length - 1; k++) {
    const a = CUTS[k]
    const b = CUTS[k + 1]
    const chunks: number[] = []
    for (let i = 0; i < N_SEG; i++) if (deckRegistry.rest[i] > a && deckRegistry.rest[i] < b) chunks.push(i)
    const len = b - a
    const center = (a + b) / 2
    const body = new C.Body({ mass: len * 1.2, shape: new C.Box(new C.Vec3(len / 2 - 0.02, DECK_D / 2, DECK_W / 2)) })
    body.position.set(center, DECK_Y, 0)
    body.linearDamping = 0.02
    body.angularDamping = 0.08
    world.addBody(body)
    let hinge: CANNON.HingeConstraint | null = null
    if (k === 0 || k === CUTS.length - 2) {
      const end = k === 0 ? a : b
      const pier = pierBodies[k === 0 ? 0 : 1]
      hinge = new C.HingeConstraint(body, pier, {
        pivotA: new C.Vec3(end - center, -DECK_D / 2, 0),
        axisA: new C.Vec3(0, 0, 1),
        pivotB: new C.Vec3(0, pierH / 2 + 0.3, 0),
        axisB: new C.Vec3(-Math.sin(SKEW), 0, Math.cos(SKEW)).unit(),
        maxForce: 1e6,
      })
      world.addConstraint(hinge)
      body.angularVelocity.set(0, 0, k === 0 ? -0.25 : 0.25)
    } else {
      body.velocity.set(0, -0.8, 0)
      body.angularVelocity.set((Math.random() - 0.5) * 0.3, 0, (k === 1 ? -1 : 1) * 0.35)
    }
    pieces.push({ body, chunks, center, hinge, impacted: false })
  }
  return { world, pieces, t: 0, C }
}

function apply(sim: Sim) {
  const m = new THREE.Matrix4()
  const off = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const p = new THREE.Vector3()
  for (const piece of sim.pieces) {
    const b = piece.body
    q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w)
    p.set(b.position.x, b.position.y, b.position.z)
    m.compose(p, q, new THREE.Vector3(1, 1, 1))
    for (const i of piece.chunks) {
      off.makeTranslation(deckRegistry.rest[i] - piece.center, 0, 0)
      const final = m.clone().multiply(off)
      for (const mesh of deckRegistry.meshes) mesh.setMatrixAt(i, final)
    }
  }
  for (const mesh of deckRegistry.meshes) mesh.instanceMatrix.needsUpdate = true
}

function step(sim: Sim, dt: number, onImpact: (p: THREE.Vector3) => void) {
  sim.world.step(1 / 90, dt, 6)
  sim.t += dt
  for (const piece of sim.pieces) {
    if (piece.hinge) {
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(piece.body.quaternion.x, piece.body.quaternion.y, piece.body.quaternion.z, piece.body.quaternion.w))
      if (Math.abs(e.z) > 0.42 || sim.t > 1.6) {
        sim.world.removeConstraint(piece.hinge)
        piece.hinge = null
      }
    }
    if (!piece.impacted && piece.body.position.y < 1.6) {
      piece.impacted = true
      onImpact(new THREE.Vector3(piece.body.position.x, 0.4, piece.body.position.z))
    }
  }
}

export function Collapse() {
  const run = useStore((s) => s.collapseRun)
  const dsi = useStore((s) => s.dsi)
  const phase = useStore((s) => s.collapsePhase)
  const reduced = useRef(false)
  const sim = useRef<Sim | null>(null)
  const debris = useRef<THREE.InstancedMesh>(null)
  const dust = useRef<THREE.InstancedMesh>(null)
  const dustMat = useRef<THREE.MeshBasicMaterial>(null)
  const bits = useMemo<Bit[]>(() => Array.from({ length: DEBRIS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 1, alive: false })), [])
  const puffs = useMemo<Puff[]>(() => Array.from({ length: DUST }, () => ({ p: new THREE.Vector3(), age: 99, s: 1, alive: false })), [])
  const atEnd = dsi >= MAX_DSI - 1e-9

  useEffect(() => {
    reduced.current = prefersReducedMotion()
  }, [])

  useEffect(() => {
    if (dsi > 0.85) void import('cannon-es')
  }, [dsi])

  useEffect(() => {
    if (atEnd) return
    sim.current = null
    bits.forEach((b) => (b.alive = false))
    puffs.forEach((p) => (p.alive = false))
    if (deckRegistry.meshes.length) restMatrices()
    if (useStore.getState().collapsePhase !== 'idle') useStore.getState().setCollapsePhase('idle')
  }, [atEnd, bits, puffs])

  useEffect(() => {
    if (!useStore.getState().dsi || useStore.getState().dsi < MAX_DSI - 1e-9 || run === 0) {
      sim.current = null
      bits.forEach((b) => (b.alive = false))
      puffs.forEach((p) => (p.alive = false))
      if (deckRegistry.meshes.length) restMatrices()
      if (useStore.getState().collapsePhase !== 'idle') useStore.getState().setCollapsePhase('idle')
      return
    }
    let cancelled = false
    const timer = window.setTimeout(
      () => {
        import('cannon-es').then((C) => {
          if (cancelled) return
          restMatrices()
          const s = build(C)
          sim.current = s
          const spawn = (x: number, n: number) => {
            let k = 0
            for (const b of bits) {
              if (b.alive || k >= n) continue
              k++
              b.alive = true
              b.p.set(x + (Math.random() - 0.5) * 0.6, DECK_Y + (Math.random() - 0.5) * DECK_D, (Math.random() - 0.5) * DECK_W)
              b.v.set((Math.random() - 0.5) * 4, Math.random() * 2.5, (Math.random() - 0.5) * 4)
              b.w.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)
              b.s = 0.12 + Math.random() * 0.32
            }
          }
          CUTS.forEach((x) => spawn(x, DEBRIS / CUTS.length))
          useStore.getState().setCollapsePhase('falling')
          if (reduced.current) {
            for (let i = 0; i < SIM_SECONDS * 60; i++) step(s, 1 / 60, () => undefined)
            apply(s)
            bits.forEach((b) => (b.alive = false))
            useStore.getState().setCollapsePhase('settled')
            sim.current = null
          }
        })
      },
      reduced.current ? 0 : 450,
    )
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [run, bits, puffs])

  useEffect(() => {
    if (phase === 'idle' && !sim.current && deckRegistry.meshes.length) restMatrices()
  }, [phase])

  const m = useMemo(() => new THREE.Matrix4(), [])
  useFrame((st, dtRaw) => {
    const s = sim.current
    const dt = Math.min(dtRaw, 1 / 30) * (useStore.getState().slowmo ? 0.25 : 1)
    if (s) {
      step(s, dt, (p) => {
        live.shake = Math.min(1.2, live.shake + 0.7)
        let n = 0
        for (const puff of puffs) {
          if (puff.alive || n >= 5) continue
          n++
          puff.alive = true
          puff.age = 0
          puff.s = 3.5 + Math.random() * 4
          puff.p.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 1.5, (Math.random() - 0.5) * 8))
        }
      })
      apply(s)
      if (s.t > SIM_SECONDS) {
        useStore.getState().setCollapsePhase('settled')
        sim.current = null
      }
    }
    if (debris.current) {
      bits.forEach((b, i) => {
        if (b.alive) {
          b.v.y -= 9.82 * dt
          b.p.addScaledVector(b.v, dt)
          if (b.p.y < b.s * 0.5) {
            b.p.y = b.s * 0.5
            b.v.multiplyScalar(0.35)
            b.v.y = Math.abs(b.v.y) * 0.3
            b.w.multiplyScalar(0.6)
          }
          b.r.x += b.w.x * dt
          b.r.y += b.w.y * dt
          b.r.z += b.w.z * dt
          m.compose(b.p, new THREE.Quaternion().setFromEuler(b.r), new THREE.Vector3(b.s, b.s, b.s))
        } else m.makeScale(0, 0, 0)
        debris.current!.setMatrixAt(i, m)
      })
      debris.current.instanceMatrix.needsUpdate = true
    }
    if (dust.current) {
      puffs.forEach((p, i) => {
        if (p.alive) {
          p.age += dt
          if (p.age > 6) p.alive = false
          const k = 1 + p.age * 0.9
          p.p.y += dt * 0.6
          m.compose(p.p, st.camera.quaternion, new THREE.Vector3(p.s * k, p.s * k * 0.7, 1))
        } else m.makeScale(0, 0, 0)
        dust.current!.setMatrixAt(i, m)
      })
      dust.current.instanceMatrix.needsUpdate = true
      if (dustMat.current) {
        const oldest = Math.min(...puffs.filter((p) => p.alive).map((p) => p.age), 99)
        dustMat.current.opacity = oldest < 99 ? Math.max(0, 0.3 - oldest * 0.05) : 0
      }
    }
    live.shake = Math.max(0, live.shake - dt * 1.6)
  })

  return (
    <group>
      <instancedMesh ref={debris} args={[undefined, undefined, DEBRIS]} castShadow frustumCulled={false}>
        <dodecahedronGeometry args={[0.6, 0]} />
        <meshStandardMaterial color="#9b968d" roughness={1} flatShading />
      </instancedMesh>
      <instancedMesh ref={dust} args={[undefined, undefined, DUST]} frustumCulled={false} renderOrder={3}>
        <planeGeometry />
        <meshBasicMaterial ref={dustMat} map={softSprite()} color="#8f877a" transparent depthWrite={false} opacity={0} />
      </instancedMesh>
    </group>
  )
}
