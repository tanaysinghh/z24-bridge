import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react'
import { MAX_DSI, useStore } from './state/store'
import type { TabId } from './tabs'
import { useReducedMotion } from './hooks'
import { catalog } from './bridge/catalog'
import { R } from './data/results'
import { cancelSequence, resetAll, run } from './diagnosis'

type Step = { title: string; body: string; seconds: number; enter: () => void }

const DEMO_SAMPLE = 'c11-s8'

export function DemoTour({ goApp, goDashboard }: { goApp: (id: string) => void; goDashboard: (t?: TabId) => void }) {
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
    { title: 'The Z24 bridge', body: `A post-tensioned concrete box girder over the A1 motorway in Switzerland, ${s1} + ${s2} + ${s3} m. It was damaged on purpose in ${catalog.scenarios.length} controlled steps before demolition.`, seconds: 8, enter: () => (goApp('console'), st().setScene('z24'), resetAll(), st().setDetail('clean'), st().setTime('dusk')) },
    { title: 'Detail levels', body: 'Clean shows only the bridge. Standard adds part labels and the tendon layer; Technical adds dimensions, grid, coordinates, scale bar and compass.', seconds: 7, enter: () => st().setDetail('standard') },
    { title: 'Side elevation', body: 'The camera dollies into a true orthographic drawing. The span dimensions come from the dataset documentation; skew, deck width and clearance are labelled as assumptions.', seconds: 8, enter: () => (st().setDetail('clean'), st().setView('side')) },
    { title: 'Run a diagnosis', body: 'A held-out test recording from setup 8 goes to the analysis API. When the result arrives the camera pulls back, the predicted damage plays out, and the camera zooms in on the affected element.', seconds: 17, enter: () => void run({ kind: 'sample', id: DEMO_SAMPLE }) },
    { title: 'The diagnostic overlay', body: 'Elements are marked Sound, Warning or Critical from the predicted scenario probabilities. The locations are inferred from the damage type, not localised from the sensors.', seconds: 9, enter: () => undefined },
    { title: 'Predicted against true', body: 'The prediction, the true scenario and a Correct or Wrong badge, with severity, the maintenance tier and a model-based remaining-life estimate.', seconds: 8, enter: () => goApp('diagnose') },
    { title: 'The model council', body: 'Each architecture votes; the validation-weighted ensemble decides, and the hierarchical classifier checks the damage group.', seconds: 8, enter: () => (goApp('council'), window.dispatchEvent(new Event('vd:council-replay'))) },
    { title: 'How good is it', body: `On unseen test setups the deployed ensemble names the exact scenario for ${(100 * R.v2.test.segment).toFixed(1)}% of recordings and the damage group for ${(100 * R.v2.hierarchy.stage1).toFixed(1)}%. The dashboard shows where it errs.`, seconds: 9, enter: () => goDashboard('v2') },
    { title: 'An illustrative crossing', body: 'The same 17 scenarios drive a generic river crossing, not the Z24. At the end-of-service threshold the deck fails and the cars on it fall with it into the water, in slow motion.', seconds: 13, enter: () => (goApp('console'), cancelSequence(), st().setScene('crossing'), st().setSlowmo(true), window.setTimeout(() => useStore.getState().setDsi(MAX_DSI), 900)) },
    { title: 'Back to service', body: 'Reset returns the bridge to the reference state. Press Ctrl+K at any time to jump anywhere.', seconds: 5, enter: () => (st().setSlowmo(false), resetAll(), st().setScene('z24')) },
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
