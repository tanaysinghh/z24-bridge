import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ChevronsDown, Eye, Gauge, Layers, Pause, Play, RotateCcw, ScanLine, SlidersHorizontal, Snail, Clapperboard, X } from 'lucide-react'
import { catalog, scenarioByLabel } from '../bridge/catalog'
import { live, MAX_DSI, TIMES, useStore, VIEWS } from '../state/store'
import type { View } from '../state/store'
import { R, shortName, tierIndex } from '../data/results'
import { PARTS } from '../parts'
import { Illustrative, TIER_HEX, TierBadge } from '../ui/primitives'
import { useElapsed } from '../hooks'
import { EXAGGERATION } from '../scene/dims'

function useTicker(hz = 10) {
  const [, set] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => set((n) => n + 1), 1000 / hz)
    return () => window.clearInterval(id)
  }, [hz])
}

function Readout() {
  const dsi = useStore((s) => s.dsi)
  const label = useStore((s) => s.scenario)
  const prediction = useStore((s) => s.prediction)
  const s = scenarioByLabel.get(label)
  const kind = s?.damage.kind
  const exaggerated = kind === 'settlement' || kind === 'tilt' || kind === 'landslide' || kind === 'hinge' || (s && s.label >= 10)
  const truth = prediction?.truth
  const correct = truth ? truth.label === prediction?.prediction.label : null
  return (
    <section className="glass hud-readout" aria-label="Bridge state">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span className="sc">{prediction ? 'Predicted state' : 'Displayed state'}</span>
        <span className="chip">
          #{String(label).padStart(2, '0')} · {s?.group}
        </span>
      </div>
      <h1>{s?.name}</h1>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, marginTop: 10 }}>
        <div>
          <span className="sc">DSI</span>
          <div className="dsi-big" style={{ color: TIER_HEX[tierIndex(dsi)] }}>
            {dsi.toFixed(2)}
          </div>
        </div>
        <div style={{ paddingBottom: 6 }}>
          <TierBadge dsi={dsi} />
        </div>
      </div>
      {prediction && truth && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <span className={`badge ${correct ? 'badge-good' : 'badge-bad'}`}>
            {correct ? '✓ Correct' : '✕ Wrong'}
          </span>
          <span style={{ fontSize: 13, color: 'var(--color-ink-2)' }}>True: {truth.scenario}</span>
        </div>
      )}
      <Illustrative compact />
      <p className="hud-note">
        DSI 1 marks the end of service in the degradation model, not a predicted collapse.
        {exaggerated ? ` Displacements exaggerated ×${EXAGGERATION} or more for visibility.` : ''}
      </p>
    </section>
  )
}

function Compass() {
  useTicker(15)
  const deg = (live.heading * 180) / Math.PI
  return (
    <div className="glass compass" aria-hidden="true">
      <svg viewBox="0 0 100 100" width="96" height="96">
        <circle cx="50" cy="50" r="44" fill="none" stroke="rgb(255 255 255 / 0.14)" />
        <circle cx="50" cy="50" r="30" fill="none" stroke="rgb(255 255 255 / 0.07)" />
        {Array.from({ length: 36 }, (_, i) => (
          <line key={i} x1="50" y1="7" x2="50" y2={i % 9 === 0 ? 14 : 10} stroke="rgb(255 255 255 / 0.3)" transform={`rotate(${i * 10} 50 50)`} />
        ))}
        <g transform={`rotate(${-deg} 50 50)`}>
          <path d="M50 18 L55 50 L50 46 L45 50 Z" fill="#5cc8e6" />
          <path d="M50 82 L55 50 L50 54 L45 50 Z" fill="rgb(255 255 255 / 0.35)" />
          <text x="50" y="27" textAnchor="middle" fontSize="8" fill="#e8edf4" fontFamily="IBM Plex Mono">
            K
          </text>
        </g>
        <text x="50" y="98" textAnchor="middle" fontSize="7.5" fill="#94a0b2" fontFamily="IBM Plex Mono">
          {String(Math.round((deg + 360) % 360)).padStart(3, '0')}°
        </text>
      </svg>
    </div>
  )
}

function niceMeters(m: number) {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200]
  return steps.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a), 1)
}

