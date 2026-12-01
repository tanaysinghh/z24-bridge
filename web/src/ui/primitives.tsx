import type { ReactNode } from 'react'
import { R, tierIndex } from '../data/results'
import type { Pair } from '../data/results'

export const TIER_VARS = ['var(--color-tier-0)', 'var(--color-tier-1)', 'var(--color-tier-2)', 'var(--color-tier-3)', 'var(--color-tier-4)']
export const TIER_HEX = ['#4cc39a', '#a9c95e', '#e4b84a', '#f0904a', '#f06a6a']

export function TierBadge({ dsi, name }: { dsi: number; name?: string }) {
  const i = tierIndex(dsi)
  const label = name ?? R.rul.tiers[i]?.name ?? ''
  return (
    <span className="tier" style={{ ['--t' as string]: TIER_VARS[i] }}>
      <span className="tier-bars" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((k) => (
          <i key={k} className={k <= i ? 'on' : ''} style={{ height: 6 + k * 2 }} />
        ))}
      </span>
      {label}
      <span className="sr-only">, severity tier {i + 1} of 5</span>
    </span>
  )
}

export function SectionHead({ kicker, title, children, id }: { kicker: string; title: string; children?: ReactNode; id?: string }) {
  return (
    <header className="section-head">
      <span className="sc">{kicker}</span>
      <h2 id={id}>{title}</h2>
      {children && <p>{children}</p>}
    </header>
  )
}

export function Stat({ label, value, note, hl, small }: { label: string; value: ReactNode; note?: ReactNode; hl?: boolean; small?: boolean }) {
  return (
    <div className={`panel stat${hl ? ' hl' : ''}`}>
      <span className="sc">{label}</span>
      <span className="v" style={small ? { fontSize: 'clamp(26px, 2.6vw, 34px)' } : undefined}>
        {value}
      </span>
      {note && <span className="n">{note}</span>}
    </div>
  )
}

export function Pm({ v, d = 1 }: { v: Pair; d?: number }) {
  return (
    <>
      {v[0].toFixed(d)}%<span className="pm">± {v[1].toFixed(d)}</span>
    </>
  )
}

export function Sub({ children, kicker }: { children: ReactNode; kicker?: string }) {
  return (
    <h3 className="sub">
      {children}
      {kicker && <span className="sc">{kicker}</span>}
    </h3>
  )
}

export function Illustrative({ compact = false }: { compact?: boolean }) {
  return (
    <span className="illus">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
      Illustrative visualisation{compact ? '' : ' · not a structural simulation'}
    </span>
  )
}
