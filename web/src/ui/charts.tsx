import { useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { niceTicks, useWidth } from '../components/chartUtils'

const ACCENT = [92, 200, 230]
const BASE = [21, 28, 39]

export function heat(t: number) {
  const k = Math.max(0, Math.min(1, t))
  const c = BASE.map((b, i) => Math.round(b + (ACCENT[i] - b) * Math.pow(k, 0.85)))
  return `rgb(${c[0]} ${c[1]} ${c[2]})`
}

export const heatInk = (t: number) => (t > 0.55 ? '#04141a' : '#e8edf4')

const keyAct = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    fn()
  }
}

export type Series = { key: string; label: string; color: string; values: number[]; errors?: number[]; ink?: string }

export function Legend({ items }: { items: { label: string; color: string; dash?: boolean }[] }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span key={i.label}>
          <i style={i.dash ? { background: 'transparent', borderTop: `2px dashed ${i.color}`, height: 0, borderRadius: 0 } : { background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

export function BarChart({
  categories,
  series,
  ymax,
  height = 340,
  chance,
  fmt = (v) => `${v.toFixed(1)}%`,
  highlight = null,
  onHover,
  onPick,
  rotate = false,
  title,
  marks,
}: {
  categories: string[]
  series: Series[]
  ymax: number
  height?: number
  chance?: { value: number; label: string }
  fmt?: (v: number) => string
  highlight?: number | null
  onHover?: (i: number | null) => void
  onPick?: (i: number) => void
  rotate?: boolean
  title: string
  marks?: { values: number[]; color: string; label: string }
}) {
  const [ref, W] = useWidth(640)
  const pad = { l: 44, r: 10, t: 14, b: rotate ? 96 : 34 }
  const iw = W - pad.l - pad.r
  const ih = height - pad.t - pad.b
  const n = categories.length
  const group = iw / n
  const inner = group * (n > 8 ? 0.82 : 0.66)
  const bw = inner / series.length
  const y = (v: number) => pad.t + ih * (1 - Math.min(v, ymax) / ymax)
  const ticks = niceTicks(0, ymax, 5)
  const showVals = bw > 26
  return (
    <div ref={ref}>
      <svg className="chart" width={W} height={height} role="img" aria-label={title}>
        <g className="grid">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end">
                {fmt(t).replace(/\.0(?=%|$)/, '')}
              </text>
            </g>
          ))}
        </g>
        {categories.map((c, i) => {
          const x0 = pad.l + i * group + (group - inner) / 2
          const dim = highlight !== null && highlight !== i
          const label = `${c}: ${series.map((s) => `${s.label} ${fmt(s.values[i])}`).join(', ')}`
          return (
            <g
              key={c}
              className={`bar${dim ? ' dim' : ''}`}
              tabIndex={onPick ? 0 : -1}
              role={onPick ? 'button' : undefined}
              aria-label={label}
              onMouseEnter={() => onHover?.(i)}
              onMouseLeave={() => onHover?.(null)}
              onFocus={() => onHover?.(i)}
              onBlur={() => onHover?.(null)}
              onClick={() => onPick?.(i)}
              onKeyDown={onPick ? keyAct(() => onPick(i)) : undefined}
            >
              <rect x={pad.l + i * group} y={pad.t} width={group} height={ih} fill="transparent" />
              {series.map((s, k) => {
                const v = s.values[i]
                const x = x0 + k * bw
                const top = y(v)
                const e = s.errors?.[i]
                return (
                  <g key={s.key}>
                    <rect x={x + 1} y={top} width={Math.max(1, bw - 2)} height={Math.max(0, pad.t + ih - top)} rx={3} fill={s.color} />
                    {e ? <line x1={x + bw / 2} x2={x + bw / 2} y1={y(v - e)} y2={y(v + e)} stroke="#c3ccd8" strokeWidth={1.2} opacity={0.75} /> : null}
                    {showVals && (
                      <text className="val" x={x + bw / 2} y={top - 6} textAnchor="middle" style={{ fontSize: 11.5 }}>
                        {fmt(v)}
                      </text>
                    )}
                  </g>
                )
              })}
              {marks && (
                <line x1={x0 - 2} x2={x0 + inner + 2} y1={y(marks.values[i])} y2={y(marks.values[i])} stroke={marks.color} strokeWidth={2.5} />
              )}
              <text
                x={pad.l + i * group + group / 2}
                y={pad.t + ih + (rotate ? 12 : 20)}
                textAnchor={rotate ? 'end' : 'middle'}
                transform={rotate ? `rotate(-40 ${pad.l + i * group + group / 2} ${pad.t + ih + 12})` : undefined}
                style={{ fill: highlight === i ? '#e8edf4' : undefined, fontSize: rotate ? 11.5 : 12.5 }}
              >
                {c}
              </text>
            </g>
          )
        })}
        {chance && (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={y(chance.value)} y2={y(chance.value)} stroke="#e4b84a" strokeDasharray="5 4" strokeWidth={1.3} />
            <text x={W - pad.r} y={y(chance.value) - 6} textAnchor="end" style={{ fill: '#e4b84a' }}>
              {chance.label}
            </text>
          </g>
        )}
        <line x1={pad.l} x2={W - pad.r} y1={pad.t + ih} y2={pad.t + ih} stroke="rgb(255 255 255 / 0.2)" />
      </svg>
    </div>
  )
}

