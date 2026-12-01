import { useMemo, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { AlertTriangle, Download, FileUp, Play } from 'lucide-react'
import { MAX_BODY_BYTES } from '../api'
import type { Prediction, SampleIndex } from '../api'
import { scenarioByLabel } from '../bridge/catalog'
import { GROUP_NAMES, R, shortName, tierIndex } from '../data/results'
import { useStore } from '../state/store'
import { SectionHead, TIER_HEX, TierBadge } from '../ui/primitives'

export type Job = { kind: 'sample'; id: string } | { kind: 'file'; file: File; fs?: number }

const pct = (x: number, d = 1) => `${(100 * x).toFixed(d)}%`

function SamplePicker({ samples, error, chosen, setChosen }: { samples: SampleIndex | null; error: string | null; chosen: string | null; setChosen: (id: string) => void }) {
  const [group, setGroup] = useState<string>('All')
  const [setup, setSetup] = useState<number | 'all'>('all')
  if (error) return <p className="note">{error}</p>
  if (!samples)
    return (
      <div className="sample-grid" aria-busy="true">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="sample scanning" style={{ height: 52 }} />
        ))}
      </div>
    )
  const list = samples.samples.filter((s) => (group === 'All' || s.group === group) && (setup === 'all' || s.setup === setup))
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <div className="seg" role="group" aria-label="Damage group filter" style={{ flexWrap: 'wrap' }}>
          {['All', ...GROUP_NAMES].map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>
              {g}
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Test setup filter">
          {(['all', 8, 9] as const).map((s) => (
            <button key={s} type="button" aria-pressed={setup === s} onClick={() => setSetup(s)}>
              {s === 'all' ? 'Both setups' : `Setup ${s}`}
            </button>
          ))}
        </div>
      </div>
      <div className="sample-grid" role="group" aria-label="Built-in test recordings">
        {list.map((s) => (
          <button key={s.id} type="button" className="sample" aria-pressed={chosen === s.id} onClick={() => setChosen(s.id)}>
            <span>{shortName(s.label)}</span>
            <small>
              setup {s.setup} · segment {s.segment_id} · {s.duration_s.toFixed(0)} s
            </small>
          </button>
        ))}
      </div>
      <p className="caption" style={{ marginTop: 0 }}>
        {samples.note}
      </p>
    </div>
  )
}

