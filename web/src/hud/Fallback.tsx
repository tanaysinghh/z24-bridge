import { useStore, MAX_DSI } from '../state/store'
import { damageParams } from '../scene/damage'
import { DECK_D, DECK_TOP, HALF, PIER_K, PIER_U, SUPPORTS, TENDONS } from '../scene/dims'

const W = 1000
const H = 360
const S = 14
const X = (x: number) => W / 2 + x * S
const Y = (y: number) => H - 60 - y * S

export function hasWebGL() {
  try {
    if (new URLSearchParams(location.search).has('nogl')) return false
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') || c.getContext('webgl')
    if (!gl) return false
    const nav = navigator as Navigator & { deviceMemory?: number }
    if ((nav.deviceMemory ?? 8) < 2 || (nav.hardwareConcurrency ?? 8) < 2) return false
    return true
  } catch {
    return false
  }
}

function SimpleBridge() {
  const dsi = useStore((s) => s.dsi)
  const label = useStore((s) => s.scenario)
  const d = damageParams(label, dsi)
  const collapsed = dsi >= MAX_DSI - 1e-9
  const sag = (x: number) => {
    const [x0, x1, x2] = SUPPORTS
    const sm = (a: number, b: number, v: number) => {
      const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
      return t * t * (3 - 2 * t)
    }
    const m = Math.min(1, Math.max(0, (x - x1) / (x2 - x1)))
    return -d.settleM * sm(x0, x1, x) * (1 - sm(x1, x2, x)) - d.slideM * (1 - sm(x0, x1, x)) - d.hingeGap * (1 - sm(x0, x0 + 7, x)) - d.tendonLoss * 0.9 * Math.sin(Math.PI * m)
  }
  const pts: string[] = []
  for (let x = -HALF; x <= HALF + 1e-6; x += 1) pts.push(`${X(x)},${Y(DECK_TOP + sag(x))}`)
  const bottom: string[] = []
  for (let x = HALF; x >= -HALF - 1e-6; x -= 1) bottom.push(`${X(x)},${Y(DECK_TOP - DECK_D + sag(x))}`)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', left: 0, right: 0, top: '26%', width: '100%', height: 'auto', maxHeight: '40vh' }} role="img" aria-label="Simplified side elevation of the bridge in the selected state">
      <line x1={0} x2={W} y1={Y(0)} y2={Y(0)} stroke="#6cb8e0" strokeOpacity={0.5} />
      <rect x={X(-HALF - 30)} y={Y(DECK_TOP - 0.2)} width={30 * S} height={(DECK_TOP - 0.2) * S} fill="rgb(108 184 224 / 0.06)" stroke="#6cb8e0" strokeOpacity={0.4} />
      <rect x={X(HALF)} y={Y(DECK_TOP - 0.2)} width={30 * S} height={(DECK_TOP - 0.2) * S} fill="rgb(108 184 224 / 0.06)" stroke="#6cb8e0" strokeOpacity={0.4} />
      {[PIER_K, PIER_U].map((x, i) => (
        <rect key={x} x={X(x) - 0.5 * S} y={Y(DECK_TOP - DECK_D + sag(x))} width={S} height={(DECK_TOP - DECK_D + sag(x)) * S + (i === 0 ? d.settleM * S : 0)} fill="rgb(232 237 244 / 0.12)" stroke="#e8edf4" strokeOpacity={0.7} transform={i === 0 && d.tiltRad ? `rotate(${d.tiltRad * 57} ${X(x)} ${Y(0)})` : undefined} />
      ))}
      {collapsed ? (
        <g stroke="#f06a6a" fill="rgb(240 106 106 / 0.12)">
          <polygon points={`${X(-HALF)},${Y(DECK_TOP)} ${X(PIER_K)},${Y(DECK_TOP)} ${X(PIER_K)},${Y(DECK_TOP - DECK_D)} ${X(-HALF)},${Y(DECK_TOP - DECK_D)}`} />
          <polygon points={`${X(PIER_K)},${Y(DECK_TOP)} ${X(-5)},${Y(1.4)} ${X(-5)},${Y(0.3)} ${X(PIER_K)},${Y(DECK_TOP - DECK_D)}`} />
          <polygon points={`${X(-4)},${Y(1.1)} ${X(8)},${Y(1.2)} ${X(8)},${Y(0.05)} ${X(-4)},${Y(0.05)}`} />
          <polygon points={`${X(9)},${Y(1.3)} ${X(PIER_U)},${Y(DECK_TOP)} ${X(PIER_U)},${Y(DECK_TOP - DECK_D)} ${X(9)},${Y(0.2)}`} />
          <polygon points={`${X(PIER_U)},${Y(DECK_TOP)} ${X(HALF)},${Y(DECK_TOP)} ${X(HALF)},${Y(DECK_TOP - DECK_D)} ${X(PIER_U)},${Y(DECK_TOP - DECK_D)}`} />
        </g>
      ) : (
        <polygon points={[...pts, ...bottom].join(' ')} fill="rgb(92 200 230 / 0.12)" stroke="#5cc8e6" strokeWidth={1.5} />
      )}
      {!collapsed && d.tendons > 0 && (
        <text x={X(0)} y={Y(DECK_TOP + 1.6)} textAnchor="middle" fill="#f06a6a" fontSize="13" fontFamily="IBM Plex Mono">
          {d.tendons} of {TENDONS} tendons ruptured
        </text>
      )}
      {d.hingeGap > 0 && !collapsed && <circle cx={X(SUPPORTS[0] + 0.6)} cy={Y(DECK_TOP - DECK_D)} r={7} fill="none" stroke="#f06a6a" strokeWidth={2} />}
    </svg>
  )
}

export function Fallback() {
  return (
    <div className="vd-canvas-wrap" aria-hidden="true">
      <img className="vd-still" src="/hero-still.jpg" alt="" style={{ opacity: 0.55, filter: 'saturate(0.8)' }} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgb(5 7 10 / 0.3), rgb(5 7 10 / 0.75))' }} />
      <SimpleBridge />
    </div>
  )
}
