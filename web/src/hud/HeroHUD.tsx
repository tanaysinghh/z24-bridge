import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ChevronsDown, Clapperboard, Eye, EyeOff, FastForward, Gauge, Layers, MoreHorizontal, Pause, Play, RotateCcw, ScanLine, Snail, X } from 'lucide-react'
import { catalog, END_OF_SERVICE, scenarioByLabel } from '../bridge/catalog'
import { atEndOfService, DETAILS, live, MAX_DSI, SCENES, TIMES, useStore, VIEWS } from '../state/store'
import type { SceneId, View } from '../state/store'
import { R, shortName, tierIndex } from '../data/results'
import { partsFor } from '../parts'
import { Illustrative, TIER_HEX, TierBadge } from '../ui/primitives'
import { useElapsed, useTweened } from '../hooks'
import { EXAGGERATION } from '../scene/dims'
import { sceneDef } from '../scene/defs'
import { assess, assessTruth, elementName, MECH_LABEL, STATUS_HEX, STATUS_LABEL, THRESHOLDS } from '../overlay/mapping'
import type { Status } from '../overlay/mapping'
import { cancelSequence, replaySequence, resetAll, skipSequence } from '../diagnosis'
import { seqClock } from '../state/seq'
import { LabelLayer } from './LabelLayer'

const pct = (x: number, d = 0) => `${(100 * x).toFixed(d)}%`
const RUNNING = ['pullback', 'playback', 'collapse', 'zoomin', 'overlay']

function useNarrow() {
  const [n, setN] = useState(() => window.matchMedia('(max-width: 760px)').matches)
  useEffect(() => {
    const m = window.matchMedia('(max-width: 760px)')
    const on = () => setN(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return n
}

function useTicker(hz = 10) {
  const [, set] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => set((n) => n + 1), 1000 / hz)
    return () => window.clearInterval(id)
  }, [hz])
}

export function StatusIcon({ status, size = 14 }: { status: Status; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 3, 'aria-hidden': true as const }
  if (status === 'sound')
    return (
      <svg {...common}>
        <path d="M20 6 9 17l-5-5" />
      </svg>
    )
  if (status === 'warning')
    return (
      <svg {...common}>
        <path d="M12 7v6M12 17h.01" />
      </svg>
    )
  return (
    <svg {...common}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  )
}

function CrossingChip() {
  const scene = useStore((s) => s.scene)
  if (scene !== 'crossing') return null
  return <span className="chip chip-warn">Illustrative crossing, not the Z24</span>
}

function Readout() {
  const dsi = useStore((s) => s.dsi)
  const label = useStore((s) => s.scenario)
  const prediction = useStore((s) => s.prediction)
  const scene = useStore((s) => s.scene)
  const detail = useStore((s) => s.detail)
  const s = scenarioByLabel.get(label)
  const kind = s?.damage.kind
  const exaggerated = kind === 'settlement' || kind === 'tilt' || kind === 'landslide' || kind === 'hinge' || (s && s.label >= 10)
  const factor = EXAGGERATION * sceneDef(scene).dispK
  const fromPrediction = prediction?.prediction.label === label
  const annot = useStore((st) => st.annotView)
  const narrow = useNarrow()
  if (narrow || annot === 'side' || annot === 'plan' || annot === 'section')
    return (
      <section className="glass hud-readout hud-readout-compact" aria-label="Bridge state">
        <div className="readout-line">
          <b>{s?.name}</b>
          <span className="num" style={{ color: TIER_HEX[tierIndex(dsi)] }}>
            DSI {dsi.toFixed(2)}
          </span>
          <TierBadge dsi={dsi} />
        </div>
        <div className="readout-tags">
          <CrossingChip />
          <Illustrative compact />
          <span className="hud-note-inline">DSI {END_OF_SERVICE.toFixed(0)} = end of service, not a predicted collapse</span>
        </div>
      </section>
    )
  return (
    <section className="glass hud-readout" aria-label="Bridge state">
      <div className="readout-top">
        <span className="sc">{fromPrediction ? 'Predicted state' : 'Displayed state'}</span>
        {detail !== 'clean' && (
          <span className="chip">
            #{String(label).padStart(2, '0')} · {s?.group}
          </span>
        )}
      </div>
      <h1>{s?.name}</h1>
      <div className="readout-dsi">
        <span className="sc">DSI</span>
        <span className="dsi-big" style={{ color: TIER_HEX[tierIndex(dsi)] }}>
          {dsi.toFixed(2)}
        </span>
        <TierBadge dsi={dsi} />
      </div>
      <div className="readout-tags">
        <CrossingChip />
        <Illustrative compact />
      </div>
      <p className="hud-note">
        DSI {END_OF_SERVICE.toFixed(0)} marks the end of service in the degradation model, not a predicted collapse.
        {exaggerated && detail !== 'clean' ? ` Displacements exaggerated ×${factor} or more for visibility.` : ''}
      </p>
    </section>
  )
}

