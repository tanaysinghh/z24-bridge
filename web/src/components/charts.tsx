import { useMemo } from 'react'
import type { Tier } from '../bridge/scenarios'
import { fmtTick, niceTicks, PAD, useWidth } from './chartUtils'

type LineProps = {
  x: number[]
  y: number[]
  height?: number
  xLabel: string
  yLabel: string
  marker?: { x: number; label: string } | null
  ariaLabel: string
  xTicks?: number[]
  fill?: boolean
}


export function LineChart({ x, y, height = 220, xLabel, yLabel, marker, ariaLabel, xTicks, fill = false }: LineProps) {
  const [ref, W] = useWidth(280)
  const geo = useMemo(() => {
    const xmin = Math.min(...x)
    const xmax = Math.max(...x)
    const ymin = Math.min(...y)
    const ymax = Math.max(...y)
    const ih = height - PAD.t - PAD.b
    const iw = W - PAD.l - PAD.r
    const sx = (v: number) => PAD.l + ((v - xmin) / (xmax - xmin || 1)) * iw
    const sy = (v: number) => PAD.t + (1 - (v - ymin) / (ymax - ymin || 1)) * ih
    const d = x.map((xv, i) => `${i ? 'L' : 'M'}${sx(xv).toFixed(1)},${sy(y[i]).toFixed(1)}`).join('')
    const area = `${d}L${sx(xmax).toFixed(1)},${(PAD.t + ih).toFixed(1)}L${sx(xmin).toFixed(1)},${(PAD.t + ih).toFixed(1)}Z`
    return { sx, sy, d, area, xt: xTicks ?? niceTicks(xmin, xmax, W < 420 ? 4 : 6), yt: niceTicks(ymin, ymax, 4), ih }
  }, [x, y, height, xTicks, W])

  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <svg width={W} height={height} viewBox={`0 0 ${W} ${height}`} className="block" role="img" aria-label={ariaLabel}>
        {geo.yt.map((v) => (
          <g key={`y${v}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={geo.sy(v)} y2={geo.sy(v)} className="stroke-line" />
            <text x={PAD.l - 6} y={geo.sy(v) + 4} textAnchor="end" fontSize="11.5" className="fill-muted font-mono">
              {fmtTick(v)}
            </text>
          </g>
        ))}
        {geo.xt.map((v) => (
          <text key={`x${v}`} x={geo.sx(v)} y={height - PAD.b + 17} textAnchor="middle" fontSize="11.5" className="fill-muted font-mono">
            {v}
          </text>
        ))}
        {fill && <path d={geo.area} className="fill-accent" opacity="0.08" />}
        <path d={geo.d} fill="none" className="stroke-accent" strokeWidth="1.3" strokeLinejoin="round" />
        {marker && (
          <g>
            <line x1={geo.sx(marker.x)} x2={geo.sx(marker.x)} y1={PAD.t} y2={PAD.t + geo.ih} className="stroke-warn" strokeDasharray="4 3" />
            <text x={geo.sx(marker.x) + 6} y={PAD.t + 12} fontSize="11.5" fontWeight="600" className="fill-warn font-mono">
              {marker.label}
            </text>
          </g>
        )}
        <text x={(PAD.l + W - PAD.r) / 2} y={height - 3} textAnchor="middle" fontSize="11.5" className="fill-muted">
          {xLabel}
        </text>
        <text x={12} y={PAD.t + geo.ih / 2} textAnchor="middle" fontSize="11.5" className="fill-muted" transform={`rotate(-90 12 ${PAD.t + geo.ih / 2})`}>
          {yLabel}
        </text>
      </svg>
    </div>
  )
}

export function Histogram({ edges, counts, lower, upper, median }: { edges: number[]; counts: number[]; lower: number; upper: number; median: number }) {
  const [ref, W] = useWidth(260)
  const height = 110
  const max = Math.max(...counts, 1)
  const xmax = edges[edges.length - 1]
  const sx = (v: number) => 4 + (v / xmax) * (W - 8)
  const bw = (W - 8) / counts.length
  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <svg width={W} height={height + 22} viewBox={`0 0 ${W} ${height + 22}`} className="block" role="img" aria-label={`Monte Carlo distribution of remaining useful life, median ${median.toFixed(0)} years`}>
        {counts.map((c, i) => {
          const inside = edges[i + 1] >= lower && edges[i] <= upper
          const h = (c / max) * height
          return <rect key={i} x={4 + i * bw + 1} y={height - h} width={Math.max(bw - 2, 1)} height={h} rx="2" className={inside ? 'fill-accent' : 'fill-line-2'} />
        })}
        <line x1={sx(median)} x2={sx(median)} y1={0} y2={height} className="stroke-ink" strokeWidth="1.5" />
        {[0, xmax / 2, xmax].map((v) => (
          <text key={v} x={Math.min(Math.max(sx(v), 14), W - 14)} y={height + 16} textAnchor="middle" fontSize="11.5" className="fill-muted font-mono">
            {v.toFixed(0)} y
          </text>
        ))}
      </svg>
    </div>
  )
}

const TIER_FILL = ['fill-tier-0', 'fill-tier-1', 'fill-tier-2', 'fill-tier-3', 'fill-tier-4']

export function DsiScale({ value, lower, upper, tiers }: { value: number; lower: number; upper: number; tiers: Tier[] }) {
  const [ref, W] = useWidth(260)
  const H = 46
  const sx = (v: number) => 4 + Math.max(0, Math.min(1, v)) * (W - 8)
  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      <svg width={W} height={H + 24} viewBox={`0 0 ${W} ${H + 24}`} className="block" role="img" aria-label={`Damage severity index ${value.toFixed(2)} on a 0 to 1 scale, 90% interval ${lower.toFixed(2)} to ${upper.toFixed(2)}`}>
        {tiers.map((t, i) => (
          <g key={t.name}>
            <rect x={sx(t.lower)} y={18} width={Math.max(sx(Math.min(t.upper, 1)) - sx(t.lower) - 2, 1)} height={10} rx="2" className={TIER_FILL[i] ?? 'fill-muted'} opacity="0.9" />
            <text x={(sx(t.lower) + sx(Math.min(t.upper, 1))) / 2} y={H + 16} textAnchor="middle" fontSize="11.5" className="fill-muted">
              {W < 330 && t.name.length > 6 ? t.name.slice(0, 3) + '.' : t.name}
            </text>
          </g>
        ))}
        <rect x={sx(lower)} y={14} width={Math.max(sx(upper) - sx(lower), 2)} height={18} rx="3" fill="none" className="stroke-ink" strokeWidth="1.2" strokeDasharray="3 2" />
        <path d={`M${sx(value) - 7},2 L${sx(value) + 7},2 L${sx(value)},13 Z`} className="fill-ink" />
        {[0, 0.5, 1].map((v) => (
          <text key={v} x={sx(v)} y={H} textAnchor={v === 0 ? 'start' : v === 1 ? 'end' : 'middle'} fontSize="11" className="fill-faint font-mono">
            {v.toFixed(1)}
          </text>
        ))}
      </svg>
    </div>
  )
}
