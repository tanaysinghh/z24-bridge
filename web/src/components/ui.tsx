import { useRef } from 'react'
import type { ReactNode } from 'react'
import { useSeenOnce, useTweened } from '../hooks'

export function Section({ id, eyebrow, title, sub, children, aside }: { id?: string; eyebrow?: string; title: string; sub?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 pt-20 sm:pt-28" aria-labelledby={id ? `${id}-title` : undefined}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl">
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h2 id={id ? `${id}-title` : undefined} className="mt-3 text-[1.9rem] font-semibold leading-[1.1] tracking-[-0.02em] text-ink sm:text-[2.6rem]">
            {title}
          </h2>
          {sub && <p className="mt-4 text-[1.05rem] leading-relaxed text-muted sm:text-lg">{sub}</p>}
        </div>
        {aside}
      </div>
      <div className="mt-8 sm:mt-10">{children}</div>
    </section>
  )
}

export function Card({ children, className = '', accent = false, as: Tag = 'div' }: { children: ReactNode; className?: string; accent?: boolean; as?: 'div' | 'article' }) {
  return <Tag className={`card min-w-0 p-5 sm:p-7 ${accent ? 'card-accent' : ''} ${className}`}>{children}</Tag>
}

export function Label({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <div id={id} className="label">
      {children}
    </div>
  )
}

export function Big({ children, tone = 'ink', size = 'lg' }: { children: ReactNode; tone?: 'ink' | 'accent'; size?: 'xl' | 'lg' | 'md' }) {
  const sizes = { xl: 'text-[2.9rem] sm:text-[3.6rem]', lg: 'text-[2.4rem] sm:text-[2.9rem]', md: 'text-[1.9rem] sm:text-[2.3rem]' }
  return <div className={`figure mt-3 ${sizes[size]} ${tone === 'accent' ? 'text-accent' : 'text-ink'}`}>{children}</div>
}

export function CountUp({ value, digits = 1, suffix = '', scale = 1 }: { value: number; digits?: number; suffix?: string; scale?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const seen = useSeenOnce(ref)
  const v = useTweened(value * scale, seen, 1100)
  return (
    <span ref={ref} className="tnum">
      <span aria-hidden="true">{v.toFixed(digits)}{suffix}</span>
      <span className="sr-only">
        {(value * scale).toFixed(digits)}
        {suffix}
      </span>
    </span>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return <div className="mt-3 text-[0.94rem] leading-relaxed text-muted">{children}</div>
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'good' | 'warn' }) {
  const tones = {
    neutral: 'border-line bg-surface-2 text-ink-2',
    accent: 'border-accent-line bg-accent-soft text-accent-strong',
    good: 'border-good-line bg-good-soft text-good',
    warn: 'border-warn-line bg-warn-soft text-warn',
  }
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.82rem] font-semibold ${tones[tone]}`}>{children}</span>
}

export function Bar({ value, shown, tone = 'accent', label }: { value: number; shown?: boolean; tone?: 'accent' | 'muted' | 'good' | 'warn'; label: string }) {
  const tones = { accent: 'bg-accent', muted: 'bg-line-2', good: 'bg-good', warn: 'bg-warn' }
  const ref = useRef<HTMLDivElement>(null)
  const seen = useSeenOnce(ref, 0)
  const on = shown ?? seen
  const v = Math.max(0, Math.min(1, value))
  return (
    <div ref={ref} className="h-2.5 w-full overflow-hidden rounded-full bg-surface-3" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <div className={`bar-fill h-full w-full rounded-full ${tones[tone]}`} style={{ transform: `scaleX(${on ? v : 0})` }} />
    </div>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-[var(--radius-lg)] ${className}`} />
}