function Compass() {
  useTicker(15)
  const deg = (live.heading * 180) / Math.PI
  return (
    <div className="glass compass" aria-hidden="true">
      <svg viewBox="0 0 100 100" width="88" height="88">
        <circle cx="50" cy="50" r="44" fill="none" stroke="rgb(255 255 255 / 0.14)" />
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} x1="50" y1="7" x2="50" y2={i % 3 === 0 ? 15 : 11} stroke="rgb(255 255 255 / 0.35)" transform={`rotate(${i * 30} 50 50)`} />
        ))}
        <g transform={`rotate(${-deg} 50 50)`}>
          <path d="M50 18 L55 50 L50 46 L45 50 Z" fill="#5cc8e6" />
          <path d="M50 82 L55 50 L50 54 L45 50 Z" fill="rgb(255 255 255 / 0.35)" />
        </g>
        <text x="50" y="97" textAnchor="middle" fontSize="9" fill="#c3ccd8" fontFamily="IBM Plex Mono">
          {String(Math.round((deg + 360) % 360)).padStart(3, '0')}°
        </text>
      </svg>
    </div>
  )
}

function niceMeters(m: number) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500]
  return steps.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a), 1)
}

function Instruments() {
  useTicker(8)
  const view = useStore((s) => s.view)
  const quality = useStore((s) => s.quality)
  const fps = useStore((s) => s.fps)
  const [x, y, z] = live.cameraPos
  const [tx, ty, tz] = live.cameraTarget
  const meters = niceMeters(live.metersPerPx * 100)
  const px = meters / Math.max(1e-6, live.metersPerPx)
  return (
    <div className="hud-instruments">
      <Compass />
      <div className="glass readout">
        <div>
          VIEW <b>{VIEWS.find((v) => v.id === view)?.label.toUpperCase()}</b>
          {live.ortho ? ' · ORTHO' : ''}
        </div>
        <div>
          CAM <b>{x.toFixed(1)}</b> <b>{y.toFixed(1)}</b> <b>{z.toFixed(1)}</b>
        </div>
        <div>
          TGT <b>{tx.toFixed(1)}</b> <b>{ty.toFixed(1)}</b> <b>{tz.toFixed(1)}</b>
        </div>
        <div>
          RENDER <b>{quality.toUpperCase()}</b> · <b>{fps}</b> FPS
        </div>
        <div className="scalebar">
          <i style={{ width: Math.min(160, Math.max(20, px)) }} />
          <span>{meters} m</span>
        </div>
      </div>
    </div>
  )
}

const SORTED = [...catalog.scenarios].sort((a, b) => a.dsi - b.dsi || a.label - b.label)

