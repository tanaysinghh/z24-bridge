import type { ReactNode } from 'react'
import { Grid, Html, Line } from '@react-three/drei'
import { useStore } from '../state/store'
import { ASSUMED, DECK_D, DECK_SOFFIT, DECK_TOP, DECK_W, LENGTH, MID, SPANS, SUPPORTS, TENDONS } from './dims'
import { tendonLayout, tendonY } from './Bridge'

const Z = 10
const C = '#8fd3ee'

function Tick({ x, y }: { x: number; y: number }) {
  return <Line points={[[x, y - 0.5, Z], [x, y + 0.5, Z]]} color={C} lineWidth={1.4} />
}

function Label({ position, children, tone = 'dim' }: { position: [number, number, number]; children: ReactNode; tone?: 'dim' | 'name' }) {
  return (
    <Html position={position} center zIndexRange={[5, 0]} className={`vd-dim vd-dim-${tone}`}>
      {children}
    </Html>
  )
}

function SideDims() {
  const yS = -1.4
  const yT = -3.2
  return (
    <group>
      <Line points={[[SUPPORTS[0], yS, Z], [SUPPORTS[3], yS, Z]]} color={C} lineWidth={1.2} />
      <Line points={[[SUPPORTS[0], yT, Z], [SUPPORTS[3], yT, Z]]} color={C} lineWidth={1.2} />
      {SUPPORTS.map((x) => (
        <group key={x}>
          <Tick x={x} y={yS} />
          <Line points={[[x, yS, Z], [x, 0.2, Z]]} color={C} lineWidth={0.6} dashed dashSize={0.4} gapSize={0.3} transparent opacity={0.6} />
        </group>
      ))}
      <Tick x={SUPPORTS[0]} y={yT} />
      <Tick x={SUPPORTS[3]} y={yT} />
      {SPANS.map((s, i) => (
        <Label key={i} position={[(SUPPORTS[i] + SUPPORTS[i + 1]) / 2, yS + 0.7, Z]}>
          {s.toFixed(1)} m
        </Label>
      ))}
      <Label position={[0, yT + 0.7, Z]}>{LENGTH.toFixed(1)} m overall</Label>
      <Line points={[[MID + 7, 0.05, Z], [MID + 7, DECK_SOFFIT, Z]]} color={C} lineWidth={1} />
      <Label position={[MID + 9.6, DECK_SOFFIT / 2, Z]}>{DECK_SOFFIT.toFixed(1)} m clearance · assumed</Label>
      <Label position={[SUPPORTS[0], DECK_TOP + 2.2, Z]} tone="name">
        Koppigen abutment
      </Label>
      <Label position={[SUPPORTS[1], DECK_TOP + 2.2, Z]} tone="name">
        Koppigen pier
      </Label>
      <Label position={[SUPPORTS[2], DECK_TOP + 2.2, Z]} tone="name">
        Utzenstorf pier
      </Label>
      <Label position={[SUPPORTS[3], DECK_TOP + 2.2, Z]} tone="name">
        Utzenstorf abutment
      </Label>
      <Label position={[MID, -5.2, Z]} tone="name">
        A1 motorway under the main span
      </Label>
    </group>
  )
}

function SectionDims() {
  const x = 0.4
  return (
    <group>
      <Line points={[[x, DECK_TOP + 0.9, -DECK_W / 2], [x, DECK_TOP + 0.9, DECK_W / 2]]} color={C} lineWidth={1.2} />
      <Line points={[[x, DECK_TOP + 0.6, -DECK_W / 2], [x, DECK_TOP + 1.2, -DECK_W / 2]]} color={C} lineWidth={1.2} />
      <Line points={[[x, DECK_TOP + 0.6, DECK_W / 2], [x, DECK_TOP + 1.2, DECK_W / 2]]} color={C} lineWidth={1.2} />
      <Label position={[x, DECK_TOP + 1.45, 0]}>{DECK_W.toFixed(1)} m deck · assumed</Label>
      <Line points={[[x, DECK_TOP, DECK_W / 2 + 0.9], [x, DECK_TOP - DECK_D, DECK_W / 2 + 0.9]]} color={C} lineWidth={1.2} />
      <Label position={[x, DECK_TOP - DECK_D / 2, DECK_W / 2 + 2.4]}>{DECK_D.toFixed(2)} m · assumed</Label>
      {Array.from({ length: TENDONS }, (_, i) => {
        const { side, row, col } = tendonLayout(i)
        return (
          <mesh key={i} position={[0.06, tendonY(0, row), side * (2.42 + (col ? 0.08 : -0.08))]} rotation={[0, Math.PI / 2, 0]}>
            <circleGeometry args={[0.045, 16]} />
            <meshBasicMaterial color="#8fd3ee" toneMapped={false} />
          </mesh>
        )
      })}
      <Label position={[x, DECK_SOFFIT - 1.0, 0]} tone="name">
        Box girder · {TENDONS} tendons in two webs · skew {ASSUMED.skewDeg}° assumed
      </Label>
    </group>
  )
}

function PlanDims() {
  return (
    <group>
      <Label position={[0, 1, -26]} tone="name">
        A1 motorway
      </Label>
      {SPANS.map((s, i) => (
        <Label key={i} position={[(SUPPORTS[i] + SUPPORTS[i + 1]) / 2, DECK_TOP + 1, 7.5]}>
          {s.toFixed(0)} m
        </Label>
      ))}
    </group>
  )
}

export function Annotations() {
  const view = useStore((s) => s.view)
  const blueprint = useStore((s) => s.blueprint)
  const collapse = useStore((s) => s.collapsePhase)
  const calm = collapse === 'idle'
  return (
    <group>
      {(view === 'side' || (blueprint && view !== 'section' && view !== 'plan')) && calm && <SideDims />}
      {view === 'section' && <SectionDims />}
      {view === 'plan' && calm && <PlanDims />}
      {blueprint && <Grid position={[0, 0.08, 0]} args={[400, 400]} cellSize={1} cellThickness={0.5} cellColor="#2a5878" sectionSize={10} sectionThickness={1} sectionColor="#5aa7d0" fadeDistance={260} fadeStrength={1.2} infiniteGrid />}
    </group>
  )
}
