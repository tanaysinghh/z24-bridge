import { useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { CheckCircle2, Layers, XCircle } from 'lucide-react'
import type { Prediction } from '../api'
import { useSeenOnce, useTweened } from '../hooks'
import { Bar, Card, Label } from './ui'

const GROUP_ORDER = ['Healthy', 'Settlement', 'Foundation', 'Hinge', 'Tendon']

type View = { key: string; name: string; role: string; probs: number[]; pick: number; status: 'ensemble' | 'agree' | 'group' | 'disagree' }

function Num({ value, active }: { value: number; active: boolean }) {
  const v = useTweened(value * 100, active, 520)
  return <span className="tnum">{v.toFixed(1)}%</span>
}

export function ModelVotes({ r }: { r: Prediction }) {
  const box = useRef<HTMLDivElement>(null)
  const seen = useSeenOnce(box)
  const classes = [...r.prediction.probabilities].sort((a, b) => a.label - b.label)
  const ensembleProbs = classes.map((c) => c.probability)
  const views: View[] = [
    { key: 'ensemble', name: 'Ensemble', role: r.prediction.method, probs: ensembleProbs, pick: r.prediction.label, status: 'ensemble' },
    ...r.agreement.models.map((m) => ({
      key: m.key,
      name: m.name,
      role: 'Base model',
      probs: m.probabilities,
      pick: m.label,
      status: (m.agrees ? 'agree' : m.agrees_group ? 'group' : 'disagree') as View['status'],
    })),
  ]
  const [active, setActive] = useState('ensemble')
  const view = views.find((v) => v.key === active) ?? views[0]
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const truth = r.truth?.label

  const onKey = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const k = views.findIndex((v) => v.key === active)
    const n = (k + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + views.length) % views.length
    setActive(views[n].key)
    tabs.current[n]?.focus()
  }

  const nameOf = (label: number) => classes.find((c) => c.label === label)?.name ?? `Scenario ${label}`

  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Label>How the models voted</Label>
        <span className="text-[0.92rem] text-muted">
          {r.agreement.models_agreeing} of {r.agreement.models_total} base models pick the ensemble scenario
        </span>
      </div>
      <div role="tablist" aria-label="Model" className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {views.map((v, i) => {
          const on = v.key === active
          return (
            <button
              key={v.key}
              ref={(n) => {
                tabs.current[i] = n
              }}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls="votes-panel"
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(v.key)}
              onKeyDown={onKey}
              className={`group min-w-0 cursor-pointer rounded-[var(--radius-md)] border p-3.5 text-left sm:p-4 transition-[border-color,box-shadow,background-color,transform] duration-200 hover:-translate-y-0.5 ${on ? 'border-accent bg-accent-soft shadow-[0_0_0_1px_var(--color-accent)]' : 'border-line bg-surface hover:border-line-2 hover:shadow-[var(--shadow-lift)]'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-semibold text-ink">{v.name}</span>
                {v.status === 'ensemble' ? (
                  <Layers size={16} className="shrink-0 text-accent" aria-label="Combined vote" />
                ) : v.status === 'agree' ? (
                  <CheckCircle2 size={16} className="shrink-0 text-good" aria-label="Agrees with the ensemble" />
                ) : v.status === 'group' ? (
                  <span className="shrink-0 text-[0.78rem] font-semibold text-muted">same group</span>
                ) : (
                  <XCircle size={16} className="shrink-0 text-warn" aria-label="Disagrees with the ensemble" />
                )}
              </div>
              <div className="mt-2 truncate text-[0.95rem] text-ink-2" title={nameOf(v.pick)}>
                {nameOf(v.pick)}
              </div>
              <div className="figure mt-1 text-[1.35rem] text-ink">
                <Num value={v.probs[v.pick] ?? 0} active={seen} />
              </div>
              <div className="mt-1 text-[0.8rem] text-muted">
                {v.status === 'ensemble' ? 'combined probability' : v.status === 'agree' ? 'agrees with ensemble' : v.status === 'group' ? 'same group, other stage' : 'disagrees with ensemble'}
              </div>
            </button>
          )
        })}
      </div>
      <div ref={box} id="votes-panel" role="tabpanel" aria-label={`${view.name} probability for every scenario`} className="mt-6">
        <div className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-[0.85rem] text-muted">
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-2.5 w-5 rounded-full bg-accent" aria-hidden="true" /> {view.name} pick
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="rounded border border-ink px-1 text-[0.7rem] font-semibold text-ink">ENS</span> ensemble decision
          </span>
          {truth !== undefined && (
            <span className="inline-flex items-center gap-2">
              <span className="rounded border border-good px-1 text-[0.7rem] font-semibold text-good">TRUE</span> true scenario
            </span>
          )}
        </div>
        <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
          {GROUP_ORDER.map((g) => (
            <div key={g}>
              <div className="mb-2 text-[0.88rem] font-semibold text-ink-2">{g}</div>
              <div className="space-y-2">
                {classes
                  .filter((c) => c.group === g)
                  .map((c) => {
                    const p = view.probs[c.label] ?? 0
                    const isPick = c.label === view.pick
                    return (
                      <div key={c.label} className="grid grid-cols-[minmax(0,1fr)_3.6rem] items-center gap-x-3 gap-y-1 text-[0.92rem] sm:grid-cols-[minmax(0,13rem)_1fr_3.6rem]">
                        <span className={`flex min-w-0 items-center gap-1.5 sm:order-1 ${isPick ? 'font-semibold text-ink' : 'text-muted'}`}>
                          <span className="tnum font-mono text-[0.8rem] text-faint">{String(c.label).padStart(2, '0')}</span>
                          <span className="truncate" title={c.name}>
                            {c.name}
                          </span>
                          {c.label === r.prediction.label && <span className="shrink-0 rounded border border-ink px-1 text-[0.66rem] font-semibold text-ink">ENS</span>}
                          {c.label === truth && <span className="shrink-0 rounded border border-good px-1 text-[0.66rem] font-semibold text-good">TRUE</span>}
                        </span>
                        <span className="tnum text-right font-mono text-[0.85rem] text-ink-2 sm:order-3">
                          <Num value={p} active={seen} />
                        </span>
                        <div className="col-span-2 sm:order-2 sm:col-span-1">
                          <Bar value={p} shown={seen} tone={isPick ? 'accent' : 'muted'} label={`${view.name}: ${c.name} probability`} />
                        </div>
                      </div>
                    )
                  })}
              </div>
            </div>
          ))}
        </div>
        {r.hierarchy && (
          <p className="mt-6 text-[0.92rem] text-muted">
            The hierarchical classifier picks <b className="font-semibold text-ink-2">{r.hierarchy.scenario.name}</b> via the {r.hierarchy.group.name} group and {r.agreement.hierarchy_agrees ? 'agrees with' : r.agreement.hierarchy_group_agrees ? 'shares the group of' : 'differs from'} the ensemble.
          </p>
        )}
      </div>
    </Card>
  )
}