function DsiSlider() {
  const dsi = useStore((s) => s.dsi)
  const scenario = useStore((s) => s.scenario)
  const setDsi = useStore((s) => s.setDsi)
  const setScenario = useStore((s) => s.setScenario)
  const prediction = useStore((s) => s.prediction)
  const tiers = R.rul.tiers
  const expected = prediction?.severity.dsi.expected
  return (
    <div className="slider">
      <div className="slider-head">
        <label htmlFor="dsi" className="sc">
          Damage severity index
        </label>
        <span className="num" style={{ fontSize: 13, color: 'var(--color-ink-2)' }}>
          {expected !== undefined && <span style={{ color: 'var(--color-accent-strong)', marginRight: 12 }}>▼ model E[DSI] {expected.toFixed(2)}</span>}
          {dsi.toFixed(2)} / {MAX_DSI.toFixed(2)}
        </span>
      </div>
      <div className="slider-ticks">
        {SORTED.map((s) => (
          <button key={s.label} type="button" style={{ left: `${(s.dsi / MAX_DSI) * 100}%` }} aria-current={s.label === scenario} aria-label={`${s.name}, DSI ${s.dsi.toFixed(2)}`} title={`${s.name} · DSI ${s.dsi.toFixed(2)}`} onClick={() => setScenario(s.label)} />
        ))}
        {expected !== undefined && <span className="slider-marker" style={{ left: `${(expected / MAX_DSI) * 100}%` }} />}
      </div>
      <div className="slider-track" aria-hidden="true">
        {tiers.map((t, i) => (
          <i key={t.name} style={{ flex: Math.min(t.upper, MAX_DSI) - t.lower, background: TIER_HEX[i], opacity: 0.85 }} />
        ))}
      </div>
      <input id="dsi" type="range" min={0} max={MAX_DSI} step={0.01} value={dsi} onChange={(e) => setDsi(Number(e.target.value))} aria-valuetext={`DSI ${dsi.toFixed(2)}, ${scenarioByLabel.get(scenario)?.name}`} />
    </div>
  )
}