function Instruments() {
  useTicker(8)
  const fallback = useStore((s) => s.fallback)
  const view = useStore((s) => s.view)
  const quality = useStore((s) => s.quality)
  const fps = useStore((s) => s.fps)
  const [x, y, z] = live.cameraPos
  const [tx, ty, tz] = live.cameraTarget
  const meters = niceMeters(live.metersPerPx * 100)
  const px = meters / Math.max(1e-6, live.metersPerPx)
  if (fallback)
    return (
      <div className="hud-instruments">
        <div className="glass readout">
          <div>
            RENDER <b>STATIC FALLBACK</b>
          </div>
          <div>WebGL is unavailable or the device is too weak.</div>
          <div>Simplified elevation; 3D views disabled.</div>
        </div>
      </div>
    )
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
        <div style={{ marginTop: 4, color: 'var(--color-faint)' }}>DRAG orbit · CTRL+WHEEL zoom</div>
        <div className="scalebar" style={{ marginTop: 6 }}>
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
      <div className="slider-ticks" aria-hidden="false">
        {SORTED.map((s) => (
          <button key={s.label} type="button" style={{ left: `${(s.dsi / MAX_DSI) * 100}%` }} aria-current={s.label === scenario} aria-label={`${s.name}, DSI ${s.dsi.toFixed(2)}`} title={`${s.name} · DSI ${s.dsi.toFixed(2)}`} onClick={() => setScenario(s.label)} />
        ))}
        {expected !== undefined && <span className="slider-marker" style={{ left: `calc(${(expected / MAX_DSI) * 100}% + 0px)` }} />}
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

function Dock() {
  const scenario = useStore((s) => s.scenario)
  const setScenario = useStore((s) => s.setScenario)
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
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
  const ghost = useStore((s) => s.ghost)
  const setGhost = useStore((s) => s.setGhost)
  const prediction = useStore((s) => s.prediction)
  const resetScene = useStore((s) => s.resetScene)
  const replay = useStore((s) => s.replayCollapse)
  const [more, setMore] = useState(false)
  const quick: View[] = ['aerial', 'side', 'section', 'under', 'tour', 'focus']
  return (
    <section className="glass dock" aria-label="Scene controls">
      <DsiSlider />
      <div className="dock-row">
        <label className="sr-only" htmlFor="scenario">
          Scenario
        </label>
        <select id="scenario" className="select" value={scenario} onChange={(e) => setScenario(Number(e.target.value))} style={{ minWidth: 0, flex: '1 1 220px', maxWidth: 300 }}>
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
          <select className="select" aria-label="More views" value={quick.includes(view) ? '' : view} onChange={(e) => e.target.value && setView(e.target.value as View)} style={{ minHeight: 34, border: 0, background: 'transparent', paddingRight: 28, fontSize: 13, color: quick.includes(view) ? 'var(--color-muted)' : 'var(--color-ink)' }}>
            <option value="">More…</option>
            {VIEWS.filter((v) => !quick.includes(v.id)).map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <span className="spacer desktop-only" />
        <div className="seg desktop-only" role="group" aria-label="Time of day">
          {TIMES.map((t) => (
            <button key={t.id} type="button" aria-pressed={time === t.id} onClick={() => setTime(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-icon mobile-only" aria-expanded={more} aria-label="More controls" onClick={() => setMore((m) => !m)}>
          <SlidersHorizontal size={18} />
        </button>
      </div>
      <div className={`dock-row ${more ? '' : 'desktop-only'}`}>
        <div className="seg mobile-only" role="group" aria-label="Time of day">
          {TIMES.map((t) => (
            <button key={t.id} type="button" aria-pressed={time === t.id} onClick={() => setTime(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn" aria-pressed={ambient} onClick={() => setAmbient(!ambient)} title="Ambient motion: traffic, fog drift, camera drift (Space)">
          {ambient ? <Pause size={16} /> : <Play size={16} />} {ambient ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="btn" onClick={resetScene} title="Reset scene (R)">
          <RotateCcw size={16} /> Reset
        </button>
        <button type="button" className="btn" onClick={replay} title="Replay the end-of-service collapse illustration (C)">
          <Clapperboard size={16} /> Replay collapse
        </button>
        <button type="button" className="btn" aria-pressed={slowmo} onClick={() => setSlowmo(!slowmo)} title="Slow motion for the collapse">
          <Snail size={16} /> Slow-mo
        </button>
        <span className="spacer" />
        <button type="button" className="btn" aria-pressed={xray} onClick={toggleXray} title="See through the girder to the tendons (X)">
          <ScanLine size={16} /> X-ray
        </button>
        <button type="button" className="btn" aria-pressed={blueprint} onClick={toggleBlueprint} title="Technical drawing mode (B)">
          <Layers size={16} /> Blueprint
        </button>
        {prediction?.truth && (
          <button type="button" className="btn" aria-pressed={ghost} onClick={() => setGhost(!ghost)} title="Show the true state as a green ghost outline">
            <Eye size={16} /> True-state ghost
          </button>
        )}
      </div>
    </section>
  )
}

function Banner() {
  const dsi = useStore((s) => s.dsi)
  const phase = useStore((s) => s.collapsePhase)
  const slowmo = useStore((s) => s.slowmo)
  const tour = useStore((s) => s.tour)
  if (dsi < MAX_DSI - 1e-9 || tour) return null
  return (
    <div className="glass banner" role="status">
      <b>Illustrative visualisation.</b> DSI 1 is the end-of-service threshold of the degradation model, not a predicted collapse.{' '}
      {phase === 'idle' ? 'Replay collapse shows the illustrated end-of-service sequence.' : `The fall is choreographed with a physics engine for illustration${phase === 'falling' && slowmo ? ' · slow motion' : ''}.`}
    </div>
  )
}

function PartPanel() {
  const part = useStore((s) => s.selectedPart)
  const select = useStore((s) => s.selectPart)
  const setScenario = useStore((s) => s.setScenario)
  const hoverClass = useStore((s) => s.hoverClass)
  const setHoverClass = useStore((s) => s.setHoverClass)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (part) ref.current?.focus()
  }, [part])
  if (!part) return null
  const info = PARTS[part]
  return (
    <aside ref={ref} tabIndex={-1} className="glass part-panel" aria-label={`${info.title} details`} onKeyDown={(e) => e.key === 'Escape' && select(null)}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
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
            <button
              key={c}
              type="button"
              className="btn"
              style={{ justifyContent: 'space-between', background: hoverClass === c ? 'var(--color-accent-soft)' : undefined }}
              onMouseEnter={() => setHoverClass(c)}
              onMouseLeave={() => setHoverClass(null)}
              onClick={() => setScenario(c)}
            >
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

function Tooltip() {
  const part = useStore((s) => s.hoverPart)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  useEffect(() => {
    const move = (e: PointerEvent) => setPos({ x: e.clientX, y: e.clientY })
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [])
  if (!part) return null
  return (
    <div className="glass tooltip" style={{ left: pos.x, top: pos.y }} role="tooltip">
      <b>{PARTS[part].title}</b>
      <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>Click for details</div>
    </div>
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
          {mode === 'waking' ? 'The serverless function is starting and loading its runtime. This usually takes a few seconds.' : 'Filtering, windowing and scoring with WaveNet, InceptionTime and MiniRocket.'}
        </span>
      </div>
    </div>
  )
}

export function HeroHUD({ wake }: { wake: 'waking' | 'running' | null }) {
  const [hidden, setHidden] = useState(false)
  const tour = useStore((s) => s.tour)
  const cueTarget = useMemo(() => '#diagnose', [])
  return (
    <div className="hero" id="console">
      <Readout />
      <Instruments />
      <Banner />
      {!hidden && <Dock />}
      <PartPanel />
      <Tooltip />
      <WakeOverlay key={wake ?? "idle"} mode={wake} />
      <button type="button" className="btn btn-icon mobile-only" style={{ position: 'absolute', right: 12, bottom: 12 }} aria-label={hidden ? 'Show controls' : 'Hide controls'} onClick={() => setHidden((h) => !h)}>
        {hidden ? <Gauge size={18} /> : <ChevronsDown size={18} />}
      </button>
      {!tour && (
        <a className="scroll-cue" href={cueTarget}>
          <ArrowDown size={14} /> Scroll to analysis
        </a>
      )}
    </div>
  )
}
