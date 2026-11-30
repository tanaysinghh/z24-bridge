import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, CheckCircle2, Info, XCircle } from 'lucide-react'
import type { Prediction } from '../api'
import { pct } from '../api'
import { catalog } from '../bridge/catalog'
import { REST } from '../bridge/engine'
import type { BridgeParams } from '../bridge/engine'
import { damageFor, damageLabels, tierFor } from '../bridge/scenarios'
import type { Tier } from '../bridge/scenarios'
import type { ChannelSet } from '../signals'
import { BridgeView } from './BridgeView'
import { DsiScale, Histogram, LineChart } from './charts'
import { ModelVotes } from './ModelVotes'
import { SignalViewer } from './SignalViewer'
import { Bar, Big, Card, CountUp, Label, Note, Pill } from './ui'

const TIER_TEXT = ['text-tier-0', 'text-tier-1', 'text-tier-2', 'text-tier-3', 'text-tier-4']
const TIER_BG = ['bg-tier-0', 'bg-tier-1', 'bg-tier-2', 'bg-tier-3', 'bg-tier-4']
const GROUP_ORDER = ['Healthy', 'Settlement', 'Foundation', 'Hinge', 'Tendon']

function Verdict({ ok, yes, no }: { ok: boolean; yes: string; no: string }) {
  return ok ? (
    <Pill tone="good">
      <CheckCircle2 size={14} aria-hidden="true" />
      {yes}
    </Pill>
  ) : (
    <Pill tone="warn">
      <XCircle size={14} aria-hidden="true" />
      {no}
    </Pill>
  )
}

function stateFor(label: number, dsi: number): BridgeParams {
  const s = catalog.scenarios.find((x) => x.label === label)
  return { ...REST, ...(s ? damageFor(s, catalog.scenarios) : {}), dsi }
}

function TierName({ dsi, tiers }: { dsi: number; tiers: Tier[] }) {
  const t = tierFor(dsi, tiers)
  if (!t) return null
  return (
    <span className={`inline-flex items-center gap-2 font-semibold ${TIER_TEXT[t.index]}`}>
      <span className={`inline-block h-2.5 w-2.5 rounded-full ${TIER_BG[t.index]}`} aria-hidden="true" />
      {t.name}
    </span>
  )
}

