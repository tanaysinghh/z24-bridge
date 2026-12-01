import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import { live, useStore } from '../state/store'
import type { V3 } from '../state/store'
import { sceneDef } from './defs'
import type { OverlayGeom, SceneDef } from './defs'
import { dispAt } from './materials'
import { assess, assessTruth, elementName, STATUS_HEX, STATUS_LABEL } from '../overlay/mapping'
import type { ElementResult, Status } from '../overlay/mapping'
import { clearLabels, setLabels } from './labels'
import type { LabelSpec } from './labels'
import { seqClock, seqElapsed, TIMING } from '../state/seq'

type Seg = [V3, V3]
type Drawn = { id: string; status: Status; segs: Seg[]; dashed: boolean; width: number; x0: number; ghost: boolean }

function boxSegs(g: OverlayGeom, pad: number): Seg[] {
  const cx = (g.x0 + g.x1) / 2
  const hx = (g.x1 - g.x0) / 2 + pad
  const c = Math.cos(g.rotY ?? 0)
  const s = Math.sin(g.rotY ?? 0)
  const p = (x: number, y: number, z: number): V3 => [cx + x * c + z * s, y, -x * s + z * c]
  const hz = g.hz + pad
  const y0 = g.y0 - pad
  const y1 = g.y1 + pad
  const corners = [
    [-hx, -hz],
    [hx, -hz],
    [hx, hz],
    [-hx, hz],
  ]
  const out: Seg[] = []
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i]
    const [bx, bz] = corners[(i + 1) % 4]
    out.push([p(ax, y0, az), p(bx, y0, bz)], [p(ax, y1, az), p(bx, y1, bz)], [p(ax, y0, az), p(ax, y1, az)])
  }
  return out
}

function hatchSegs(g: OverlayGeom, pad: number, k: number): Seg[] {
  const cx = (g.x0 + g.x1) / 2
  const hx = (g.x1 - g.x0) / 2 + pad
  const c = Math.cos(g.rotY ?? 0)
  const s = Math.sin(g.rotY ?? 0)
  const out: Seg[] = []
  const h = g.y1 - g.y0
  const n = Math.max(3, Math.min(9, Math.round(h / (1.2 * k))))
  for (const side of [-1, 1]) {
    const z = side * (g.hz + pad)
    for (let i = 1; i < n; i++) {
      const y = g.y0 + (h * i) / n
      const a: V3 = [cx - hx * c + z * s, y - h / n, hx * s + z * c]
      const b: V3 = [cx + hx * c + z * s, y, -hx * s + z * c]
      out.push([a, b])
    }
  }
  return out
}

function deckSegs(g: OverlayGeom, k: number, offY: number, offZ: number): Seg[] {
  const n = Math.max(8, Math.round((g.x1 - g.x0) / (1.2 * k)))
  const out: Seg[] = []
  for (const side of g.kind === 'web' ? [-1, 1] : [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const xa = g.x0 + ((g.x1 - g.x0) * i) / n
      const xb = g.x0 + ((g.x1 - g.x0) * (i + 1)) / n
      out.push([
        [xa, g.y0 + dispAt(xa) + offY, side * (g.hz + offZ)],
        [xb, g.y0 + dispAt(xb) + offY, side * (g.hz + offZ)],
      ])
    }
  }
  if (g.kind === 'deck') for (const x of [g.x0, g.x1]) for (const side of [-1, 1]) out.push([[x, g.y0 + dispAt(x) + offY - 0.6 * k, side * (g.hz + offZ)], [x, g.y0 + dispAt(x) + offY + 0.6 * k, side * (g.hz + offZ)]])
  return out
}

function draw(def: SceneDef, results: ElementResult[], ghost: boolean, clean: boolean): Drawn[] {
  const k = def.widthK
  const out: Drawn[] = []
  for (const g of def.overlay) {
    const r = results.find((x) => x.id === g.id)
    if (!r || (clean && r.status === 'sound' && g.kind !== 'deck')) continue
    const status = r.status
    const pad = (ghost ? 0.45 : 0.15) * k
    const width = ghost ? 1.6 : status === 'critical' ? 3.4 : status === 'warning' ? 3 : 2
    const dashed = ghost || status === 'warning'
    if (g.kind === 'box') {
      out.push({ id: g.id, status, segs: boxSegs(g, pad), dashed, width, x0: g.x0, ghost })
      if (status === 'critical' && !ghost) out.push({ id: `${g.id}-h`, status, segs: hatchSegs(g, pad, k), dashed: false, width: 1.4, x0: g.x0, ghost })
    } else {
      const offY = ghost ? 0.9 * k : 0
      out.push({ id: g.id, status, segs: deckSegs(g, k, offY, ghost ? 0.4 * k : 0), dashed, width, x0: g.x0, ghost })
      if (status === 'critical' && !ghost) out.push({ id: `${g.id}-d`, status, segs: deckSegs(g, k, 0.45 * k, 0), dashed: false, width: 2, x0: g.x0, ghost })
    }
  }
  return out
}

function labelPos(g: OverlayGeom, k: number): V3 {
  const cx = (g.x0 + g.x1) / 2
  if (g.kind === 'box') return [cx, g.y1 + 1.2 * k, 0]
  if (g.kind === 'web') return [cx + 4 * k, g.y0 + dispAt(cx + 4 * k) - 1.4 * k, 0]
  return [cx, g.y0 + dispAt(cx) + 1.6 * k, 0]
}