function MoreMenu({ close }: { close: () => void }) {
  const time = useStore((s) => s.time)
  const setTime = useStore((s) => s.setTime)
  const ambient = useStore((s) => s.ambient)
  const setAmbient = useStore((s) => s.setAmbient)
  const slowmo = useStore((s) => s.slowmo)
  const setSlowmo = useStore((s) => s.setSlowmo)
  const blueprint = useStore((s) => s.blueprint)
  const toggleBlueprint = useStore((s) => s.toggleBlueprint)
  const xray = useStore((s) => s.xray)
  const toggleXray = useStore((s) => s.toggleXray)
  const replay = useStore((s) => s.replayCollapse)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button')?.focus()
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement
      if (!ref.current?.contains(t) && !t.closest('[data-more-toggle]')) close()
    }
    window.addEventListener('pointerdown', onDown)
    return () => window.removeEventListener('pointerdown', onDown)
  }, [close])
  return (
    <div ref={ref} className="glass more-menu" role="dialog" aria-label="More scene controls" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <span className="sc">Time of day</span>
      <div className="seg" role="group" aria-label="Time of day">
        {TIMES.map((t) => (
          <button key={t.id} type="button" aria-pressed={time === t.id} onClick={() => setTime(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <span className="sc">Motion</span>
      <div className="more-grid">
        <button type="button" className="btn" aria-pressed={ambient} onClick={() => setAmbient(!ambient)}>
          {ambient ? <Pause size={16} /> : <Play size={16} />} {ambient ? 'Pause traffic' : 'Play traffic'}
        </button>
        <button type="button" className="btn" aria-pressed={slowmo} onClick={() => setSlowmo(!slowmo)}>
          <Snail size={16} /> Slow motion
        </button>
        <button type="button" className="btn" onClick={() => (cancelSequence(), replay(), close())}>
          <Clapperboard size={16} /> Replay collapse
        </button>
        <button type="button" className="btn" onClick={() => (resetAll(), close())}>
          <RotateCcw size={16} /> Reset scene
        </button>
      </div>
      <span className="sc">Layers</span>
      <div className="more-grid">
        <button type="button" className="btn" aria-pressed={xray} onClick={toggleXray}>
          <ScanLine size={16} /> X-ray tendons
        </button>
        <button type="button" className="btn" aria-pressed={blueprint} onClick={toggleBlueprint}>
          <Layers size={16} /> Blueprint
        </button>
      </div>
    </div>
  )
}

function SceneSwitch() {
  const scene = useStore((s) => s.scene)
  const setScene = useStore((s) => s.setScene)
  const pick = (id: SceneId) => {
    if (id === scene) return
    cancelSequence()
    setScene(id)
  }
  return (
    <div className="glass scene-switch" role="group" aria-label="Scene">
      <div className="seg">
        {SCENES.map((s) => (
          <button key={s.id} type="button" aria-pressed={scene === s.id} title={s.hint} onClick={() => pick(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function DetailSwitch() {
  const detail = useStore((s) => s.detail)
  const setDetail = useStore((s) => s.setDetail)
  return (
    <div className="seg" role="group" aria-label="Detail level">
      {DETAILS.map((d) => (
        <button key={d.id} type="button" aria-pressed={detail === d.id} title={d.hint} onClick={() => setDetail(d.id)}>
          {d.label}
        </button>
      ))}
    </div>
  )
}

function Dock() {
  const scenario = useStore((s) => s.scenario)
  const setScenario = useStore((s) => s.setScenario)
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const prediction = useStore((s) => s.prediction)
  const [more, setMore] = useState(false)
  const quick: View[] = ['aerial', 'side', 'section', 'under', 'focus']
  return (
    <section className="glass dock" aria-label="Scene controls">
      <DsiSlider />
      <div className="dock-row">
        <label className="sr-only" htmlFor="scenario">
          Scenario
        </label>
        <select id="scenario" className="select dock-scenario" value={scenario} onChange={(e) => setScenario(Number(e.target.value))}>
          {catalog.scenarios.map((s) => (
            <option key={s.label} value={s.label}>
              {String(s.label).padStart(2, '0')} · {s.name}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="view">
          Camera view
        </label>
        <select id="view" className="select mobile-only" value={view} onChange={(e) => setView(e.target.value as View)} style={{ flex: '1 1 140px' }}>
          {VIEWS.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
        <div className="seg desktop-only" role="group" aria-label="Camera view">
          {quick.map((id) => {
            const v = VIEWS.find((x) => x.id === id)!
            return (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} title={`${v.hint} (${v.key})`}>
                {v.label}
              </button>
            )
          })}
          <select className="select seg-select" aria-label="More views" value={quick.includes(view) ? '' : view} onChange={(e) => e.target.value && setView(e.target.value as View)}>
            <option value="">More…</option>
            {VIEWS.filter((v) => !quick.includes(v.id)).map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <span className="spacer" />
        {prediction && (
          <button type="button" className="btn" onClick={replaySequence} title="Play the diagnosis sequence again">
            <Clapperboard size={16} /> <span className="desktop-only">Replay sequence</span>
          </button>
        )}
        <DetailSwitch />
        <button type="button" className="btn btn-icon" data-more-toggle aria-expanded={more} aria-label="More scene controls" onClick={() => setMore((m) => !m)}>
          <MoreHorizontal size={18} />
        </button>
      </div>
      {more && <MoreMenu close={() => setMore(false)} />}
    </section>
  )
}

const STEPS: { id: string; label: string }[] = [
  { id: 'pullback', label: 'Pull back' },
  { id: 'playback', label: 'Damage' },
  { id: 'collapse', label: 'End of service' },
  { id: 'zoomin', label: 'Zoom in' },
  { id: 'overlay', label: 'Overlay' },
]

function SequenceBar() {
  const seq = useStore((s) => s.seq)
  const prediction = useStore((s) => s.prediction)
  if (!RUNNING.includes(seq) || !prediction) return null
  const plan = seqClock.plan
  const steps = STEPS.filter((s) => s.id !== 'collapse' || plan?.collapse)
  const idx = steps.findIndex((s) => s.id === seq)
  const lead = seq !== 'pullback'
  return (
    <section className="glass seq-bar" aria-label="Diagnosis sequence" aria-live="polite">
      <div className="seq-caption">
        {lead ? (
          <>
            <span className="sc">Predicted</span>
            <b>{prediction.prediction.scenario}</b>
            <span className="num seq-conf">{pct(prediction.prediction.probability, 0)} confidence</span>
          </>
        ) : (
          <>
            <span className="sc">Diagnosis received</span>
            <b>Framing the whole structure</b>
          </>
        )}
      </div>
      <ol className="seq-steps">
        {steps.map((s, i) => (
          <li key={s.id} aria-current={i === idx ? 'step' : undefined} className={i < idx ? 'done' : ''}>
            {s.label}
          </li>
        ))}
      </ol>
      <div className="seq-foot">
        <Illustrative compact />
        <span className="seq-note">Shows the predicted damage type. Not a simulation of the real bridge failing.</span>
        <button type="button" className="btn" onClick={skipSequence}>
          <FastForward size={16} /> Skip
        </button>
      </div>
    </section>
  )
}

function Legend() {
  const items: { s: Status; pattern: string }[] = [
    { s: 'sound', pattern: 'thin solid line' },
    { s: 'warning', pattern: 'dashed line' },
    { s: 'critical', pattern: 'double line, hatched' },
  ]
  return (
    <ul className="ov-legend" aria-label="Overlay legend">
      {items.map(({ s, pattern }) => (
        <li key={s}>
          <i className={`swatch swatch-${s}`} aria-hidden="true" />
          <span style={{ color: STATUS_HEX[s] }}>
            <StatusIcon status={s} size={12} />
          </span>
          <b>{STATUS_LABEL[s]}</b>
          <small>{pattern}</small>
        </li>
      ))}
    </ul>
  )
}

function OverlayCard() {
  const prediction = useStore((s) => s.prediction)
  const scene = useStore((s) => s.scene)
  const ghost = useStore((s) => s.ghost)
  const setGhost = useStore((s) => s.setGhost)
  const detail = useStore((s) => s.detail)
  if (!prediction) return null
  const results = assess(prediction.prediction.probabilities)
  const truth = prediction.truth ? assessTruth(prediction.truth.label) : null
  const wrong = !!prediction.truth && prediction.truth.label !== prediction.prediction.label
  const order: Status[] = ['critical', 'warning', 'sound']
  const rows = results.filter((r) => detail === 'technical' || r.status !== 'sound').sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.value - a.value)
  return (
    <section className="glass overlay-card" aria-label="Diagnostic overlay">
      <div className="readout-top">
        <span className="sc">Diagnostic overlay</span>
        <CrossingChip />
      </div>
      <Legend />
      {rows.length ? (
        <ul className="ov-rows">
          {rows.map((r) => {
            const t = truth?.find((x) => x.id === r.id)
            return (
              <li key={r.id}>
                <span className="ov-status" style={{ color: STATUS_HEX[r.status] }}>
                  <StatusIcon status={r.status} />
                  {STATUS_LABEL[r.status]}
                </span>
                <span className="ov-el">{elementName(scene, r.id)}</span>
                <span className="ov-why">
                  {r.top ? `${MECH_LABEL[r.top.mechanism]} · ${pct(r.top.mass)} of probability` : 'No predicted damage type'} · element DSI <span className="num">{r.value.toFixed(2)}</span>
                  {ghost && t && t.status !== r.status ? ` · true: ${STATUS_LABEL[t.status]}` : ''}
                </span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="ov-empty">Every element is Sound: the predicted damage types give no element a DSI of {THRESHOLDS.warning.toFixed(2)} or more.</p>
      )}
      {wrong && (
        <button type="button" className="btn" aria-pressed={ghost} onClick={() => setGhost(!ghost)}>
          {ghost ? <EyeOff size={16} /> : <Eye size={16} />} {ghost ? 'Hide true state' : 'Show true state'}
        </button>
      )}
      <p className="ov-honest">Locations are inferred from the predicted damage type, not localised from the sensors. Rule and thresholds: docs/diagnostic_mapping.md.</p>
      <div className="readout-tags">
        <Illustrative compact />
      </div>
      <p className="hud-note">DSI {END_OF_SERVICE.toFixed(0)} marks the end of service in the degradation model, not a predicted collapse.</p>
    </section>
  )
}

function Count({ value, digits = 2, suffix = '' }: { value: number; digits?: number; suffix?: string }) {
  const v = useTweened(value, true, 1100)
  return (
    <span className="num">
      {v.toFixed(digits)}
      {suffix}
    </span>
  )
}

function DiagnosisCard() {
  const p = useStore((s) => s.prediction)
  const sampleId = useStore((s) => s.sampleId)
  if (!p) return null
  const truth = p.truth
  const correct = truth ? truth.label === p.prediction.label : null
  const sev = p.severity
  const top = [...p.prediction.probabilities].sort((a, b) => b.probability - a.probability).slice(0, 4)
  return (
    <section className="glass diag-card" aria-label="Diagnosis result">
      <div className="readout-top">
        <span className="sc">Diagnosis{sampleId ? ` · ${sampleId}` : ''}</span>
        {truth && <span className={`badge ${correct ? 'badge-good' : 'badge-bad'}`}>{correct ? '✓ Correct' : '✕ Wrong'}</span>}
      </div>
      <h2>{p.prediction.scenario}</h2>
      <div className="diag-conf">
        <Count value={100 * p.prediction.probability} digits={1} suffix="%" /> <span>confidence</span>
      </div>
      {truth && (
        <p className="diag-truth">
          True scenario: <b>{truth.scenario}</b>
        </p>
      )}
      <div className="diag-grid">
        <div>
          <span className="sc">Expected DSI</span>
          <div className="diag-big" style={{ color: TIER_HEX[tierIndex(sev.dsi.expected)] }}>
            <Count value={sev.dsi.expected} />
          </div>
          <span className="diag-sub num">
            90% {sev.dsi.lower.toFixed(2)}–{sev.dsi.upper.toFixed(2)}
          </span>
        </div>
        <div>
          <span className="sc">Remaining life</span>
          <div className="diag-big">
            <Count value={p.rul.median} digits={0} /> <small>yr</small>
          </div>
          <span className="diag-sub num">
            {(100 * p.rul.interval).toFixed(0)}% {p.rul.lower.toFixed(0)}–{p.rul.upper.toFixed(0)} yr
          </span>
        </div>
      </div>
      <div className="diag-tier">
        <TierBadge dsi={sev.dsi.expected} name={sev.tier.name} />
        <p>
          {sev.tier.action} <b>{sev.tier.urgency}.</b>
        </p>
      </div>
      <div className="diag-agree">
        <span className="sc">Model agreement</span>
        <span className="num">
          {p.agreement.models_agreeing}/{p.agreement.models_total}
        </span>
      </div>
      <ul className="diag-probs" aria-label="Top class probabilities">
        {top.map((r) => (
          <li key={r.label}>
            <span>{shortName(r.label)}</span>
            <i>
              <b style={{ width: `${Math.max(2, r.probability * 100)}%`, background: r.label === p.prediction.label ? 'var(--color-accent)' : TIER_HEX[tierIndex(R.rul.dsi[r.label])] }} />
            </i>
            <span className="num">{pct(r.probability, 1)}</span>
          </li>
        ))}
      </ul>
      <div className="diag-actions">
        <button type="button" className="btn" onClick={replaySequence}>
          <Clapperboard size={16} /> Replay
        </button>
        <button type="button" className="btn" onClick={resetAll}>
          <RotateCcw size={16} /> Reset
        </button>
        <a className="btn btn-primary" href="#diagnose">
          Full analysis <ArrowDown size={14} />
        </a>
      </div>
      <p className="diag-foot">RUL is a model-based estimate from the severity ordering; it is not validated against real lifespans.</p>
    </section>
  )
}

function ResultBar() {
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const setOverlay = useStore((s) => s.setOverlay)
  const fallback = useStore((s) => s.fallback)
  const quick: View[] = ['focus', 'aerial', 'side', 'under']
  return (
    <section className="glass result-bar" aria-label="Result view controls">
      {!fallback && (
        <div className="seg" role="group" aria-label="Camera view">
          {quick.map((id) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
              {VIEWS.find((v) => v.id === id)!.label}
            </button>
          ))}
        </div>
      )}
      {!fallback && <DetailSwitch />}
      <button type="button" className="btn" onClick={() => setOverlay('off')}>
        <EyeOff size={16} /> Close overlay
      </button>
    </section>
  )
}

function Banner() {
  const dsi = useStore((s) => s.dsi)
  const phase = useStore((s) => s.collapsePhase)
  const slowmo = useStore((s) => s.slowmo)
  const tour = useStore((s) => s.tour)
  const seq = useStore((s) => s.seq)
  if (!atEndOfService(dsi) || tour || RUNNING.includes(seq) || seq === 'done') return null
  return (
    <div className="glass banner" role="status">
      <b>Illustrative visualisation.</b> DSI {END_OF_SERVICE.toFixed(0)} is the end-of-service threshold of the degradation model, not a predicted collapse.{' '}
      {phase === 'idle' ? 'Replay collapse shows the illustrated end-of-service sequence.' : `The fall is choreographed with a physics engine for illustration${phase === 'falling' && slowmo ? ' · slow motion' : ''}.`}
    </div>
  )
}

function PartPanel() {
  const part = useStore((s) => s.selectedPart)
  const scene = useStore((s) => s.scene)
  const select = useStore((s) => s.selectPart)
  const setScenario = useStore((s) => s.setScenario)
  const hoverClass = useStore((s) => s.hoverClass)
  const setHoverClass = useStore((s) => s.setHoverClass)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (part) ref.current?.focus()
  }, [part])
  const info = part ? partsFor(scene)[part] : undefined
  if (!part || !info) return null
  return (
    <aside ref={ref} tabIndex={-1} className="glass part-panel" aria-label={`${info.title} details`} onKeyDown={(e) => e.key === 'Escape' && select(null)}>
      <div className="readout-top">
        <span className="sc">Structural element</span>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={() => select(null)}>
          <X size={18} />
        </button>
      </div>
      <h2>{info.title}</h2>
      <p>{info.role}</p>
      <p style={{ color: 'var(--color-muted)' }}>{info.damage}</p>
      {info.scenarios.length > 0 && (
        <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
          <span className="sc">Matching scenarios · accuracy-v2 test recall</span>
          {info.scenarios.map((c) => (
            <button key={c} type="button" className="btn" style={{ justifyContent: 'space-between', background: hoverClass === c ? 'var(--color-accent-soft)' : undefined }} onMouseEnter={() => setHoverClass(c)} onMouseLeave={() => setHoverClass(null)} onClick={() => setScenario(c)}>
              <span>{shortName(c)}</span>
              <span className="num" style={{ color: 'var(--color-ink)' }}>
                {(100 * R.v2.test.recall[c]).toFixed(0)}%
              </span>
            </button>
          ))}
        </div>
      )}
      {info.illustrative && <p style={{ fontSize: 12.5, color: 'var(--color-faint)', marginTop: 10 }}>Position illustrative; the source documentation does not give the exact location.</p>}
    </aside>
  )
}

export function WakeOverlay({ mode }: { mode: 'waking' | 'running' | null }) {
  const elapsed = useElapsed()
  if (!mode) return null
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')
  return (
    <div className="wake" role="status" aria-live="polite">
      <div className="glass wake-card">
        <div className="radar" aria-hidden="true" />
        <span className="sc">{mode === 'waking' ? 'Analysis server' : 'Diagnosis in progress'}</span>
        <b style={{ fontSize: 17 }}>{mode === 'waking' ? 'Waking the analysis server' : 'Running the ensemble on the recording'}</b>
        <span className="num" style={{ fontSize: 22, color: 'var(--color-accent-strong)' }}>
          T+{mm}:{ss}
        </span>
        <span style={{ fontSize: 13, color: 'var(--color-muted)', maxWidth: 320 }}>
          {mode === 'waking' ? 'The serverless function is starting and loading its runtime. This usually takes a few seconds.' : 'Filtering, windowing and scoring with WaveNet, InceptionTime and MiniRocket. The bridge sequence plays when the result arrives.'}
        </span>
      </div>
    </div>
  )
}

export function HeroHUD({ wake }: { wake: 'waking' | 'running' | null }) {
  const [hidden, setHidden] = useState(false)
  const tour = useStore((s) => s.tour)
  const detail = useStore((s) => s.detail)
  const seq = useStore((s) => s.seq)
  const overlay = useStore((s) => s.overlay)
  const prediction = useStore((s) => s.prediction)
  const fallback = useStore((s) => s.fallback)
  const running = RUNNING.includes(seq)
  const showResult = !!prediction && overlay !== 'off' && (seq === 'overlay' || seq === 'done')
  return (
    <div className="hero" id="console" data-detail={detail}>
      <LabelLayer />
      {showResult ? <OverlayCard /> : running ? null : <Readout />}
      {detail === 'technical' && !fallback && !running && <Instruments />}
      {!running && <SceneSwitch />}
      <Banner />
      {running ? <SequenceBar /> : showResult ? seq === 'done' && <ResultBar /> : !hidden && <Dock />}
      {showResult && <DiagnosisCard />}
      {!running && <PartPanel />}
      <WakeOverlay key={wake ?? 'idle'} mode={wake} />
      {!running && !showResult && (
        <button type="button" className="btn btn-icon mobile-only hud-hide" aria-label={hidden ? 'Show controls' : 'Hide controls'} onClick={() => setHidden((h) => !h)}>
          {hidden ? <Gauge size={18} /> : <ChevronsDown size={18} />}
        </button>
      )}
      {!tour && !running && (
        <a className="scroll-cue" href="#diagnose">
          <ArrowDown size={14} /> Scroll to analysis
        </a>
      )}
    </div>
  )
}
