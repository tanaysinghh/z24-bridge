import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { ExternalLink } from 'lucide-react'
import { ARCH, CHANCE, GROUP_NAMES, GROUP_OF, HIER_NAMES, METHOD_NAMES, METHODS, N_CLASSES, R, shortName, tierIndex } from '../data/results'
import type { Acc } from '../data/results'
import { useStore } from '../state/store'
import { BarChart, ChartFrame, DotChart, Heatmap, Legend, StackedHBars } from '../ui/charts'
import { Pm, SectionHead, Stat, Sub, TIER_HEX } from '../ui/primitives'

export const TABS = [
  ['overview', 'Overview'],
  ['dataset', 'Dataset'],
  ['pipeline', 'Pipeline'],
  ['base', 'Base models'],
  ['ensemble', 'Ensemble'],
  ['hierarchical', 'Hierarchical'],
  ['v2', 'Accuracy v2'],
  ['rul', 'Severity & RUL'],
  ['decisions', 'Decisions'],
  ['roadmap', 'Roadmap'],
  ['team', 'Team'],
] as const
export type TabId = (typeof TABS)[number][0]

const ACC = '#5cc8e6'
const ACC_LIGHT = '#9fd8ea'
const WARN = '#e4b84a'
const MUTED = '#6f7b8d'
const NAMES = Array.from({ length: N_CLASSES }, (_, c) => shortName(c))
const f1 = (x: number) => x.toFixed(1)
const recordings = R.splitCounts.train.map((_, c) => R.splitCounts.train[c] + R.splitCounts.val[c] + R.splitCounts.test[c]).reduce((a, b) => a + b, 0)
const perClass = R.splitCounts.train[0] + R.splitCounts.val[0] + R.splitCounts.test[0]
const segSeconds = R.dataset.samplesPerRecording && R.dataset.fs ? R.dataset.samplesPerRecording / R.dataset.fs : null
const multi = R.final.models.wavenet.inChannels > 1
const channelText = multi ? `${R.final.models.wavenet.inChannels} fixed sensors (22-26)` : 'Fixed sensor #22'
const setupsOf = (name: string) => R.prep.split.find((s) => s.name === name)?.setups.replace(/,\s*/g, ', ') ?? ''
const rangeText = (s: string) => {
  const n = s.split(',').map((x) => Number(x.trim())).filter((x) => Number.isFinite(x))
  return n.length > 1 ? `${n[0]}–${n[n.length - 1]}` : String(n[0] ?? s)
}
const nSetups = (s: string) => s.split(',').filter((x) => x.trim()).length
const seeds = R.final.seeds.length
const seedWord = ['zero', 'one', 'two', 'three', 'four', 'five'][seeds] ?? String(seeds)

function useLinking() {
  const hoverClass = useStore((s) => s.hoverClass)
  const setHoverClass = useStore((s) => s.setHoverClass)
  const setScenario = useStore((s) => s.setScenario)
  const [toast, setToast] = useState<string | null>(null)
  const pick = (c: number) => {
    setScenario(c)
    setToast(shortName(c))
  }
  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(id)
  }, [toast])
  return { hoverClass, setHoverClass, pick, toast }
}

type L = ReturnType<typeof useLinking>

function GroupFilter({ value, onChange }: { value: string; onChange: (g: string) => void }) {
  return (
    <div className="seg" role="group" aria-label="Damage group filter" style={{ flexWrap: 'wrap' }}>
      {['All', ...GROUP_NAMES].map((g) => (
        <button key={g} type="button" aria-pressed={value === g} onClick={() => onChange(g)}>
          {g}
        </button>
      ))}
    </div>
  )
}

const inGroup = (g: string) => (c: number) => g === 'All' || GROUP_OF[c] === g