function DiagnosisHero({ r, tiers }: { r: Prediction; tiers: Tier[] }) {
  const p = r.prediction
  const t = r.truth
  const [view, setView] = useState<'pred' | 'truth'>('pred')
  const showing = view === 'truth' && t ? 'truth' : 'pred'
  const target = useMemo(() => (showing === 'truth' && t ? stateFor(t.label, t.defined_dsi) : stateFor(p.label, r.severity.dsi.expected)), [showing, t, p.label, r.severity.dsi.expected])
  const chips = damageLabels(target, catalog)
  const correct = t ? t.label === p.label : null

  return (
    <Card accent className="overflow-hidden !p-0">
      <div className="grid lg:grid-cols-[1.5fr_1fr]">
        <div className="border-b border-line bg-surface-2 p-5 sm:p-7 lg:border-r lg:border-b-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Label>{showing === 'truth' ? 'True state, from the dataset' : 'Predicted state'}</Label>
            {t && (
              <div role="radiogroup" aria-label="Bridge shows" className="inline-flex gap-1 rounded-xl bg-surface-3 p-1">
                {(
                  [
                    ['pred', 'Prediction'],
                    ['truth', 'Ground truth'],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={showing === k}
                    onClick={() => setView(k)}
                    className={`min-h-10 cursor-pointer rounded-[9px] px-3 text-[0.92rem] font-semibold transition-[background-color,color,box-shadow] duration-200 ${showing === k ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(15_23_42/0.1),0_0_0_1px_rgb(15_23_42/0.04)]' : 'text-muted hover:text-ink'}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="mt-4">
            <BridgeView target={target} playKey={r} label={showing === 'truth' ? 'Illustrative bridge in the true scenario' : 'Illustrative bridge in the predicted scenario'} />
          </div>
          <ul className="mt-3 flex min-h-8 flex-wrap gap-1.5" aria-label="Damage shown on the bridge">
            {(chips.length ? chips : ['No structural damage']).map((c) => (
              <li key={c} className="fade-swap rounded-full bg-surface px-3 py-1 text-[0.85rem] font-medium text-ink-2 shadow-[var(--shadow-card)]">
                {c}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[0.85rem] text-muted">Illustrative only. The bridge shows the {showing === 'truth' ? 'true' : 'predicted'} scenario's damage type, coloured by {showing === 'truth' ? 'its defined DSI' : 'the predicted expected DSI'}; displacements are exaggerated.</p>
        </div>
        <div className="flex flex-col gap-6 p-5 sm:p-7">
          <div>
            <Label>Predicted scenario</Label>
            <div className="mt-2 text-[1.7rem] font-semibold leading-tight tracking-[-0.01em] text-ink sm:text-[2rem]">{p.scenario}</div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Pill tone="accent">{p.group} group</Pill>
              <Pill>{pct(p.probability, 0)} confidence</Pill>
            </div>
          </div>
          {t && (
            <div className={`rounded-[var(--radius-md)] border p-4 ${correct ? 'border-good-line bg-good-soft' : 'border-warn-line bg-warn-soft'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[0.8rem] font-semibold uppercase tracking-[0.06em] text-muted">True scenario</span>
                <Verdict ok={!!correct} yes="Correct" no="Wrong prediction" />
              </div>
              <div className="mt-1.5 text-lg font-semibold text-ink">{t.scenario}</div>
              <div className="mt-0.5 text-[0.9rem] text-ink-2">
                Defined DSI <span className="tnum font-mono">{t.defined_dsi.toFixed(2)}</span> · setup {t.setup} · built-in test recording
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Severity, DSI</Label>
              <div className="figure mt-2 text-[2.3rem] text-ink">
                <CountUp value={r.severity.dsi.expected} digits={2} />
              </div>
              <div className="mt-1.5 text-[0.92rem]">
                <TierName dsi={r.severity.dsi.expected} tiers={tiers} />
              </div>
            </div>
            <div>
              <Label>Remaining life</Label>
              <div className="figure mt-2 text-[2.3rem] text-ink">
                <CountUp value={r.rul.median} digits={0} />
                <span className="ml-1 font-sans text-base font-semibold tracking-normal text-muted">yr</span>
              </div>
              <div className="mt-1.5 text-[0.92rem] text-muted">model-based median</div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  )
}

function Severity({ r, tiers }: { r: Prediction; tiers: Tier[] }) {
  const s = r.severity
  const tier = s.tier
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <Label>Damage severity index</Label>
        <Big>
          <CountUp value={s.dsi.expected} digits={2} />
        </Big>
        <Note>
          90% interval {s.dsi.lower.toFixed(2)} to {s.dsi.upper.toFixed(2)} on a 0 (intact) to 1 (most severe Z24 state) scale
        </Note>
        <div className="mt-5">
          <DsiScale value={s.dsi.expected} lower={s.dsi.lower} upper={s.dsi.upper} tiers={tiers} />
        </div>
      </Card>
      <Card>
        <Label>Remaining useful life, model-based</Label>
        <Big>
          <CountUp value={r.rul.median} digits={0} />
          <span className="ml-1.5 font-sans text-xl font-semibold tracking-normal text-muted">years</span>
        </Big>
        <Note>
          {Math.round(r.rul.interval * 100)}% interval {r.rul.lower.toFixed(0)} to {r.rul.upper.toFixed(0)} years (Monte Carlo, {r.rul.params.n_samples.toLocaleString()} draws)
        </Note>
        <div className="mt-5">
          <Histogram edges={r.rul.histogram.edges} counts={r.rul.histogram.counts} lower={r.rul.lower} upper={r.rul.upper} median={r.rul.median} />
        </div>
      </Card>
      <Card>
        <Label>Recommended action</Label>
        <div className={`mt-3 text-[2rem] font-semibold tracking-tight ${TIER_TEXT[tier.index]}`}>{tier.name}</div>
        <div className="mt-1 text-[0.92rem] font-semibold text-ink-2">{tier.urgency}</div>
        <p className="mt-3 text-[0.98rem] text-ink-2">{tier.action}</p>
        <div className="mt-5 space-y-2">
          {Object.entries(s.tier_probabilities).map(([name, v]) => (
            <div key={name} className="grid grid-cols-[5.5rem_1fr_3rem] items-center gap-2 text-[0.9rem]">
              <span className={name === tier.name ? 'font-semibold text-ink' : 'text-muted'}>{name}</span>
              <Bar value={v} tone={name === tier.name ? 'accent' : 'muted'} label={`${name} tier probability`} />
              <span className="tnum text-right font-mono text-[0.85rem] text-ink-2">{pct(v, 0)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

function Hierarchy({ r }: { r: Prediction }) {
  const h = r.hierarchy
  if (!h)
    return (
      <Card>
        <Label>Hierarchical classifier</Label>
        <p className="mt-3 text-base text-ink-2">Not available in single-sensor mode. The hierarchical classifier needs the five reference sensors, channels 22 to 26.</p>
      </Card>
    )
  const groups = GROUP_ORDER.map((g) => [g, h.group.probabilities[g] ?? 0] as const)
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <Label>Hierarchical classifier</Label>
        <Verdict ok={!!r.agreement.hierarchy_agrees} yes="Agrees with the ensemble" no="Differs from the ensemble" />
      </div>
      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div>
          <div className="text-[0.88rem] text-muted">Stage 1 · damage group</div>
          <div className="text-2xl font-semibold text-ink">{h.group.name}</div>
          <div className="tnum font-mono text-[0.88rem] text-muted">{pct(h.group.probability)}</div>
        </div>
        <ArrowRight className="hidden text-faint sm:block" aria-hidden="true" />
        <div>
          <div className="text-[0.88rem] text-muted">Stage 2 · scenario within {h.group.name}</div>
          <div className="text-2xl font-semibold text-ink">{h.scenario.name}</div>
          <div className="tnum font-mono text-[0.88rem] text-muted">{pct(h.scenario.probability_within_group)} within the group</div>
        </div>
      </div>
      <p className="mt-3 text-[0.92rem] text-muted">{h.group.description}.</p>
      <div className="mt-6 grid gap-8 md:grid-cols-2">
        <div className="space-y-2">
          <div className="text-[0.88rem] font-semibold text-ink-2">Group probabilities</div>
          {groups.map(([g, v]) => (
            <div key={g} className="grid grid-cols-[6.5rem_1fr_3.6rem] items-center gap-3 text-[0.92rem]">
              <span className={g === h.group.name ? 'font-semibold text-ink' : 'text-muted'}>{g}</span>
              <Bar value={v} tone={g === h.group.name ? 'accent' : 'muted'} label={`${g} group probability`} />
              <span className="tnum text-right font-mono text-[0.85rem] text-ink-2">{pct(v)}</span>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <div className="text-[0.88rem] font-semibold text-ink-2">Specialist output</div>
          {h.scenario.within_group.map((s) => (
            <div key={s.label} className="grid grid-cols-[minmax(0,10rem)_1fr_3.6rem] items-center gap-3 text-[0.92rem]">
              <span className={`truncate ${s.label === h.scenario.label ? 'font-semibold text-ink' : 'text-muted'}`} title={s.name}>
                {s.name}
              </span>
              <Bar value={s.probability} tone={s.label === h.scenario.label ? 'accent' : 'muted'} label={`${s.name} probability`} />
              <span className="tnum text-right font-mono text-[0.85rem] text-ink-2">{pct(s.probability)}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}

function Signal({ r, channels, channelsLoading }: { r: Prediction; channels: ChannelSet; channelsLoading: boolean }) {
  const mode = r.spectrum.first_mode_hz
  return (
    <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
      <Card>
        <Label>Vibration signal</Label>
        <div className="mt-4">
          <SignalViewer set={channels} loading={channelsLoading} />
        </div>
      </Card>
      <Card>
        <Label>Power spectrum · sensor 22</Label>
        <div className="mt-4">
          <LineChart
            x={r.spectrum.f}
            y={r.spectrum.db}
            xLabel="Frequency (Hz)"
            yLabel="Power (dB rel. peak)"
            ariaLabel="Welch power spectrum of sensor 22"
            marker={mode ? { x: mode, label: `${mode.toFixed(2)} Hz` } : null}
            xTicks={[0, 5, 10, 15, 20, 25, 30]}
            fill
          />
        </div>
        <Note>Marker: strongest peak between 3 and 4.6 Hz, the first vertical bending mode (about 3.9 Hz on the intact bridge). From the API.</Note>
      </Card>
    </div>
  )
}

function Windows({ r }: { r: Prediction }) {
  return (
    <Card>
      <Label>Window-by-window decision</Label>
      <div className="mt-4 flex flex-wrap gap-2">
        {r.windows.map((w, i) => (
          <div key={w.start_s} style={{ animationDelay: `${i * 45}ms` }} className={`enter rounded-[var(--radius-md)] border px-3.5 py-2.5 text-[0.92rem] ${w.label === r.prediction.label ? 'border-accent-line bg-accent-soft' : 'border-line bg-surface-2'}`}>
            <div className="tnum font-mono text-[0.78rem] text-muted">
              {w.start_s.toFixed(0)}–{(w.start_s + 20).toFixed(0)} s
            </div>
            <div className="font-semibold text-ink">{w.scenario}</div>
            <div className="tnum font-mono text-[0.78rem] text-muted">{pct(w.probability, 0)}</div>
          </div>
        ))}
      </div>
      <Note>
        Input: {r.input.source ?? 'upload'} · {r.input.n_channels} channel{r.input.n_channels > 1 ? 's' : ''} · {r.input.duration_s.toFixed(0)} s at {r.input.fs_input} Hz · computed in {r.elapsed_ms.toFixed(0)} ms
      </Note>
      {r.input.warnings.length > 0 && (
        <ul className="mt-3 space-y-1.5 text-[0.92rem] text-ink-2">
          {r.input.warnings.map((w) => (
            <li key={w} className="flex items-start gap-2">
              <Info size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
              {w}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function Results({ r, tiers, channels, channelsLoading }: { r: Prediction; tiers: Tier[]; channels: ChannelSet; channelsLoading: boolean }) {
  return (
    <div className="space-y-4">
      <div className="enter">
        <DiagnosisHero r={r} tiers={tiers} />
      </div>
      <div className="enter enter-delay-1">
        <Severity r={r} tiers={tiers} />
      </div>
      <div className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-warn-line bg-warn-soft px-5 py-4 text-[0.95rem] text-ink-2">
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
        <span>{r.rul.disclaimer}</span>
      </div>
      <ModelVotes r={r} />
      <Hierarchy r={r} />
      <Signal r={r} channels={channels} channelsLoading={channelsLoading} />
      <Windows r={r} />
    </div>
  )
}
