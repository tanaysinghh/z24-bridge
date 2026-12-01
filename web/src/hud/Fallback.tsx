import { atEndOfService, useStore } from '../state/store'
import { damageParams } from '../scene/damage'
import { TENDONS } from '../scene/dims'
import { sceneDef } from '../scene/defs'
import { assess, STATUS_HEX, STATUS_LABEL } from '../overlay/mapping'

const W = 1000
const H = 380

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

const sm = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function SimpleBridge() {
  const dsi = useStore((s) => s.dsi)
  const label = useStore((s) => s.scenario)
  const scene = useStore((s) => s.scene)
  const prediction = useStore((s) => s.prediction)
  const overlay = useStore((s) => s.overlay)
  const def = sceneDef(scene)
  const big = scene === 'crossing'
  const S = (W * 0.86) / (def.half * 2)
  const base = big ? 46 : 0
  const X = (x: number) => W / 2 + x * S
  const Y = (y: number) => H - 70 - (y + base) * S
  const d = damageParams(label, dsi)
  const K = def.dispK
  const collapsed = atEndOfService(dsi)
  const [x0, x1, x2] = def.supports
  const sag = (x: number) => {
    const m = Math.min(1, Math.max(0, (x - x1) / (x2 - x1)))
    return (-d.settleM * sm(x0, x1, x) * (1 - sm(x1, x2, x)) - d.slideM * (1 - sm(x0, x1, x)) - d.hingeGap * (1 - sm(x0, x0 + 7 * def.widthK, x)) - d.tendonLoss * 0.9 * Math.sin(Math.PI * m)) * K
  }
  const step = def.half / 40
  const top: string[] = []
  const bottom: string[] = []
  for (let x = -def.half; x <= def.half + 1e-6; x += step) top.push(`${X(x)},${Y(def.deckTop + sag(x))}`)
  for (let x = def.half; x >= -def.half - 1e-6; x -= step) bottom.push(`${X(x)},${Y(def.soffit + sag(x))}`)
  const results = prediction && overlay !== 'off' ? assess(prediction.prediction.probabilities) : null
  const status = (id: string) => results?.find((r) => r.id === id)?.status
  const spanBands = [
    ['span1', def.supports[0], def.supports[1]],
    ['span2', def.supports[1], def.supports[2]],
    ['span3', def.supports[2], def.supports[3]],
  ] as const
  const supports = [
    ['pierK', def.supports[1]],
    ['pierU', def.supports[2]],
    ['abutK', def.supports[0]],
    ['abutU', def.supports[3]],
    ['colsK', def.hingeX],
  ] as const
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="fallback-svg" role="img" aria-label={`Simplified side elevation of the ${big ? 'illustrative river crossing' : 'Z24 bridge'} in the selected state`}>
      <defs>
        <pattern id="fb-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="#f06a6a" strokeWidth="2" />
        </pattern>
      </defs>
      {big ? <rect x={0} y={Y(0)} width={W} height={H - Y(0)} fill="rgb(70 140 170 / 0.18)" stroke="#6cb8e0" strokeOpacity={0.5} /> : <line x1={0} x2={W} y1={Y(0)} y2={Y(0)} stroke="#6cb8e0" strokeOpacity={0.5} />}
      {[def.supports[1], def.supports[2]].map((x, i) => (
        <rect key={x} x={X(x) - (big ? 2.2 : 0.5) * S} y={Y(def.soffit + sag(x))} width={(big ? 4.4 : 1) * S} height={(def.soffit + base + sag(x)) * S + (i === 0 ? d.settleM * K * S : 0)} fill="rgb(232 237 244 / 0.12)" stroke="#e8edf4" strokeOpacity={0.7} />
      ))}
      {collapsed ? (
        <g stroke="#f06a6a" fill="rgb(240 106 106 / 0.12)">
          <polygon points={`${X(-def.half)},${Y(def.deckTop)} ${X(x1)},${Y(def.deckTop)} ${X(x1)},${Y(def.soffit)} ${X(-def.half)},${Y(def.soffit)}`} />
          <polygon points={`${X(x1)},${Y(def.deckTop)} ${X(def.mid - def.half * 0.15)},${Y(big ? -2 : 1.4)} ${X(def.mid - def.half * 0.15)},${Y(big ? -6 : 0.3)} ${X(x1)},${Y(def.soffit)}`} />
          <polygon points={`${X(def.mid + def.half * 0.3)},${Y(big ? -1 : 1.3)} ${X(x2)},${Y(def.deckTop)} ${X(x2)},${Y(def.soffit)} ${X(def.mid + def.half * 0.3)},${Y(big ? -5 : 0.2)}`} />
          <polygon points={`${X(x2)},${Y(def.deckTop)} ${X(def.half)},${Y(def.deckTop)} ${X(def.half)},${Y(def.soffit)} ${X(x2)},${Y(def.soffit)}`} />
        </g>
      ) : (
        <polygon points={[...top, ...bottom].join(' ')} fill="rgb(92 200 230 / 0.12)" stroke="#5cc8e6" strokeWidth={1.5} />
      )}
      {results &&
        spanBands.map(([id, a, b]) => {
          const s = status(id)
          if (!s) return null
          const y = Y(def.deckTop) - 14
          return (
            <g key={id}>
              <line x1={X(a) + 2} x2={X(b) - 2} y1={y} y2={y} stroke={STATUS_HEX[s]} strokeWidth={s === 'critical' ? 5 : 3} strokeDasharray={s === 'warning' ? '9 6' : undefined} />
              {s !== 'sound' && (
                <text x={(X(a) + X(b)) / 2} y={y - 8} textAnchor="middle" fill={STATUS_HEX[s]} fontSize="13" fontFamily="IBM Plex Sans" fontWeight="600">
                  {s === 'critical' ? '✕' : '!'} {STATUS_LABEL[s]}
                </text>
              )}
            </g>
          )
        })}
      {results &&
        supports.map(([id, x]) => {
          const s = status(id)
          if (!s || s === 'sound') return null
          return <rect key={id} x={X(x) - 12} y={Y(def.soffit)} width={24} height={(def.soffit + base) * S} fill={s === 'critical' ? 'url(#fb-hatch)' : 'none'} stroke={STATUS_HEX[s]} strokeWidth={2} strokeDasharray={s === 'warning' ? '6 4' : undefined} />
        })}
      {!collapsed && d.tendons > 0 && !results && (
        <text x={X(0)} y={Y(def.deckTop) - 18} textAnchor="middle" fill="#f06a6a" fontSize="13" fontFamily="IBM Plex Mono">
          {d.tendons} of {TENDONS} tendons ruptured
        </text>
      )}
    </svg>
  )
}

export function Fallback() {
  const prediction = useStore((s) => s.prediction)
  const overlay = useStore((s) => s.overlay)
  const scene = useStore((s) => s.scene)
  return (
    <div className="vd-canvas-wrap" aria-hidden={!prediction}>
      <img className="vd-still" src="/hero-still.jpg" alt="" style={{ opacity: 0.45, filter: 'saturate(0.8)' }} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgb(5 7 10 / 0.35), rgb(5 7 10 / 0.8))' }} />
      <SimpleBridge />
      {prediction && overlay !== 'off' && (
        <p className="fallback-caption" role="status">
          Predicted <b>{prediction.prediction.scenario}</b> ({(100 * prediction.prediction.probability).toFixed(0)}% confidence), shown directly as the final state because 3D is unavailable{scene === 'crossing' ? ' · illustrative crossing, not the Z24' : ''}.
        </p>
      )}
    </div>
  )
}
