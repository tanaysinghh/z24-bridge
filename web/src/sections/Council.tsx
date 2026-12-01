import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import type { Prediction } from '../api'
import { shortName } from '../data/results'
import { useStore } from '../state/store'
import { useReducedMotion } from '../hooks'
import { SectionHead } from '../ui/primitives'

const pct = (x: number) => `${(100 * x).toFixed(1)}%`
const FINAL = 6

function Spark({ probs, ens, onPick }: { probs: number[]; ens: number; onPick: (c: number) => void }) {
  const hoverClass = useStore((s) => s.hoverClass)
  const setHoverClass = useStore((s) => s.setHoverClass)
  const max = Math.max(...probs)
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 46, marginTop: 10 }} role="group" aria-label="Probability per scenario">
      {probs.map((p, c) => (
        <button
          key={c}
          type="button"
          title={`${shortName(c)}: ${pct(p)}`}
          aria-label={`${shortName(c)}: ${pct(p)}`}
          onMouseEnter={() => setHoverClass(c)}
          onMouseLeave={() => setHoverClass(null)}
          onClick={() => onPick(c)}
          style={{ flex: 1, minWidth: 0, height: `${Math.max(4, (p / max) * 100)}%`, padding: 0, border: 0, borderRadius: 2, background: c === ens ? 'var(--color-accent)' : hoverClass === c ? 'var(--color-ink-2)' : 'rgb(255 255 255 / 0.18)', transition: 'height 500ms var(--ease-out)' }}
        />
      ))}
    </div>
  )
}

export function Council({ p }: { p: Prediction | null }) {
  const reduced = useReducedMotion()
  const [step, setStep] = useState(FINAL)
  const [run, setRun] = useState(0)
  const setScenario = useStore((s) => s.setScenario)
  useEffect(() => {
    const replay = () => setRun((r) => r + 1)
    window.addEventListener('vd:council-replay', replay)
    return () => window.removeEventListener('vd:council-replay', replay)
  }, [])
  useEffect(() => {
    if (!p) return
    if (reduced) {
      setStep(FINAL)
      return
    }
    setStep(0)
    const timers = Array.from({ length: FINAL }, (_, i) => window.setTimeout(() => setStep(i + 1), 450 + i * 750))
    return () => timers.forEach(window.clearTimeout)
  }, [p, run, reduced])

  return (
    <section className="section" id="council" aria-labelledby="council-h">
      <SectionHead kicker="03 · Model council" title="How the models voted" id="council-h">
        Three architectures score the recording independently. Their seed-averaged probabilities are combined with validation weights, and a hierarchical classifier checks the damage group.
      </SectionHead>
      {!p ? (
        <div className="panel card" style={{ minHeight: 180, display: 'grid', placeItems: 'center', color: 'var(--color-muted)' }}>
          Run a diagnosis to convene the council.
        </div>
      ) : (
        <div className="panel card council">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
            <span className="sc">
              {p.agreement.models_agreeing} of {p.agreement.models_total} base models agree with the ensemble
            </span>
            <button type="button" className="btn" onClick={() => setRun((r) => r + 1)} disabled={reduced}>
              <RotateCcw size={16} /> Replay vote
            </button>
          </div>
          <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) 56px minmax(0, 1fr)', gap: 0, alignItems: 'center' }} data-stack>
            <div style={{ display: 'grid', gap: 12 }}>
              {p.agreement.models.map((m, i) => {
                const on = step > i
                return (
                  <div key={m.key} className="panel card" style={{ opacity: on ? 1 : 0.28, transform: on ? 'none' : 'translateX(-8px)', transition: 'opacity 400ms var(--ease-out), transform 400ms var(--ease-out), border-color 300ms', borderColor: on && m.agrees ? 'var(--color-accent-line)' : undefined }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <b>{m.name}</b>
                      <span className={`chip ${m.agrees ? 'chip-good' : m.agrees_group ? '' : 'chip-bad'}`}>{m.agrees ? '✓ agrees' : m.agrees_group ? '≈ same group' : '✕ dissents'}</span>
                    </div>
                    <div style={{ fontSize: 14, color: 'var(--color-ink-2)', marginTop: 6 }}>
                      Votes <b style={{ color: 'var(--color-ink)' }}>{m.scenario}</b> <span className="num">{pct(m.probability)}</span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>
                      Gives the ensemble's choice <span className="num">{pct(m.probability_of_ensemble_class)}</span>
                    </div>
                    <Spark probs={m.probabilities} ens={p.prediction.label} onPick={setScenario} />
                  </div>
                )
              })}
            </div>
            <svg viewBox="0 0 56 300" preserveAspectRatio="none" style={{ width: '100%', height: '100%', minHeight: 300 }} aria-hidden="true" className="desktop-only">
              {[50, 150, 250].map((y, i) => (
                <path key={y} d={`M0 ${y} C 30 ${y}, 26 150, 56 150`} fill="none" stroke={p.agreement.models[i]?.agrees ? '#5cc8e6' : 'rgb(255 255 255 / 0.25)'} strokeWidth={1.6} pathLength={1} strokeDasharray="1" strokeDashoffset={step >= 4 ? 0 : 1} style={{ transition: `stroke-dashoffset 700ms var(--ease-out) ${i * 90}ms` }} />
              ))}
            </svg>
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="panel card" style={{ opacity: step >= 5 ? 1 : 0.25, transition: 'opacity 500ms var(--ease-out)', borderColor: 'var(--color-accent-line)' }}>
                <span className="sc">Ensemble verdict · {p.prediction.method}</span>
                <div style={{ fontSize: 24, fontWeight: 600, margin: '6px 0 2px' }}>{p.prediction.scenario}</div>
                <div className="num" style={{ fontSize: 28, color: 'var(--color-accent-strong)' }}>
                  {pct(p.prediction.probability)}
                </div>
                <div style={{ fontSize: 13, color: 'var(--color-muted)' }}>{p.prediction.group} group</div>
              </div>
              {p.hierarchy && (
                <div className="panel card" style={{ opacity: step >= 6 ? 1 : 0.25, transition: 'opacity 500ms var(--ease-out)' }}>
                  <span className="sc">Hierarchical check</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 14 }}>
                    <span className="chip">Stage 1</span>
                    <b>{p.hierarchy.group.name}</b>
                    <span className="num" style={{ color: 'var(--color-muted)' }}>
                      {pct(p.hierarchy.group.probability)}
                    </span>
                    <span aria-hidden="true">→</span>
                    <span className="chip">Specialist</span>
                    <b>{p.hierarchy.scenario.name}</b>
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <span className={`chip ${p.agreement.hierarchy_agrees ? 'chip-good' : 'chip-bad'}`}>{p.agreement.hierarchy_agrees ? '✓ hierarchy agrees' : p.agreement.hierarchy_group_agrees ? '≈ same group only' : '✕ hierarchy disagrees'}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