export function StackedHBars({ categories, series, max, highlight, onHover, onPick, title }: { categories: string[]; series: Series[]; max: number; highlight: number | null; onHover?: (i: number | null) => void; onPick?: (i: number) => void; title: string }) {
  const [ref, W] = useWidth(640)
  const row = 26
  const pad = { l: Math.min(200, W * 0.34), r: 40, t: 6, b: 26 }
  const height = pad.t + pad.b + row * categories.length
  const iw = W - pad.l - pad.r
  const x = (v: number) => (v / max) * iw
  const ticks = niceTicks(0, max, 5)
  return (
    <div ref={ref}>
      <svg className="chart" width={W} height={height} role="img" aria-label={title}>
        <g className="grid">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l + x(t)} x2={pad.l + x(t)} y1={pad.t} y2={height - pad.b} />
              <text x={pad.l + x(t)} y={height - 8} textAnchor="middle">
                {t}
              </text>
            </g>
          ))}
        </g>
        {categories.map((c, i) => {
          let acc = 0
          const total = series.reduce((a, s) => a + s.values[i], 0)
          return (
            <g
              key={c}
              className={`bar${highlight !== null && highlight !== i ? ' dim' : ''}`}
              tabIndex={onPick ? 0 : -1}
              role={onPick ? 'button' : undefined}
              aria-label={`${c}: ${series.map((s) => `${s.label} ${s.values[i]}`).join(', ')}`}
              onMouseEnter={() => onHover?.(i)}
              onMouseLeave={() => onHover?.(null)}
              onFocus={() => onHover?.(i)}
              onBlur={() => onHover?.(null)}
              onClick={() => onPick?.(i)}
              onKeyDown={onPick ? keyAct(() => onPick(i)) : undefined}
            >
              <text x={pad.l - 10} y={pad.t + i * row + row / 2 + 4} textAnchor="end" style={{ fill: highlight === i ? '#e8edf4' : '#c3ccd8', fontSize: 12.5 }}>
                {c}
              </text>
              {series.map((s) => {
                const x0 = pad.l + x(acc)
                acc += s.values[i]
                const w = x(s.values[i])
                return (
                  <g key={s.key}>
                    <rect x={x0} y={pad.t + i * row + 4} width={Math.max(0, w - 1.5)} height={row - 8} rx={2} fill={s.color} />
                    {w > 26 && (
                      <text className="val" x={x0 + w / 2} y={pad.t + i * row + row / 2 + 4} textAnchor="middle" style={{ fill: s.ink ?? '#04141a', fontSize: 11 }}>
                        {s.values[i]}
                      </text>
                    )}
                  </g>
                )
              })}
              <text className="val" x={pad.l + x(total) + 6} y={pad.t + i * row + row / 2 + 4} style={{ fontSize: 11 }}>
                {total}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function Heatmap({
  rows,
  cols,
  values,
  max,
  fmt = (v) => String(v),
  highlight,
  highlightCol,
  onHover,
  onPick,
  title,
  rowTitle,
  colTitle,
  legend,
  hideZero = true,
  diagonal = false,
}: {
  rows: string[]
  cols: string[]
  values: number[][]
  max: number
  fmt?: (v: number) => string
  highlight: number | null
  highlightCol?: number | null
  onHover?: (r: number | null, c: number | null) => void
  onPick?: (r: number, c: number) => void
  title: string
  rowTitle?: string
  colTitle?: string
  legend: string
  hideZero?: boolean
  diagonal?: boolean
}) {
  const [ref, W] = useWidth(640)
  const [hover, setHover] = useState<[number, number] | null>(null)
  const lw = Math.min(170, W * 0.3)
  const cw = Math.max(14, (W - lw - 16) / cols.length)
  const ch = Math.min(34, Math.max(18, cw * 0.9))
  const top = 8
  const bottom = 104
  const height = top + rows.length * ch + bottom
  const tiny = cw < 26
  const show = (r: number, c: number) => {
    setHover([r, c])
    onHover?.(r, c)
  }
  return (
    <div ref={ref}>
      <svg className="chart" width={W} height={height} role="img" aria-label={title} onMouseLeave={() => (setHover(null), onHover?.(null, null))}>
        {rows.map((r, i) => (
          <text key={r} x={lw - 8} y={top + i * ch + ch / 2 + 4} textAnchor="end" style={{ fill: highlight === i || hover?.[0] === i ? '#e8edf4' : '#c3ccd8', fontSize: 12 }}>
            {r}
          </text>
        ))}
        {values.map((row, i) =>
          row.map((v, j) => {
            const t = v / max
            const lit = highlightCol !== undefined ? highlightCol === null || highlightCol === j : highlight !== null && (highlight === i || highlight === j)
            const dimmed = highlightCol !== undefined ? highlightCol !== null && !lit : highlight !== null && !lit
            const diag = diagonal && i === j
            return (
              <g
                key={`${i}-${j}`}
                tabIndex={onPick && (diag || v > 0) ? 0 : -1}
                role={onPick ? 'button' : undefined}
                aria-label={`${rowTitle ?? 'Row'} ${rows[i]}, ${colTitle ?? 'column'} ${cols[j]}: ${fmt(v)}`}
                onMouseEnter={() => show(i, j)}
                onFocus={() => show(i, j)}
                onClick={() => onPick?.(i, j)}
                onKeyDown={onPick ? keyAct(() => onPick(i, j)) : undefined}
                style={{ cursor: onPick ? 'pointer' : 'default' }}
              >
                <rect x={lw + j * cw + 1} y={top + i * ch + 1} width={cw - 2} height={ch - 2} rx={3} fill={heat(t)} opacity={dimmed ? 0.45 : 1} stroke={hover && hover[0] === i && hover[1] === j ? '#e8edf4' : diag ? 'rgb(255 255 255 / 0.25)' : 'none'} strokeWidth={1.2} />
                {(!hideZero || v > 0) && !tiny && (
                  <text className="val" x={lw + j * cw + cw / 2} y={top + i * ch + ch / 2 + 4} textAnchor="middle" style={{ fill: heatInk(t), fontSize: 11 }}>
                    {fmt(v)}
                  </text>
                )}
              </g>
            )
          }),
        )}
        {cols.map((c, j) => (
          <text key={c} x={lw + j * cw + cw / 2} y={top + rows.length * ch + 10} textAnchor="end" transform={`rotate(-45 ${lw + j * cw + cw / 2} ${top + rows.length * ch + 10})`} style={{ fill: highlight === j || highlightCol === j || hover?.[1] === j ? '#e8edf4' : '#94a0b2', fontSize: 11 }}>
            {c}
          </text>
        ))}
        {colTitle && (
          <text x={W - 4} y={height - 4} textAnchor="end" className="sc" style={{ fontSize: 11 }}>
            {colTitle} →
          </text>
        )}
      </svg>
      <HeatLegend max={max} label={legend} fmt={fmt} />
      {hover && (
        <div className="sr-only" aria-live="polite">
          {rows[hover[0]]}, {cols[hover[1]]}: {fmt(values[hover[0]][hover[1]])}
        </div>
      )}
    </div>
  )
}

export function HeatLegend({ max, label, fmt }: { max: number; label: string; fmt: (v: number) => string }) {
  const stops = [0, 0.25, 0.5, 0.75, 1]
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6, fontSize: 12, color: 'var(--color-muted)' }}>
      <span>{label}</span>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${stops.length}, 1fr)`, width: 220 }}>
        {stops.map((s) => (
          <div key={s} style={{ display: 'grid', gap: 3 }}>
            <i style={{ height: 8, background: heat(s), display: 'block' }} />
            <span className="num" style={{ fontSize: 11 }}>
              {fmt(Math.round(s * max * 10) / 10)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function DotChart({
  categories,
  points,
  bars,
  ymax,
  height = 360,
  fmt = (v) => v.toFixed(2),
  highlight,
  onHover,
  onPick,
  title,
  yLabel,
}: {
  categories: string[]
  points: { label: string; color: string; values: number[]; lower?: number[]; upper?: number[] }
  bars?: { label: string; values: number[]; colors: string[] }
  ymax: number
  height?: number
  fmt?: (v: number) => string
  highlight: number | null
  onHover?: (i: number | null) => void
  onPick?: (i: number) => void
  title: string
  yLabel: string
}) {
  const [ref, W] = useWidth(640)
  const pad = { l: 52, r: 10, t: 14, b: 100 }
  const iw = W - pad.l - pad.r
  const ih = height - pad.t - pad.b
  const n = categories.length
  const g = iw / n
  const y = (v: number) => pad.t + ih * (1 - Math.min(v, ymax) / ymax)
  const ticks = niceTicks(0, ymax, 5)
  return (
    <div ref={ref}>
      <svg className="chart" width={W} height={height} role="img" aria-label={title}>
        <text x={12} y={pad.t + ih / 2} transform={`rotate(-90 12 ${pad.t + ih / 2})`} textAnchor="middle" style={{ fontSize: 11 }}>
          {yLabel}
        </text>
        <g className="grid">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
              <text x={pad.l - 8} y={y(t) + 4} textAnchor="end">
                {fmt(t)}
              </text>
            </g>
          ))}
        </g>
        {categories.map((c, i) => {
          const cx = pad.l + i * g + g / 2
          const v = points.values[i]
          const lo = points.lower?.[i]
          const hi = points.upper?.[i]
          return (
            <g
              key={c}
              className={`bar${highlight !== null && highlight !== i ? ' dim' : ''}`}
              tabIndex={onPick ? 0 : -1}
              role={onPick ? 'button' : undefined}
              aria-label={`${c}: ${bars ? `${bars.label} ${fmt(bars.values[i])}, ` : ''}${points.label} ${fmt(v)}${lo !== undefined && hi !== undefined ? ` (${fmt(lo)} to ${fmt(hi)})` : ''}`}
              onMouseEnter={() => onHover?.(i)}
              onMouseLeave={() => onHover?.(null)}
              onFocus={() => onHover?.(i)}
              onBlur={() => onHover?.(null)}
              onClick={() => onPick?.(i)}
              onKeyDown={onPick ? keyAct(() => onPick(i)) : undefined}
            >
              <rect x={pad.l + i * g} y={pad.t} width={g} height={ih} fill="transparent" />
              {bars && <rect x={cx - g * 0.3} y={y(bars.values[i])} width={g * 0.6} height={pad.t + ih - y(bars.values[i])} rx={3} fill={bars.colors[i]} opacity={0.42} />}
              {lo !== undefined && hi !== undefined && <line x1={cx} x2={cx} y1={y(lo)} y2={y(hi)} stroke="#c3ccd8" strokeWidth={1.4} opacity={0.8} />}
              {lo !== undefined && hi !== undefined && (
                <>
                  <line x1={cx - 4} x2={cx + 4} y1={y(lo)} y2={y(lo)} stroke="#c3ccd8" strokeWidth={1.4} opacity={0.8} />
                  <line x1={cx - 4} x2={cx + 4} y1={y(hi)} y2={y(hi)} stroke="#c3ccd8" strokeWidth={1.4} opacity={0.8} />
                </>
              )}
              <circle cx={cx} cy={y(v)} r={5} fill={points.color} stroke="#05070a" strokeWidth={1.5} />
              <text x={cx} y={pad.t + ih + 12} textAnchor="end" transform={`rotate(-40 ${cx} ${pad.t + ih + 12})`} style={{ fill: highlight === i ? '#e8edf4' : undefined, fontSize: 11.5 }}>
                {c}
              </text>
            </g>
          )
        })}
        <line x1={pad.l} x2={W - pad.r} y1={pad.t + ih} y2={pad.t + ih} stroke="rgb(255 255 255 / 0.2)" />
      </svg>
    </div>
  )
}

export function ChartFrame({ children, legend, caption }: { children: ReactNode; legend?: ReactNode; caption?: ReactNode }) {
  return (
    <div className="panel card">
      {legend}
      {children}
      {caption && <p className="caption">{caption}</p>}
    </div>
  )
}
