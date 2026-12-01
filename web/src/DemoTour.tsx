import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react'
import { MAX_DSI, useStore } from './state/store'
import type { TabId } from './sections/Results'
import { useReducedMotion } from './hooks'
import type { Job } from './sections/Diagnose'
import { catalog } from './bridge/catalog'
import { R } from './data/results'

type Step = { title: string; body: string; seconds: number; enter: () => void }

const DEMO_SAMPLE = 'c11-s8'

export function DemoTour({ goTo, setTab, run }: { goTo: (id: string) => void; setTab: (t: TabId) => void; run: (j: Job) => Promise<void> }) {
  const active = useStore((s) => s.tour)
  const setTour = useStore((s) => s.setTour)
  const reduced = useReducedMotion()
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const [t, setT] = useState(0)
  const entered = useRef(-1)
  const st = () => useStore.getState()
  const [s1, s2, s3] = catalog.spans
  const steps: Step[] = [
    { title: 'The Z24 bridge', body: `A post-tensioned concrete box girder over the A1 motorway in Switzerland, ${s1} + ${s2} + ${s3} m. It was damaged on purpose in ${catalog.scenarios.length} controlled steps before demolition.`, seconds: 8, enter: () => (st().resetScene(), st().setTime('dusk'), goTo('console')) },
    { title: 'Side elevation', body: 'An orthographic elevation with the span dimensions read from the dataset documentation. Skew, deck width and clearance are labelled as assumptions.', seconds: 9, enter: () => st().setView('side') },
    { title: 'Inside the girder', body: `The cross-section shows the hollow box and the ${catalog.totalTendons} post-tensioning tendons in its two webs, the members the most severe scenarios damage.`, seconds: 9, enter: () => st().setView('section') },
    { title: 'Run a diagnosis', body: 'A held-out test recording from setup 8 goes to the analysis API. Three model families score it and the bridge moves into the predicted state.', seconds: 13, enter: () => (st().setView('obliqueL'), void run({ kind: 'sample', id: DEMO_SAMPLE })) },
    { title: 'Predicted against true', body: 'The prediction, the true scenario and a Correct or Wrong badge, with severity, the maintenance tier and a model-based remaining-life estimate.', seconds: 10, enter: () => goTo('diagnose') },
    { title: 'The model council', body: 'Each architecture votes; the validation-weighted ensemble decides, and the hierarchical classifier checks the damage group.', seconds: 10, enter: () => (goTo('council'), window.dispatchEvent(new Event('vd:council-replay'))) },
    { title: 'The signal', body: 'The band-passed acceleration plays back with its spectrum; the bridge vibrates in step with the trace.', seconds: 9, enter: () => (goTo('signal'), window.dispatchEvent(new Event('vd:signal-play'))) },
    { title: 'How good is it', body: `On unseen test setups the deployed ensemble names the exact scenario for ${(100 * R.v2.test.segment).toFixed(1)}% of recordings and the damage group for ${(100 * R.v2.hierarchy.stage1).toFixed(1)}%. The confusion matrix shows where it errs.`, seconds: 10, enter: () => (setTab('v2'), goTo('results')) },
    { title: 'End of service', body: 'At DSI 1 the console plays a choreographed collapse in slow motion. It is an illustration of the end-of-service threshold, not a predicted event.', seconds: 11, enter: () => (goTo('console'), st().setView('obliqueL'), st().setSlowmo(true), st().setDsi(MAX_DSI)) },
    { title: 'Back to service', body: 'Reset returns the bridge to the reference state. Press Ctrl+K at any time to jump anywhere in the console.', seconds: 5, enter: () => (st().setSlowmo(false), st().resetScene()) },
  ]
  const total = steps.reduce((a, s) => a + s.seconds, 0)
  useEffect(() => {
    if (!active) {
      entered.current = -1
      return
    }
    if (entered.current !== i) {
      entered.current = i
      steps[i].enter()
      setT(0)
    }
  }, [active, i])
  useEffect(() => {
    if (active) {
      setI(0)
      setPaused(false)
    }
  }, [active])
  useEffect(() => {
    if (!active || paused || reduced) return
    const id = window.setInterval(() => {
      setT((x) => {
        const nx = x + 0.1
        if (nx >= steps[i].seconds) {
          if (i < steps.length - 1) setI(i + 1)
          else setTour(false)
          return 0
        }
        return nx
      })
    }, 100)
    return () => window.clearInterval(id)
  }, [active, paused, reduced, i])
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTour(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, setTour])
  if (!active) return null
  const elapsed = steps.slice(0, i).reduce((a, s) => a + s.seconds, 0) + t
  const step = steps[i]
  return (
    <div className="glass tour-card" role="region" aria-label="Guided demo" aria-live="polite">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <span className="sc">
          Guided demo · {i + 1} / {steps.length}
          {reduced ? ' · manual steps (reduced motion)' : ` · ${Math.round(elapsed)} / ${total} s`}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn-icon" aria-label="Previous step" disabled={i === 0} onClick={() => setI(i - 1)}>
            <ChevronLeft size={16} />
          </button>
          {!reduced && (
            <button type="button" className="btn btn-icon" aria-label={paused ? 'Resume' : 'Pause'} onClick={() => setPaused((p) => !p)}>
              {paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
          )}
          <button type="button" className="btn btn-icon" aria-label="Next step" onClick={() => (i < steps.length - 1 ? setI(i + 1) : setTour(false))}>
            <ChevronRight size={16} />
          </button>
          <button type="button" className="btn btn-icon" aria-label="Exit demo" onClick={() => setTour(false)}>
            <X size={16} />
          </button>
        </div>
      </div>
      <b style={{ fontSize: 18 }}>{step.title}</b>
      <p style={{ margin: 0, color: 'var(--color-ink-2)', fontSize: 15 }}>{step.body}</p>
      <div className="tour-progress" aria-hidden="true">
        <i style={{ width: `${(elapsed / total) * 100}%` }} />
      </div>
    </div>
  )
}