function Upload({ onRun, busy }: { onRun: (j: Job) => void; busy: boolean }) {
  const [file, setFile] = useState<File | null>(null)
  const [fs, setFs] = useState('')
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const tooBig = file ? file.size > MAX_BODY_BYTES : false
  const pick = (f: File | undefined | null) => f && setFile(f)
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    pick(e.dataTransfer.files[0])
  }
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <button type="button" className={`drop${over ? ' over' : ''}`} onClick={() => input.current?.click()} onDragOver={(e) => (e.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        <FileUp size={22} aria-hidden="true" />
        <b>{file ? file.name : 'Drop a recording or choose a file'}</b>
        <span style={{ fontSize: 13, color: 'var(--color-muted)' }}>{file ? `${(file.size / 1024).toFixed(0)} KB` : '.csv, .txt, .npy or .mat · 5 channels (22-26), all 27, or channel 22 alone'}</span>
      </button>
      <input ref={input} type="file" accept=".csv,.txt,.npy,.mat" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <div style={{ display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap' }}>
        <label style={{ display: 'grid', gap: 4, fontSize: 13, color: 'var(--color-ink-2)' }}>
          Sampling rate (Hz, optional)
          <input className="select" style={{ backgroundImage: 'none', padding: '0 12px', width: 180 }} inputMode="decimal" placeholder="100 if left blank" value={fs} onChange={(e) => setFs(e.target.value)} />
        </label>
        <button type="button" className="btn btn-primary" disabled={!file || busy || tooBig} onClick={() => file && onRun({ kind: 'file', file, fs: fs ? Number(fs) : undefined })}>
          <Play size={16} /> Run diagnosis
        </button>
      </div>
      {tooBig && (
        <p className="note" role="alert">
          <AlertTriangle size={14} style={{ verticalAlign: '-2px' }} /> This file is {(file!.size / 1024 / 1024).toFixed(1)} MB. The API now runs as a Vercel function, which accepts request bodies up to 4.5 MB. Save it as .npy (binary, about 2.5× smaller than CSV) or upload a shorter excerpt.
        </p>
      )}
      <p className="caption" style={{ marginTop: 0 }}>
        Example files from test setup 8:{' '}
        {[
          ['z24_test_setup8_scenario00_ch22-26.csv', 'reference'],
          ['z24_test_setup8_scenario04_ch22-26.csv', 'pier −80 mm'],
          ['z24_test_setup8_scenario11_ch22-26.csv', 'hinge'],
          ['z24_test_setup8_scenario16_ch22-26.csv', '6 tendons'],
        ].map(([f, l], i) => (
          <span key={f}>
            {i ? ' · ' : ''}
            <a href={`/samples/${f}`} download>
              <Download size={12} style={{ verticalAlign: '-1px' }} /> {l}
            </a>
          </span>
        ))}
      </p>
    </div>
  )
}

function ProbChart({ p }: { p: Prediction }) {
  const hoverClass = useStore((s) => s.hoverClass)
  const setHoverClass = useStore((s) => s.setHoverClass)
  const setScenario = useStore((s) => s.setScenario)
  const scenario = useStore((s) => s.scenario)
  const [sorted, setSorted] = useState(true)
  const rows = useMemo(() => {
    const r = [...p.prediction.probabilities]
    return sorted ? r.sort((a, b) => b.probability - a.probability) : r
  }, [p, sorted])
  const max = Math.max(...rows.map((r) => r.probability))
  return (
    <div className="panel card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <span className="sc">Class probabilities · click a class to show it on the bridge</span>
        <div className="seg" role="group" aria-label="Sort">
          <button type="button" aria-pressed={sorted} onClick={() => setSorted(true)}>
            By probability
          </button>
          <button type="button" aria-pressed={!sorted} onClick={() => setSorted(false)}>
            By scenario
          </button>
        </div>
      </div>
      <div style={{ display: 'grid', gap: 3 }}>
        {rows.map((r) => {
          const isPred = r.label === p.prediction.label
          const isTrue = p.truth?.label === r.label
          const lit = hoverClass === r.label || scenario === r.label
          return (
            <button
              key={r.label}
              type="button"
              onMouseEnter={() => setHoverClass(r.label)}
              onMouseLeave={() => setHoverClass(null)}
              onFocus={() => setHoverClass(r.label)}
              onBlur={() => setHoverClass(null)}
              onClick={() => setScenario(r.label)}
              aria-label={`${r.name}: ${pct(r.probability)}${isPred ? ', predicted' : ''}${isTrue ? ', true scenario' : ''}`}
              style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 210px) 1fr 64px', alignItems: 'center', gap: 10, padding: '4px 6px', border: 0, borderRadius: 6, background: lit ? 'rgb(92 200 230 / 0.08)' : 'transparent', textAlign: 'left' }}
            >
              <span style={{ fontSize: 13.5, color: isPred || isTrue ? 'var(--color-ink)' : 'var(--color-ink-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {shortName(r.label)}
                {isPred && <span className="tag">PRED</span>}
                {isTrue && <span className="tag" style={{ color: 'var(--color-good)', borderColor: 'rgb(76 195 154 / 0.45)', background: 'var(--color-good-soft)' }}>TRUE</span>}
              </span>
              <span style={{ height: 10, borderRadius: 3, background: 'rgb(255 255 255 / 0.05)', overflow: 'hidden' }}>
                <span style={{ display: 'block', height: '100%', width: `${(r.probability / max) * 100}%`, background: isPred ? 'var(--color-accent)' : TIER_HEX[tierIndex(R.rul.dsi[r.label])], opacity: isPred ? 1 : 0.55, transition: 'width 600ms var(--ease-out)' }} />
              </span>
              <span className="num" style={{ fontSize: 13, textAlign: 'right' }}>
                {pct(r.probability)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Windows({ p }: { p: Prediction }) {
  const setHoverClass = useStore((s) => s.setHoverClass)
  return (
    <div className="panel card">
      <span className="sc">Per-window decisions · {p.input.n_windows} windows</span>
      <div style={{ display: 'flex', gap: 3, marginTop: 10, flexWrap: 'wrap' }}>
        {p.windows.map((w, i) => (
          <span
            key={i}
            title={`${w.start_s.toFixed(0)} s: ${w.scenario} (${pct(w.probability, 0)})`}
            onMouseEnter={() => setHoverClass(w.label)}
            onMouseLeave={() => setHoverClass(null)}
            style={{ flex: '1 1 40px', minWidth: 40, padding: '6px 6px', borderRadius: 6, fontSize: 11.5, background: w.label === p.prediction.label ? 'var(--color-accent-soft)' : 'rgb(255 255 255 / 0.04)', border: `1px solid ${w.label === p.prediction.label ? 'var(--color-accent-line)' : 'var(--color-line)'}`, color: 'var(--color-ink-2)' }}
          >
            <span className="num" style={{ color: 'var(--color-faint)' }}>
              {w.start_s.toFixed(0)}s
            </span>
            <br />
            {shortName(w.label)}
          </span>
        ))}
      </div>
    </div>
  )
}

function Hierarchy({ p }: { p: Prediction }) {
  const h = p.hierarchy
  if (!h) return null
  const groups = Object.entries(h.group.probabilities).sort((a, b) => b[1] - a[1])
  return (
    <div className="panel card">
      <span className="sc">Hierarchical route · Stage 1 group, then specialist</span>
      <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
        {groups.map(([g, v]) => (
          <div key={g} style={{ display: 'grid', gridTemplateColumns: '110px 1fr 56px', gap: 10, alignItems: 'center', fontSize: 13.5 }}>
            <span style={{ color: g === h.group.name ? 'var(--color-ink)' : 'var(--color-ink-2)' }}>{g}</span>
            <span style={{ height: 8, borderRadius: 3, background: 'rgb(255 255 255 / 0.05)' }}>
              <span style={{ display: 'block', height: '100%', borderRadius: 3, width: `${v * 100}%`, background: g === h.group.name ? 'var(--color-accent)' : 'rgb(255 255 255 / 0.22)' }} />
            </span>
            <span className="num" style={{ textAlign: 'right' }}>
              {pct(v, 0)}
            </span>
          </div>
        ))}
      </div>
      <p style={{ fontSize: 13.5, color: 'var(--color-ink-2)', marginTop: 12 }}>
        Specialist for <b>{h.group.name}</b> picks <b>{h.scenario.name}</b> ({pct(h.scenario.probability_within_group)} within the group).{' '}
        {p.agreement.hierarchy_agrees ? 'Agrees with the flat ensemble.' : p.agreement.hierarchy_group_agrees ? 'Same group as the flat ensemble, different scenario.' : 'Disagrees with the flat ensemble.'}
      </p>
    </div>
  )
}

function Summary({ p, sampleId }: { p: Prediction; sampleId: string | null }) {
  const truth = p.truth
  const correct = truth ? truth.label === p.prediction.label : null
  const sev = p.severity
  const pred = scenarioByLabel.get(p.prediction.label)
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        <span className="chip chip-accent">
          MODEL <b>{p.mode === 'multi' ? 'ENSEMBLE' : 'SINGLE-SENSOR'}</b>
        </span>
        {truth && (
          <span className="chip">
            SETUP <b>{truth.setup}</b>
          </span>
        )}
        <span className="chip">
          CONFIDENCE <b>{pct(p.prediction.probability)}</b>
        </span>
        <span className="chip">
          AGREEMENT <b>{p.agreement.models_agreeing}/{p.agreement.models_total}</b>
        </span>
        <span className="chip">
          CH <b>{p.input.channels.join(',')}</b>
        </span>
        <span className="chip">
          <b>{p.elapsed_ms.toFixed(0)}</b> MS
        </span>
      </div>
      <div className="grid g2" style={{ gap: 10 }}>
        <div className="panel card" style={{ borderColor: 'var(--color-accent-line)' }}>
          <span className="sc">Predicted</span>
          <div style={{ fontSize: 22, fontWeight: 600, margin: '6px 0 8px' }}>{p.prediction.scenario}</div>
          <TierBadge dsi={pred?.dsi ?? 0} />
          <div className="num" style={{ fontSize: 13, color: 'var(--color-muted)', marginTop: 6 }}>
            defined DSI {sev.defined_dsi_of_prediction.toFixed(2)} · {p.prediction.group}
          </div>
        </div>
        <div className="panel card" style={{ borderColor: truth ? (correct ? 'rgb(76 195 154 / 0.45)' : 'rgb(240 106 106 / 0.45)') : undefined }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="sc">True</span>
            {truth && <span className={`badge ${correct ? 'badge-good' : 'badge-bad'}`}>{correct ? '✓ Correct' : '✕ Wrong'}</span>}
          </div>
          {truth ? (
            <>
              <div style={{ fontSize: 22, fontWeight: 600, margin: '6px 0 8px' }}>{truth.scenario}</div>
              <TierBadge dsi={truth.defined_dsi} />
              <div className="num" style={{ fontSize: 13, color: 'var(--color-muted)', marginTop: 6 }}>
                defined DSI {truth.defined_dsi.toFixed(2)} · {sampleId ?? ''}
              </div>
            </>
          ) : (
            <p style={{ fontSize: 14, color: 'var(--color-muted)', marginTop: 8 }}>Unknown for an uploaded file.</p>
          )}
        </div>
      </div>
      <div className="grid g2" style={{ gap: 10 }}>
        <div className="panel card">
          <span className="sc">Severity · expected DSI</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 6 }}>
            <span className="num" style={{ fontSize: 40, color: TIER_HEX[tierIndex(sev.dsi.expected)] }}>
              {sev.dsi.expected.toFixed(2)}
            </span>
            <span className="num" style={{ fontSize: 13, color: 'var(--color-muted)' }}>
              90% {sev.dsi.lower.toFixed(2)}–{sev.dsi.upper.toFixed(2)}
            </span>
          </div>
          <TierBadge dsi={sev.dsi.expected} name={sev.tier.name} />
          <p style={{ fontSize: 13.5, color: 'var(--color-ink-2)', margin: '8px 0 0' }}>
            {sev.tier.action} <b>{sev.tier.urgency}.</b>
          </p>
        </div>
        <div className="panel card">
          <span className="sc">Remaining useful life · model-based</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 6 }}>
            <span className="num" style={{ fontSize: 40 }}>{p.rul.median.toFixed(0)}</span>
            <span style={{ color: 'var(--color-muted)' }}>years, median</span>
          </div>
          <div className="num" style={{ fontSize: 13, color: 'var(--color-muted)' }}>
            {(100 * p.rul.interval).toFixed(0)}% interval {p.rul.lower.toFixed(0)}–{p.rul.upper.toFixed(0)} years
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--color-faint)', margin: '8px 0 0' }}>{p.rul.disclaimer}</p>
        </div>
      </div>
      {p.input.warnings.length > 0 && (
        <ul className="note" style={{ margin: 0, paddingLeft: 30 }}>
          {p.input.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Diagnose({ samples, samplesError, onRun, busy, error }: { samples: SampleIndex | null; samplesError: string | null; onRun: (j: Job) => void; busy: boolean; error: string | null }) {
  const prediction = useStore((s) => s.prediction)
  const sampleId = useStore((s) => s.sampleId)
  const [tab, setTab] = useState<'samples' | 'upload'>('samples')
  const [chosen, setChosen] = useState<string | null>(null)
  const pick = chosen ?? samples?.samples[0]?.id ?? null
  return (
    <section className="section" id="diagnose" aria-labelledby="diagnose-h">
      <SectionHead kicker="01 · Diagnose" title="Run a diagnosis" id="diagnose-h">
        Pick one of the held-out test recordings or upload your own. The bridge above moves into the predicted state, and every panel below links back to it.
      </SectionHead>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 5fr) minmax(0, 7fr)', gap: 16 }} data-stack>
        <div className="panel card" style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
          <div className="seg" role="tablist" aria-label="Input source">
            <button type="button" role="tab" aria-selected={tab === 'samples'} onClick={() => setTab('samples')}>
              Built-in recordings
            </button>
            <button type="button" role="tab" aria-selected={tab === 'upload'} onClick={() => setTab('upload')}>
              Upload a file
            </button>
          </div>
          {tab === 'samples' ? (
            <>
              <SamplePicker samples={samples} error={samplesError} chosen={pick} setChosen={setChosen} />
              <button type="button" className="btn btn-primary" disabled={!pick || busy} onClick={() => pick && onRun({ kind: 'sample', id: pick })}>
                <Play size={16} /> {busy ? 'Running…' : 'Run diagnosis'}
              </button>
            </>
          ) : (
            <Upload onRun={onRun} busy={busy} />
          )}
          {error && (
            <p className="note" role="alert" style={{ borderColor: 'rgb(240 106 106 / 0.45)', background: 'var(--color-bad-soft)' }}>
              {error}
            </p>
          )}
        </div>
        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          {prediction ? (
            <Summary p={prediction} sampleId={sampleId} />
          ) : (
            <div className={`panel card${busy ? ' scanning' : ''}`} style={{ minHeight: 260, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
              <div style={{ maxWidth: 380 }}>
                <span className="sc">Standby</span>
                <p style={{ color: 'var(--color-ink-2)' }}>{busy ? 'Running the ensemble…' : 'No diagnosis yet. Choose a recording and run it to see the prediction, the true scenario, severity and remaining life.'}</p>
              </div>
            </div>
          )}
        </div>
      </div>
      {prediction && (
        <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 7fr) minmax(0, 5fr)', gap: 16, marginTop: 16 }} data-stack>
          <ProbChart p={prediction} />
          <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
            <Hierarchy p={prediction} />
            <Windows p={prediction} />
          </div>
        </div>
      )}
    </section>
  )
}