function Overview() {
  const v = R.v2
  const best = 100 * v.test.segment
  const rows = R.metricsRows
  return (
    <div className="tabpanel">
      <div className="grid g4">
        <Stat label="Damage scenarios" value={N_CLASSES} note="Progressive damage tests" />
        <Stat label="Bridge recordings" value={recordings.toLocaleString('en-GB')} note={`${segSeconds ?? ''} s each, real data`} />
        <Stat label="Best 17-class accuracy" value={`${f1(best)}%`} note={`Seed-averaged ensemble, ${(best / CHANCE).toFixed(1)}× chance on unseen setups`} hl />
        <Stat label="Damage group identified" value={`${f1(100 * v.hierarchy.stage1)}%`} note={`Hierarchical Stage 1, ${GROUP_NAMES.length} groups`} />
      </div>
      <Sub>At a glance</Sub>
      <div className="grid g3">
        {[
          ['Models', 'WaveNet, InceptionTime, MiniRocket', `Improved with multi-sensor input and tuned on validation only, ${seedWord} seeds each.`],
          ['Combined', 'Seed-averaged validation-weighted ensemble', `${f1(best)}% per recording on held-out setups.`],
          ['Prognosis', 'Severity index and remaining life', `Predicted severity follows the defined ordering with Spearman ρ = ${v.rul.spearman_rho.toFixed(2)} on test data.`],
        ].map(([k, t, d]) => (
          <div key={k} className="panel card">
            <span className="sc">{k}</span>
            <div style={{ fontSize: 19, fontWeight: 600, margin: '6px 0' }}>{t}</div>
            <div style={{ color: 'var(--color-ink-2)', fontSize: 15 }}>{d}</div>
          </div>
        ))}
      </div>
      <Sub kicker={`deploy/artifacts/metrics.json · ${R.metricsVersion} · ${R.metricsGenerated}`}>Deployed models</Sub>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Model</th>
              <th>Kind</th>
              <th>Validation, per recording</th>
              <th>Test, per window</th>
              <th>Test, per recording</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className={r.deployed ? 'top' : ''}>
                <td>
                  {r.name}
                  {r.deployed && <span className="tag">DEPLOYED</span>}
                </td>
                <td>{r.kind}</td>
                <td>{f1(100 * r.val_segment_acc)}%</td>
                <td>{f1(100 * r.test_window_acc)}%</td>
                <td>{f1(100 * r.test_segment_acc)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Dataset({ l }: { l: L }) {
  const d = R.dataset
  const facts: [string, string, string][] = [
    [String(d.built ?? ''), 'Built', d.place ?? ''],
    [`${d.lengthM} m`, 'Length', `Spans ${d.spansM.join(' + ')} m`],
    [String(d.scenarios), 'Damage scenarios', `Progressive damage tests${d.campaignYear ? `, ${d.campaignYear}` : ''}`],
    [String(d.channels), 'Accelerometers', 'Per setup'],
    [String(d.setups), 'Sensor setups', 'Per scenario'],
    [(d.recordings ?? 0).toLocaleString('en-GB'), 'Recordings', `${d.scenarios} × ${d.setups} × ${(d.recordings ?? 0) / ((d.scenarios ?? 1) * (d.setups ?? 1))}`],
    [`${d.fs} Hz`, 'Sampling rate', 'Verified from modal peaks'],
    [`${segSeconds} s`, 'Per recording', `${(d.samplesPerRecording ?? 0).toLocaleString('en-GB')} samples`],
  ]
  const train = setupsOf('Train')
  const val = setupsOf('Validation')
  const test = setupsOf('Test')
  return (
    <div className="tabpanel">
      <div className="grid g4">
        {facts.map(([v, k, n]) => (
          <Stat key={k} label={k} value={v} note={n} small />
        ))}
      </div>
      <Sub kicker="hover a row to highlight the scenario everywhere">Recordings per damage scenario</Sub>
      <ChartFrame
        legend={<Legend items={[{ label: `Train · setups ${rangeText(train)}`, color: ACC }, { label: `Validation · setup ${rangeText(val)}`, color: ACC_LIGHT }, { label: `Test · setups ${rangeText(test)}`, color: WARN }]} />}
        caption={`Balanced by design: ${perClass} recordings per scenario, split by sensor setup into ${R.splitCounts.train[0]} train, ${R.splitCounts.val[0]} validation and ${R.splitCounts.test[0]} test.`}
      >
        <StackedHBars
          title="Recordings per scenario by split"
          categories={NAMES}
          series={[
            { key: 'train', label: 'Train', color: ACC, values: R.splitCounts.train },
            { key: 'val', label: 'Validation', color: ACC_LIGHT, values: R.splitCounts.val },
            { key: 'test', label: 'Test', color: WARN, values: R.splitCounts.test },
          ]}
          max={Math.ceil((perClass * 1.05) / 10) * 10}
          highlight={l.hoverClass}
          onHover={l.setHoverClass}
          onPick={l.pick}
        />
      </ChartFrame>
      <Sub>Damage groups used by the hierarchical classifier</Sub>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Group</th>
              <th className="wrap">Scenarios</th>
            </tr>
          </thead>
          <tbody>
            {GROUP_NAMES.map((g) => (
              <tr key={g} className={l.hoverClass !== null && GROUP_OF[l.hoverClass] === g ? 'lit' : ''}>
                <td>{g}</td>
                <td className="wrap">{R.hierarchical.groups[g].map((c) => NAMES[c]).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Pipeline() {
  const p = R.prep
  const steps = [
    ['01', 'Raw data', `${recordings.toLocaleString('en-GB')} recordings, ${R.dataset.channels} sensors, ${segSeconds} s at ${R.dataset.fs} Hz`],
    ['02', 'Preprocessing', `${channelText}, band-pass filtered, ${p.windowSeconds} s windows`],
    ['03', 'Three models', `WaveNet, InceptionTime, MiniRocket, ${seedWord} seeds each`],
    ['04', 'Ensemble', 'Validation-weighted average of seed-averaged models; stacking evaluated on out-of-fold predictions'],
    ['05', 'Hierarchy', 'Damage group first, then the exact scenario'],
    ['06', 'Severity and RUL', 'Severity index, Monte Carlo remaining life, action'],
  ]
  const kv = [
    ['Channels', channelText],
    ['Band-pass', `${p.bandLow} – ${p.bandHigh} Hz`],
    ['Windows', `${p.windowSeconds} s, ${p.overlapPct}% overlap`],
    ['Normalisation', 'Z-score per window'],
    ['Split', `Setups ${rangeText(setupsOf('Train'))} / ${rangeText(setupsOf('Validation'))} / ${rangeText(setupsOf('Test'))}`],
  ]
  return (
    <div className="tabpanel">
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
        {steps.map(([n, t, d]) => (
          <div key={n} className="panel card" style={{ borderTop: '2px solid var(--color-accent)' }}>
            <span className="num" style={{ color: 'var(--color-accent-strong)', fontSize: 13 }}>
              {n}
            </span>
            <div style={{ fontSize: 18, fontWeight: 600, margin: '4px 0' }}>{t}</div>
            <div style={{ fontSize: 14, color: 'var(--color-ink-2)' }}>{d}</div>
          </div>
        ))}
      </div>
      <Sub>Preprocessing</Sub>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        {kv.map(([k, v]) => (
          <div key={k} className="panel card">
            <span className="sc">{k}</span>
            <div style={{ fontSize: 16, fontWeight: 600, marginTop: 4 }}>{v}</div>
          </div>
        ))}
      </div>
      <Sub kicker="validation setup only">Improvement experiments</Sub>
      <div style={{ display: 'grid', gap: 18 }}>
        {R.experiments.map((t) => (
          <div key={t.title}>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>{t.title}</div>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    {t.header.map((h, i) => (
                      <th key={h} className={i === 1 ? 'wrap' : ''}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.rows.map((r, i) => (
                    <tr key={i}>
                      {r.map((c, j) => (
                        <td key={j} className={j === 1 ? 'wrap' : ''}>
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
      <p className="caption">Every configuration was chosen on validation setup {rangeText(setupsOf('Validation'))}. Screening runs never computed test metrics.</p>
    </div>
  )
}

function AccuracyBars({ rows }: { rows: { name: string; acc: Acc }[] }) {
  const [metric, setMetric] = useState<'both' | 'segment' | 'window'>('both')
  const series = [
    { key: 'seg', label: 'Per recording (60 s)', color: ACC, values: rows.map((r) => r.acc.test_segment_acc[0]), errors: rows.map((r) => r.acc.test_segment_acc[1]) },
    { key: 'win', label: `Per window (${R.prep.windowSeconds} s)`, color: ACC_LIGHT, values: rows.map((r) => r.acc.test_window_acc[0]), errors: rows.map((r) => r.acc.test_window_acc[1]) },
  ].filter((s) => metric === 'both' || (metric === 'segment' ? s.key === 'seg' : s.key === 'win'))
  const top = Math.max(...rows.map((r) => r.acc.test_segment_acc[0])) + 12
  return (
    <ChartFrame
      legend={
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <Legend items={[...series.map((s) => ({ label: s.label, color: s.color })), { label: `Chance ${CHANCE.toFixed(1)}%`, color: WARN, dash: true }]} />
          <div className="seg" role="group" aria-label="Metric">
            {(['both', 'segment', 'window'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={metric === m} onClick={() => setMetric(m)}>
                {m === 'both' ? 'Both' : m === 'segment' ? 'Per recording' : 'Per window'}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <BarChart title="Test accuracy by model" categories={rows.map((r) => r.name)} series={series} ymax={Math.ceil(top / 10) * 10} chance={{ value: CHANCE, label: `Chance ${CHANCE.toFixed(1)}%` }} highlight={null} />
    </ChartFrame>
  )
}

function BaseModels({ l }: { l: L }) {
  const [shown, setShown] = useState<string[]>([...ARCH])
  const [group, setGroup] = useState('All')
  const rows = ARCH.map((k) => ({ ...R.final.models[k], key: k, name: METHOD_NAMES[k] })).sort((a, b) => b.summary.test_segment_acc[0] - a.summary.test_segment_acc[0])
  const best = rows[0]
  const cols = NAMES.map((_, c) => c).filter(inGroup(group))
  const visible = rows.filter((r) => shown.includes(r.key))
  const maxRecall = (c: number) => Math.max(...rows.map((r) => r.recall[c]))
  const order = NAMES.map((_, c) => c)
  const strong = [...order].sort((a, b) => maxRecall(b) - maxRecall(a)).slice(0, 4)
  const weak = [...order].sort((a, b) => maxRecall(a) - maxRecall(b)).slice(0, 4)
  return (
    <div className="tabpanel">
      <p className="caption" style={{ marginTop: 0 }}>
        Final versions after Part 1 improvements. Accuracy on held-out sensor setups, mean of {seedWord} seeds. Chance is {CHANCE.toFixed(1)}%.
      </p>
      <div className="panel card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 16, alignItems: 'end', borderLeft: '3px solid var(--color-accent)' }}>
        <div>
          <span className="sc">Best base model</span>
          <div style={{ fontSize: 26, fontWeight: 600 }}>{best.name}</div>
        </div>
        <div>
          <div className="num" style={{ fontSize: 52, color: 'var(--color-accent-strong)', lineHeight: 1 }}>
            {f1(best.summary.test_segment_acc[0])}%
          </div>
          <span className="n" style={{ color: 'var(--color-muted)', fontSize: 13 }}>
            per 60 s recording
          </span>
        </div>
        <div>
          <div className="num" style={{ fontSize: 34, lineHeight: 1 }}>
            {f1(best.summary.test_window_acc[0])}%
          </div>
          <span style={{ color: 'var(--color-muted)', fontSize: 13 }}>per {R.prep.windowSeconds} s window</span>
        </div>
        <div>
          <div className="num" style={{ fontSize: 34, lineHeight: 1 }}>
            {(best.summary.test_segment_acc[0] - best.review2.test_segment_acc[0] >= 0 ? '+' : '') + f1(best.summary.test_segment_acc[0] - best.review2.test_segment_acc[0])}
          </div>
          <span style={{ color: 'var(--color-muted)', fontSize: 13 }}>points vs Review 2</span>
        </div>
      </div>
      <div className="table-wrap" style={{ marginTop: 16 }}>
        <table className="data">
          <thead>
            <tr>
              <th>Model</th>
              <th>Input</th>
              <th>Test, per recording</th>
              <th>Test, per window</th>
              <th>Validation, per recording</th>
              <th>Review 2 test, per recording</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className={r === best ? 'top' : ''}>
                <td>{r.name}</td>
                <td>{r.inChannels} ch</td>
                <td>
                  <Pm v={r.summary.test_segment_acc} />
                </td>
                <td>
                  <Pm v={r.summary.test_window_acc} />
                </td>
                <td>
                  <Pm v={r.summary.val_segment_acc} />
                </td>
                <td>{f1(r.review2.test_segment_acc[0])}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Sub>Test accuracy</Sub>
      <AccuracyBars rows={rows.map((r) => ({ name: r.name, acc: r.summary }))} />
      <Sub kicker="test set, seed 42 · filter by model or damage group">Recall per damage scenario</Sub>
      <ChartFrame
        legend={
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
            <div className="seg" role="group" aria-label="Models">
              {rows.map((r) => (
                <button key={r.key} type="button" aria-pressed={shown.includes(r.key)} onClick={() => setShown((s) => (s.includes(r.key) ? (s.length > 1 ? s.filter((x) => x !== r.key) : s) : [...s, r.key]))}>
                  {r.name}
                </button>
              ))}
            </div>
            <GroupFilter value={group} onChange={setGroup} />
          </div>
        }
      >
        <Heatmap
          title="Recall per scenario and model"
          rows={visible.map((r) => r.name)}
          cols={cols.map((c) => NAMES[c])}
          values={visible.map((r) => cols.map((c) => 100 * r.recall[c]))}
          max={100}
          fmt={(v) => v.toFixed(0)}
          hideZero={false}
          highlight={null}
          highlightCol={l.hoverClass === null || cols.indexOf(l.hoverClass) < 0 ? null : cols.indexOf(l.hoverClass)}
          onHover={(_, c) => l.setHoverClass(c === null ? null : cols[c])}
          onPick={(_, c) => l.pick(cols[c])}
          rowTitle="Model"
          colTitle="Scenario"
          legend="Recall %"
        />
      </ChartFrame>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="panel card" style={{ borderTop: '2px solid var(--color-good)' }}>
          <b>Best recognised scenarios</b>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, color: 'var(--color-ink-2)' }}>
            {strong.map((c) => (
              <li key={c}>
                <b style={{ color: 'var(--color-ink)' }}>{NAMES[c]}</b>, up to {(100 * maxRecall(c)).toFixed(0)}% recall
              </li>
            ))}
          </ul>
        </div>
        <div className="panel card" style={{ borderTop: `2px solid ${WARN}` }}>
          <b>Hardest scenarios</b>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, color: 'var(--color-ink-2)' }}>
            {weak.map((c) => (
              <li key={c}>
                <b style={{ color: 'var(--color-ink)' }}>{NAMES[c]}</b>, at most {(100 * maxRecall(c)).toFixed(0)}% recall
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

function Confusion({ m, l, title }: { m: number[][]; l: L; title: string }) {
  const [group, setGroup] = useState('All')
  const idx = NAMES.map((_, c) => c).filter(inGroup(group))
  const max = Math.max(...m.flat())
  const hl = l.hoverClass !== null ? idx.indexOf(l.hoverClass) : -1
  return (
    <ChartFrame legend={<div style={{ marginBottom: 10 }}><GroupFilter value={group} onChange={setGroup} /></div>} caption={`${R.splitCounts.test[0]} test recordings per scenario. Rows are the true scenario, columns the prediction. Click a cell to show its scenario on the bridge.`}>
      <Heatmap
        title={title}
        rows={idx.map((c) => NAMES[c])}
        cols={idx.map((c) => NAMES[c])}
        values={idx.map((r) => idx.map((c) => m[r][c]))}
        max={max}
        highlight={hl >= 0 ? hl : null}
        onHover={(r, c) => l.setHoverClass(r === null ? null : idx[c ?? r])}
        onPick={(r, c) => l.pick(idx[c] ?? idx[r])}
        rowTitle="True"
        colTitle="Predicted"
        legend="Recordings"
        diagonal
      />
    </ChartFrame>
  )
}

function Ensemble({ l }: { l: L }) {
  const e = R.ensemble
  const rows = [
    ...ARCH.map((k) => ({ key: k, name: METHOD_NAMES[k], kind: 'Base model', acc: R.final.models[k].summary })),
    ...METHODS.map((k) => ({ key: k, name: METHOD_NAMES[k], kind: 'Ensemble', acc: e.summary[k] })),
  ].sort((a, b) => b.acc.test_segment_acc[0] - a.acc.test_segment_acc[0])
  return (
    <div className="tabpanel">
      <p className="caption" style={{ marginTop: 0 }}>
        WaveNet, InceptionTime and MiniRocket combined three ways. The meta-learner never saw the validation or test setups.
      </p>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Method</th>
              <th>Type</th>
              <th>Test, per recording</th>
              <th>Test, per window</th>
              <th>Validation, per recording</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className={r.key === e.primary ? 'top' : ''}>
                <td>
                  {r.name}
                  {r.key === e.primary && <span className="tag">DEPLOYED</span>}
                </td>
                <td>{r.kind}</td>
                <td>
                  <Pm v={r.acc.test_segment_acc} />
                </td>
                <td>
                  <Pm v={r.acc.test_window_acc} />
                </td>
                <td>
                  <Pm v={r.acc.val_segment_acc} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="caption">
        Meta-learner: logistic regression on calibrated log-probabilities, fitted on {e.nOof.toLocaleString('en-GB')} out-of-fold windows from training setups {rangeText(setupsOf('Train'))} (C = {e.metaC}, chosen by leave-one-setup-out). The deployed method was chosen on validation recording accuracy.
      </p>
      <Sub>Test accuracy</Sub>
      <AccuracyBars rows={rows.map((r) => ({ name: r.name, acc: r.acc }))} />
      <Sub kicker={`${METHOD_NAMES[e.primary]} · test, seed 42`}>Confusion matrix</Sub>
      <Confusion m={e.confusion} l={l} title="Ensemble confusion matrix" />
    </div>
  )
}

function Hierarchical() {
  const h = R.hierarchical
  const s = h.summary
  const order = ['stage1_dedicated', 'stage1_from_flat_ensemble', 'end_to_end_hard', 'end_to_end_soft', 'end_to_end_hard_flat_stage1', 'flat_ensemble']
  const groups = GROUP_NAMES
  return (
    <div className="tabpanel">
      <p className="caption" style={{ marginTop: 0 }}>
        Stage 1 identifies the damage group; a specialist for that group then names the exact scenario.
      </p>
      <div className="grid g4">
        <Stat label="Stage 1 · damage group" value={`${f1(s.stage1_dedicated.test_segment_acc[0])}%`} note={`${groups.length} groups, chance ${(100 / groups.length).toFixed(0)}%`} hl />
        <Stat label="Group implied by flat ensemble" value={`${f1(s.stage1_from_flat_ensemble.test_segment_acc[0])}%`} note={`Same ${groups.length} groups`} />
        <Stat label="Hierarchical, 17 classes" value={`${f1(s.end_to_end_hard.test_segment_acc[0])}%`} note="Hard routing, end to end" />
        <Stat label="Flat ensemble, 17 classes" value={`${f1(s.flat_ensemble.test_segment_acc[0])}%`} note={METHOD_NAMES[h.flatMethod] ?? ''} />
      </div>
      <Sub kicker="test setups">Accuracy by level</Sub>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Level</th>
              <th>Test, per recording</th>
              <th>Test, per window</th>
              <th>Validation, per recording</th>
            </tr>
          </thead>
          <tbody>
            {order.map((k) => (
              <tr key={k}>
                <td>{HIER_NAMES[k]}</td>
                <td>
                  <Pm v={s[k].test_segment_acc} />
                </td>
                <td>
                  <Pm v={s[k].test_window_acc} />
                </td>
                <td>
                  <Pm v={s[k].val_segment_acc} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Sub kicker="when routed to the correct group">Stage 2 specialists</Sub>
      <ChartFrame legend={<Legend items={[{ label: 'Specialist accuracy, test per recording', color: ACC }, { label: 'Chance within group', color: WARN }]} />} caption={h.comparison}>
        <BarChart
          title="Stage 2 specialist accuracy by group"
          categories={groups}
          series={[{ key: 's', label: 'Specialist accuracy', color: ACC, values: groups.map((g) => h.stage2[g].test_segment_acc[0]), errors: groups.map((g) => h.stage2[g].test_segment_acc[1]) }]}
          ymax={100}
          marks={{ values: groups.map((g) => 100 / h.groups[g].length), color: WARN, label: 'Chance' }}
          fmt={(v) => `${v.toFixed(0)}%`}
        />
      </ChartFrame>
    </div>
  )
}

function V2({ l }: { l: L }) {
  const [group, setGroup] = useState('All')
  const b = R.baseline
  const v = R.v2
  const rows: [string, number, number, number][] = [
    ['17 classes, per 60 s recording', b.segment[0] / 100, v.test.segment, v.test16.segment],
    [`17 classes, per ${R.prep.windowSeconds} s window`, b.window[0] / 100, v.test.window, v.test16.window],
    ['Damage group from flat ensemble, per recording', b.group[0] / 100, v.test.group, v.test16.group],
    ['Relaxed: within adjacent severity, per recording', b.adjacent[0] / 100, v.test.adjacent, v.test16.adjacent],
    ['Hierarchical Stage 1, per recording', b.stage1[0] / 100, v.hierarchy.stage1, v.hierarchy.stage1_16],
    ['Hierarchical end to end, per recording', b.endToEnd[0] / 100, v.hierarchy.endToEnd, v.hierarchy.endToEnd_16],
  ]
  const cls = NAMES.map((_, c) => c).filter(inGroup(group))
  const test = rangeText(setupsOf('Test'))
  return (
    <div className="tabpanel">
      <p className="caption" style={{ marginTop: 0 }}>
        Every choice made on validation setup {rangeText(setupsOf('Validation'))}; the final models were refitted on setups 1-{rangeText(setupsOf('Validation'))} and evaluated once on test setups {test}.
      </p>
      <div className="grid g4">
        <Stat label="v2 ensemble · per recording" value={`${f1(100 * v.test.segment)}%`} note={`baseline-v1 ${f1(b.segment[0])}%`} hl />
        <Stat label="v2 ensemble · per window" value={`${f1(100 * v.test.window)}%`} note={`baseline-v1 ${f1(b.window[0])}%`} />
        <Stat label="Damage group · Stage 1" value={`${f1(100 * v.hierarchy.stage1)}%`} note={`baseline-v1 ${f1(b.stage1[0])}%`} />
        <Stat label="Within adjacent severity" value={`${f1(100 * v.test.adjacent)}%`} note="Relaxed metric, not 17-class" />
      </div>
      <Sub kicker={`test setups ${test}`}>baseline-v1 versus accuracy-v2</Sub>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Metric</th>
              <th>baseline-v1</th>
              <th>v2, refit on setups 1-{rangeText(setupsOf('Validation'))}</th>
              <th>v2, setups {rangeText(setupsOf('Train'))} only</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([n, a, c, d]) => (
              <tr key={n}>
                <td className="wrap">{n}</td>
                <td>{f1(100 * a)}%</td>
                <td style={{ color: 'var(--color-ink)', fontWeight: 600 }}>{f1(100 * c)}%</td>
                <td>{f1(100 * d)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="caption">baseline-v1 values are means over three single-seed models. v2 averages the three seeds inside each model. The last column shows how much of the change comes from adding setup {rangeText(setupsOf('Validation'))} to training.</p>
      <Sub kicker="per recording · click a scenario to show it on the bridge">Test recall per scenario</Sub>
      <ChartFrame
        legend={
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <Legend items={[{ label: 'baseline-v1 (seed 42)', color: MUTED }, { label: 'accuracy-v2', color: ACC }]} />
            <GroupFilter value={group} onChange={setGroup} />
          </div>
        }
      >
        <BarChart
          title="Test recall per scenario, baseline-v1 versus accuracy-v2"
          categories={cls.map((c) => NAMES[c])}
          series={[
            { key: 'b', label: 'baseline-v1', color: MUTED, values: cls.map((c) => 100 * b.recall[c]) },
            { key: 'v', label: 'accuracy-v2', color: ACC, values: cls.map((c) => 100 * v.test.recall[c]) },
          ]}
          ymax={100}
          rotate
          height={400}
          fmt={(x) => `${x.toFixed(0)}%`}
          highlight={l.hoverClass !== null && cls.includes(l.hoverClass) ? cls.indexOf(l.hoverClass) : null}
          onHover={(i) => l.setHoverClass(i === null ? null : cls[i])}
          onPick={(i) => l.pick(cls[i])}
        />
      </ChartFrame>
      <Sub kicker="accuracy-v2, per recording">Test confusion matrix</Sub>
      <Confusion m={v.test.confusion} l={l} title="accuracy-v2 confusion matrix" />
      <Sub>Screened on validation</Sub>
      <div className="panel card">
        <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--color-ink-2)', display: 'grid', gap: 4 }}>
          {Object.entries(v.screened).map(([k, d]) => (
            <li key={k}>
              <b style={{ color: 'var(--color-ink)' }}>{d.name}</b>: {f1(100 * d.valWindow)}% validation window accuracy{v.members.includes(k) ? ' (in the ensemble)' : ''}
            </li>
          ))}
        </ul>
      </div>
      <p className="caption">
        Spectral (Welch log-PSD) features helped InceptionTime on its own but lowered validation accuracy inside the ensemble, so the final ensemble keeps the three original architectures, each averaged over three seeds. Seed averaging raised validation accuracy, but on test the gain comes from refitting on setups 1-{rangeText(setupsOf('Validation'))}: trained on setups {rangeText(setupsOf('Train'))} only, v2 scores below baseline-v1 (last column of the table). Full decision log in docs/decisions.md.
      </p>
    </div>
  )
}

function Rul({ l }: { l: L }) {
  const r = R.rul
  const s = r.summary
  const order = NAMES.map((_, c) => c).sort((a, b) => r.dsi[a] - r.dsi[b] || a - b)
  const hl = l.hoverClass !== null ? order.indexOf(l.hoverClass) : -1
  const m = r.model
  return (
    <div className="tabpanel">
      <p className="note">
        <b>Read this first.</b> {r.note} The remaining useful life is a model-based prognostic estimate derived from the severity ordering.
      </p>
      <Sub kicker="baseline-v1 ensemble · docs/results/rul.json">Severity ordering on test data</Sub>
      <div className="grid g4">
        <Stat label="Spearman ρ, test" value={s.test_spearman_rho[0].toFixed(2)} note="Predicted vs defined DSI" hl />
        <Stat label="Kendall τ, test" value={s.test_kendall_tau[0].toFixed(2)} note="Rank agreement" />
        <Stat label="Mean DSI error" value={s.test_dsi_mae[0].toFixed(2)} note="On a 0–1 scale" />
        <Stat label="Severity tier correct" value={`${(100 * s.test_tier_accuracy[0]).toFixed(0)}%`} note={`${(100 * s.test_tier_within_one[0]).toFixed(0)}% within one tier`} />
      </div>
      <div className="panel card" style={{ marginTop: 12, display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <span className="sc">Deployed accuracy-v2 ensemble · v2/comparison.json</span>
        <span>
          ρ <b className="num">{R.v2.rul.spearman_rho.toFixed(2)}</b>
        </span>
        <span>
          τ <b className="num">{R.v2.rul.kendall_tau.toFixed(2)}</b>
        </span>
        <span>
          DSI error <b className="num">{R.v2.rul.dsi_mae.toFixed(2)}</b>
        </span>
        <span>
          tier correct <b className="num">{(100 * R.v2.rul.tier_accuracy).toFixed(0)}%</b>, within one <b className="num">{(100 * R.v2.rul.tier_within_one).toFixed(0)}%</b>
        </span>
      </div>
      <Sub kicker="test recordings, seed 42">Defined severity vs what the ensemble predicts</Sub>
      <ChartFrame legend={<Legend items={[{ label: 'Defined DSI, coloured by tier', color: TIER_HEX[2] }, { label: 'Mean predicted DSI ± 1 sd', color: '#e8edf4' }]} />}>
        <DotChart
          title="Defined versus predicted DSI per scenario"
          categories={order.map((c) => NAMES[c])}
          bars={{ label: 'Defined DSI', values: order.map((c) => r.dsi[c]), colors: order.map((c) => TIER_HEX[tierIndex(r.dsi[c])]) }}
          points={{ label: 'Mean predicted DSI', color: '#e8edf4', values: order.map((c) => r.perClass[c].mean), lower: order.map((c) => r.perClass[c].mean - r.perClass[c].sd), upper: order.map((c) => r.perClass[c].mean + r.perClass[c].sd) }}
          ymax={1.05}
          highlight={hl >= 0 ? hl : null}
          onHover={(i) => l.setHoverClass(i === null ? null : order[i])}
          onPick={(i) => l.pick(order[i])}
          yLabel="Damage Severity Index"
        />
      </ChartFrame>
      <Sub kicker="test recordings">Model-based remaining useful life by true scenario</Sub>
      <ChartFrame
        legend={<Legend items={[{ label: `Median RUL with typical ${(100 * m.interval).toFixed(0)}% interval`, color: ACC }]} />}
        caption={
          <>
            DSI(t) = (t / L)<sup>β</sup>, L ~ Normal({m.design_life_mean.toFixed(0)}, {m.design_life_sd.toFixed(0)}) years, β ~ Uniform({m.beta_low}, {m.beta_high}), {m.n_samples.toLocaleString('en-GB')} Monte Carlo draws, {(100 * m.interval).toFixed(0)}% intervals. Full method in docs/rul_method.md.
          </>
        }
      >
        <DotChart
          title="Median remaining useful life per true scenario"
          categories={order.map((c) => NAMES[c])}
          points={{ label: 'Median RUL', color: ACC, values: order.map((c) => r.byClass[c].median), lower: order.map((c) => r.byClass[c].lower), upper: order.map((c) => r.byClass[c].upper) }}
          ymax={Math.ceil(Math.max(...order.map((c) => r.byClass[c].upper)) / 10) * 10}
          fmt={(v) => v.toFixed(0)}
          highlight={hl >= 0 ? hl : null}
          onHover={(i) => l.setHoverClass(i === null ? null : order[i])}
          onPick={(i) => l.pick(order[i])}
          yLabel="Model-based RUL (years)"
        />
      </ChartFrame>
      <Sub>Maintenance action per severity tier</Sub>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Tier</th>
              <th>DSI range</th>
              <th className="wrap">Action</th>
              <th>Urgency</th>
            </tr>
          </thead>
          <tbody>
            {r.tiers.map((t, i) => (
              <tr key={t.name}>
                <td>
                  <span className="tier" style={{ ['--t' as string]: TIER_HEX[i] }}>
                    <span className="tier-bars" aria-hidden="true">
                      {[0, 1, 2, 3, 4].map((k) => (
                        <i key={k} className={k <= i ? 'on' : ''} style={{ height: 6 + k * 2 }} />
                      ))}
                    </span>
                    {t.name}
                  </span>
                </td>
                <td className="num">
                  {t.lower.toFixed(2)}–{Math.min(t.upper, 1).toFixed(2)}
                </td>
                <td className="wrap">{t.action}</td>
                <td>{t.urgency}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Decisions() {
  const tr = setupsOf('Train')
  const va = setupsOf('Validation')
  const te = setupsOf('Test')
  const cards = [
    ['01', 'Data-driven sensor choice', 'Sensors 0–21 move between setups; 22–26 stay fixed. The models use only the fixed reference sensors.', 'Fixed location'],
    ['02', 'A mistake caught and fixed', 'The first metric picked a moving sensor (#1). A similarity test exposed it before final training.', 'Self-corrected'],
    ['03', 'Split by setup, not at random', `Train on setups ${rangeText(tr)}, tune on setup ${rangeText(va)}, test on setups ${rangeText(te)}.`, `${nSetups(tr)} / ${nSetups(va)} / ${nSetups(te)} setups`],
    ['04', 'Test setups untouched', `Screening runs never computed test metrics. Every hyperparameter, checkpoint and ensemble choice used setups 1–${rangeText(va)} only.`, 'No test tuning'],
    ['05', 'Stacking without leakage', 'The meta-learner learns from out-of-fold predictions on the training setups, never from validation or test.', 'Out-of-fold'],
    ['06', 'Honest prognosis', 'Z24 has no lifespan labels, so RUL is labelled model-based and only the severity ordering is validated.', 'No overclaiming'],
  ]
  return (
    <div className="tabpanel grid g2">
      {cards.map(([n, t, d, p]) => (
        <div key={n} className="panel card">
          <span className="num" style={{ color: 'var(--color-accent-strong)', fontSize: 13 }}>
            {n}
          </span>
          <div style={{ fontSize: 19, fontWeight: 600, margin: '4px 0 6px' }}>{t}</div>
          <div style={{ color: 'var(--color-ink-2)' }}>{d}</div>
          <span className="chip" style={{ marginTop: 12 }}>
            {p}
          </span>
        </div>
      ))}
    </div>
  )
}

function Roadmap() {
  const done = [
    ['Data and core models', 'Verified Z24 pipeline; WaveNet, MiniRocket and InceptionTime'],
    ['Model improvements', `Multi-sensor input, augmentation and regularisation experiments, ${seedWord} seeds`],
    ['Ensemble', `${METHOD_NAMES[R.ensemble.primary]} (chosen on validation): ${f1(R.ensemble.summary[R.ensemble.primary].test_segment_acc[0])}% per test recording`],
    ['Hierarchical classifier', `Damage group right for ${f1(R.hierarchical.summary.stage1_dedicated.test_segment_acc[0])}% of test recordings`],
    ['Severity and RUL', `Severity ordering ρ = ${R.rul.summary.test_spearman_rho[0].toFixed(2)}; model-based RUL with ${(100 * R.rul.model.interval).toFixed(0)}% intervals`],
    ['Web application', 'FastAPI + React app with uploads, built-in test recordings, full diagnosis and this 3D console, served from one Vercel project'],
    ['Accuracy push', `Seed-averaged ensemble refitted on setups 1-${rangeText(setupsOf('Validation'))}: ${f1(100 * R.v2.test.segment)}% per test recording`],
  ]
  const future = [
    ['Temperature compensation.', 'Reference 1 is still confused with late tendon damage; regressing out environmental effects using the Z24 long-term monitoring data is the clearest next gain.'],
    ['More structures.', 'All results come from one bridge. Transfer to other monitored bridges would test whether the models learn damage or Z24 specifics.'],
    ['Real lifespan data.', 'RUL needs run-to-failure or long-term inspection records to be calibrated; the current estimate is a documented assumption.'],
    ['Stage separation.', 'Neighbouring stages such as 2 vs 4 ruptured tendons remain hard with a few fixed sensors; modal features or more sensors may help.'],
  ]
  return (
    <div className="tabpanel">
      <div className="grid g3">
        {done.map(([t, d]) => (
          <div key={t} className="panel card" style={{ borderTop: '2px solid var(--color-accent)' }}>
            <span className="sc" style={{ color: 'var(--color-good)' }}>
              ✓ Done
            </span>
            <div style={{ fontSize: 17, fontWeight: 600, margin: '4px 0' }}>{t}</div>
            <div style={{ color: 'var(--color-ink-2)', fontSize: 14.5 }}>{d}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
        <a className="btn" href="/docs" target="_blank" rel="noreferrer">
          API documentation <ExternalLink size={14} />
        </a>
      </div>
      <Sub>Future work</Sub>
      <div className="panel card">
        <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, color: 'var(--color-ink-2)' }}>
          {future.map(([b, t]) => (
            <li key={b}>
              <b style={{ color: 'var(--color-ink)' }}>{b}</b> {t}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function Team() {
  const initials = (n: string) => {
    const p = n.split(' ')
    return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : n.slice(0, 2)).toUpperCase()
  }
  return (
    <div className="tabpanel grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
      {R.team.map((m) => (
        <div key={m.name} className="panel card">
          <div style={{ width: 48, height: 48, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--color-accent-soft)', color: 'var(--color-accent-strong)', fontWeight: 600, border: '1px solid var(--color-accent-line)' }} aria-hidden="true">
            {initials(m.name)}
          </div>
          <div style={{ fontSize: 18, fontWeight: 600, marginTop: 12 }}>{m.name}</div>
          <div style={{ fontSize: 13, color: 'var(--color-muted)' }}>
            {m.modules.length} module{m.modules.length !== 1 ? 's' : ''}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {m.modules.map((t) => (
              <span key={t} className="chip">
                {t}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

export function Results({ tab, setTab }: { tab: TabId; setTab: (t: TabId) => void }) {
  const l = useLinking()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const onKey = (e: KeyboardEvent, i: number) => {
    const n = TABS.length
    let j = -1
    if (e.key === 'ArrowRight') j = (i + 1) % n
    if (e.key === 'ArrowLeft') j = (i - 1 + n) % n
    if (e.key === 'Home') j = 0
    if (e.key === 'End') j = n - 1
    if (j >= 0) {
      e.preventDefault()
      setTab(TABS[j][0])
      refs.current[j]?.focus()
    }
  }
  const body = useMemo(() => {
    switch (tab) {
      case 'overview':
        return <Overview />
      case 'dataset':
        return <Dataset l={l} />
      case 'pipeline':
        return <Pipeline />
      case 'base':
        return <BaseModels l={l} />
      case 'ensemble':
        return <Ensemble l={l} />
      case 'hierarchical':
        return <Hierarchical />
      case 'v2':
        return <V2 l={l} />
      case 'rul':
        return <Rul l={l} />
      case 'decisions':
        return <Decisions />
      case 'roadmap':
        return <Roadmap />
      case 'team':
        return <Team />
    }
  }, [tab, l])
  return (
    <section className="section" id="results" aria-labelledby="results-h">
      <SectionHead kicker="04 · Results explorer" title="Every result, from the committed files" id="results-h">
        The full evaluation, read at build time from docs/results and deploy/artifacts. Hover a scenario in any chart to highlight it everywhere; click to show it on the bridge.
      </SectionHead>
      <div className="tabs" role="tablist" aria-label="Results sections">
        {TABS.map(([id, label], i) => (
          <button key={id} ref={(r) => void (refs.current[i] = r)} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} onKeyDown={(e) => onKey(e, i)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} key={tab} style={{ marginTop: 22 }}>
        {body}
      </div>
      {l.toast && (
        <div className="glass toast" role="status">
          Bridge set to <b>{l.toast}</b>
          <a className="btn" href="#console">
            View on bridge ↑
          </a>
        </div>
      )}
    </section>
  )
}