function Lines({ d }: { d: Drawn }) {
  const ref = useRef<{ material: THREE.Material & { opacity: number } } | null>(null)
  const pts = useMemo(() => d.segs.flat(), [d.segs])
  useFrame(() => {
    const m = ref.current?.material
    if (!m) return
    const reveal = THREE.MathUtils.clamp((live.sweepX - d.x0) / 6, 0, 1)
    m.opacity = live.overlayAlpha * reveal * (d.ghost ? 0.7 : 0.95)
  })
  return <Line ref={ref as never} points={pts} segments color={d.ghost ? '#9fe8cc' : STATUS_HEX[d.status]} lineWidth={d.width} dashed={d.dashed} dashSize={d.ghost ? 0.5 : 1.1} gapSize={d.ghost ? 0.5 : 0.7} transparent opacity={0} depthTest={false} renderOrder={12} />
}

function Scanner({ def }: { def: SceneDef }) {
  const ref = useRef<THREE.Mesh>(null)
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: { uA: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vUv; uniform float uA; void main(){ float edge = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.75, vUv.x); float line = smoothstep(0.86, 0.995, vUv.x); gl_FragColor = vec4(vec3(0.36, 0.78, 0.9), (0.16 * edge + 0.7 * line) * uA * (0.55 + 0.45 * vUv.y)); }',
      }),
    [],
  )
  const k = def.widthK
  const h = def.deckTop + 4 * k
  useFrame(() => {
    if (!ref.current) return
    const on = seqClock.phase === 'overlay' && live.sweepX < def.supports[3] + 20 * k
    ref.current.visible = on
    if (!on) return
    ref.current.position.set(live.sweepX - 3 * k, h / 2 - (def.id === 'crossing' ? 6 : 0.5), 0)
    mat.uniforms.uA.value = live.overlayAlpha
  })
  return (
    <mesh ref={ref} material={mat} rotation={[0, 0, 0]} renderOrder={13} visible={false} raycast={() => null}>
      <boxGeometry args={[6 * k, h + (def.id === 'crossing' ? 12 : 1), def.deckW + 6 * k]} />
    </mesh>
  )
}

export function DiagnosticOverlay() {
  const prediction = useStore((s) => s.prediction)
  const overlay = useStore((s) => s.overlay)
  const scene = useStore((s) => s.scene)
  const detail = useStore((s) => s.detail)
  const ghost = useStore((s) => s.ghost)
  const def = sceneDef(scene)
  const results = useMemo(() => (prediction ? assess(prediction.prediction.probabilities) : []), [prediction])
  const truth = useMemo(() => (prediction?.truth && ghost ? assessTruth(prediction.truth.label) : []), [prediction, ghost])
  const on = overlay !== 'off' && !!prediction
  const clean = detail === 'clean'
  const drawn = useMemo(() => (on ? [...draw(def, results, false, clean), ...(truth.length ? draw(def, truth, true, false).filter((d) => truth.find((t) => t.id === d.id)?.status !== results.find((r) => r.id === d.id)?.status) : [])] : []), [on, def, results, truth, clean])
  useEffect(() => {
    if (!on) {
      clearLabels('overlay')
      return
    }
    const k = def.widthK
    const want = (s: Status) => detail === 'technical' || s !== 'sound' || detail === 'standard'
    const specs: LabelSpec[] = []
    for (const g of def.overlay) {
      const r = results.find((x) => x.id === g.id)
      if (!r || !want(r.status)) continue
      const name = elementName(scene, r.id)
      specs.push({ id: `ov-${g.id}`, text: `${STATUS_LABEL[r.status]} · ${name}`, sub: detail === 'technical' ? `element DSI ${r.value.toFixed(2)}` : undefined, pos: labelPos(g, k), priority: r.status === 'critical' ? 40 + r.value : r.status === 'warning' ? 30 + r.value : 20, tone: r.status, group: 'overlay', reveal: g.x0 })
      const t = truth.find((x) => x.id === g.id)
      if (t && t.status !== r.status) {
        const [x, y, z] = labelPos(g, k)
        specs.push({ id: `ov-t-${g.id}`, text: `True: ${STATUS_LABEL[t.status]}`, pos: [x, y + 1.6 * k, z], priority: 19, tone: 'truth', group: 'overlay', reveal: g.x0 })
      }
    }
    setLabels('overlay', specs)
  }, [on, def, results, truth, detail, scene])
  useEffect(() => () => clearLabels('overlay'), [])
  useFrame((_, dt) => {
    const s = useStore.getState()
    const visible = s.overlay !== 'off' && !!s.prediction
    const span = def.supports[3] - def.supports[0] + 40 * def.widthK
    if (s.overlay === 'sweep' && seqClock.phase === 'overlay') {
      const t = Math.min(1, seqElapsed() / TIMING.sweep)
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
      live.sweepX = def.supports[0] - 20 * def.widthK + span * e
    } else live.sweepX = visible ? 1e9 : -1e9
    live.overlayAlpha = THREE.MathUtils.damp(live.overlayAlpha, visible ? 1 : 0, 6, dt)
  })
  return (
    <group>
      {drawn.map((d) => (
        <Lines key={`${scene}-${d.id}-${d.ghost ? 'g' : 'p'}-${d.status}`} d={d} />
      ))}
      <Scanner def={def} />
    </group>
  )
}
