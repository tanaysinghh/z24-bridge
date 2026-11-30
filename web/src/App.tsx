import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUpRight } from 'lucide-react'
import { api, ApiError, API_URL, DASHBOARD_URL, REPO_URL } from './api'
import type { Metrics, Prediction, SampleIndex } from './api'
import { catalog } from './bridge/catalog'
import { BridgeView, Explorer } from './components/BridgeView'
import { InputPanel } from './components/InputPanel'
import type { InputError } from './components/InputPanel'
import { Performance } from './components/Performance'
import { Results } from './components/Results'
import { BusyPanel } from './components/Status'
import { Section } from './components/ui'
import { useActiveSection } from './hooks'
import { apiChannel, loadSampleChannels, parseUploadChannels } from './signals'
import type { ChannelSet } from './signals'

type Job = { kind: 'sample'; id: string } | { kind: 'file'; file: File; fs?: number }

const NAV = [
  ['diagnose', 'Diagnose'],
  ['explore', 'Explore'],
  ['performance', 'Accuracy'],
  ['method', 'Method'],
] as const
const NAV_IDS = NAV.map(([id]) => id)
const IDLE = {}

export default function App() {
  const [samples, setSamples] = useState<SampleIndex | null>(null)
  const [samplesError, setSamplesError] = useState<string | null>(null)
  const [waking, setWaking] = useState(false)
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [metricsError, setMetricsError] = useState<string | null>(null)
  const [result, setResult] = useState<Prediction | null>(null)
  const [channels, setChannels] = useState<ChannelSet | null>(null)
  const [channelsLoading, setChannelsLoading] = useState(false)
  const [error, setError] = useState<InputError | null>(null)
  const [busy, setBusy] = useState(false)
  const [lastJob, setLastJob] = useState<Job | null>(null)
  const last = useRef<Job | null>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const active = useActiveSection(NAV_IDS)

  const fetchMetrics = useCallback(() => api.metrics().then(setMetrics, (e: ApiError) => setMetricsError(e.message)), [])
  const loadMetrics = useCallback(() => {
    setMetricsError(null)
    fetchMetrics()
  }, [fetchMetrics])

  useEffect(() => {
    const t = window.setTimeout(() => setWaking(true), 900)
    api
      .samples()
      .then(setSamples, (e: ApiError) => setSamplesError(e.message))
      .finally(() => window.clearTimeout(t))
    fetchMetrics()
    return () => window.clearTimeout(t)
  }, [fetchMetrics])

  const run = useCallback(async (job: Job) => {
    last.current = job
    setLastJob(job)
    setBusy(true)
    setError(null)
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    try {
      const r = job.kind === 'sample' ? await api.predictSample(job.id) : await api.predictFile(job.file, job.fs)
      setChannelsLoading(true)
      setChannels(apiChannel(r.signal))
      setResult(r)
      const richer = job.kind === 'sample' ? await loadSampleChannels(job.id) : await parseUploadChannels(job.file, job.fs)
      if (richer && last.current === job) setChannels(richer)
    } catch (e) {
      setError(e instanceof ApiError ? { message: e.message, code: e.code } : { message: e instanceof Error ? e.message : 'Something went wrong.', code: 'http_error' })
      requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector('#diagnose [role=alert]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })))
    } finally {
      setChannelsLoading(false)
      setBusy(false)
    }
  }, [])

  return (
    <div className="min-h-dvh">
      <a href="#diagnose" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:shadow-[var(--shadow-lift)]">
        Skip to the diagnosis tool
      </a>
      <header className="sticky top-0 z-40 border-b border-line/80 bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5 font-semibold tracking-[-0.01em] text-ink">
            <img src="/favicon.svg" alt="" width={26} height={26} />
            <span className="hidden min-[420px]:inline">VibraDiagnose</span>
          </a>
          <nav aria-label="Main" className="flex items-center gap-3.5 text-[0.9rem] font-medium sm:gap-7 sm:text-[0.95rem]">
            {NAV.map(([id, label]) => (
              <a key={id} href={`#${id}`} className={`nav-link ${id === 'method' ? 'hidden md:inline' : ''}`} aria-current={active === id ? 'true' : undefined}>
                {label}
              </a>
            ))}
            <a href={DASHBOARD_URL} target="_blank" rel="noreferrer" className="nav-link hidden items-center gap-1 sm:inline-flex">
              Dashboard <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </nav>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-6xl px-4 pb-28 sm:px-6">
        <div className="pt-14 sm:pt-24">
          <div className="eyebrow enter">Z24 Bridge · structural health monitoring</div>
          <h1 className="enter enter-delay-1 mt-5 max-w-4xl text-[2.6rem] font-semibold leading-[1.02] tracking-[-0.035em] text-ink sm:text-[4.4rem]">Listen to a bridge. Diagnose its damage.</h1>
          <p className="enter enter-delay-2 mt-6 max-w-2xl text-lg leading-relaxed text-ink-2 sm:text-xl">
            Identify which of the {catalog.scenarios.length} Z24 damage scenarios a vibration recording comes from, then estimate its damage severity, a model-based remaining useful life and the recommended maintenance action.
          </p>
          <div className="enter enter-delay-3 mt-8 flex flex-wrap gap-3">
            <a href="#diagnose" className="btn btn-primary">
              Diagnose a recording <ArrowDown size={17} aria-hidden="true" />
            </a>
            <a href="#explore" className="btn btn-ghost">
              Explore the damage scenarios
            </a>
          </div>
        </div>

        <Section id="diagnose" eyebrow="01 · Input" title="Choose a recording" sub="Pick a recording from the held-out test setups, or upload your own accelerometer file.">
          <InputPanel samples={samples} samplesError={samplesError} waking={waking} busy={busy} error={error} onRetry={lastJob ? () => run(lastJob) : null} onSample={(id) => run({ kind: 'sample', id })} onFile={(file, fs) => run({ kind: 'file', file, fs })} />
        </Section>

        <div ref={resultsRef} className="scroll-mt-24">
          <Section
            eyebrow="02 · Diagnosis"
            title={result ? 'What the models found' : 'Diagnosis'}
            sub={result ? 'The bridge moves into the predicted state. For built-in recordings the true scenario sits beside it, so a wrong prediction stays visible.' : undefined}
          >
            {busy && !result && <BusyPanel label="Running the models" />}
            {busy && result && <BusyPanel label="Running a new diagnosis" />}
            {result && channels ? (
              <div className={busy ? 'pointer-events-none opacity-40 transition-opacity duration-300' : 'transition-opacity duration-300'} aria-busy={busy}>
                <Results r={result} tiers={catalog.tiers} channels={channels} channelsLoading={channelsLoading} />
              </div>
            ) : (
              !busy && (
                <div className="card fade-swap overflow-hidden">
                  <div className="grid items-center gap-6 p-5 sm:p-8 lg:grid-cols-[1.3fr_1fr]">
                    <BridgeView target={IDLE} idle interactive label="Illustrative intact bridge, gently vibrating" />
                    <div>
                      <div className="text-xl font-semibold text-ink">No diagnosis yet</div>
                      <p className="mt-2 text-muted">Run a test recording or upload a file. The bridge then moves into the predicted damage state, with the severity index and remaining life beside it.</p>
                      <p className="mt-3 text-[0.92rem] text-muted">Hover or tab to a pier, span or the tendons to see what damage means for that part.</p>
                      <a href="#diagnose" className="btn btn-ghost mt-5 min-h-11 px-4 text-[0.95rem]">
                        Pick a recording
                      </a>
                    </div>
                  </div>
                </div>
              )
            )}
          </Section>
        </div>

        <Section
          id="explore"
          eyebrow="03 · Explore"
          title="How damage changes the bridge"
          sub={`Drag the severity index or step through the ${catalog.scenarios.length} Z24 scenarios. Spans of ${catalog.spans.join(' + ')} m, two piers, the deck and its ${catalog.totalTendons} tendons, drawn as an illustration, not a measurement.`}
        >
          <div className="card p-5 sm:p-8">
            <Explorer />
          </div>
        </Section>

        <Section id="performance" eyebrow="04 · Accuracy" title="How accurate is it" sub="Final results of every model on recordings from sensor setups never seen during training or tuning.">
          <Performance metrics={metrics} error={metricsError} onRetry={loadMetrics} />
        </Section>

        <Section id="method" eyebrow="05 · Method" title="Method">
          <div className="grid gap-8 md:grid-cols-3">
            {[
              ['Signal', 'One fixed reference accelerometer (Z24 channel 22) or the five reference sensors 22 to 26, band-passed 0.5 to 30 Hz and cut into 20 s windows with 50% overlap, each z-scored.'],
              ['Models', 'WaveNet (channels 22-26), InceptionTime (channel 22) and MiniRocket (channels 22-26), each averaged over three training seeds and combined by a validation-weighted average. Spectral (Welch log-PSD) models were tested and not selected on validation. A separate hierarchical classifier predicts the damage group, then the scenario. A channel-22-only upload runs a reduced single-sensor mode.'],
              ['Severity and RUL', 'Each scenario has a defined damage severity index from 0 to 1. Class probabilities become a DSI distribution, and a power-law degradation model turns it into a remaining-useful-life distribution by Monte Carlo.'],
            ].map(([t, d], i) => (
              <div key={t} className="border-t-2 border-ink pt-5">
                <div className="font-mono text-[0.8rem] text-accent">{String(i + 1).padStart(2, '0')}</div>
                <div className="mt-2 text-xl font-semibold text-ink">{t}</div>
                <p className="mt-2 text-[0.98rem] leading-relaxed text-muted">{d}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 rounded-[var(--radius-lg)] border border-line bg-surface-2 px-6 py-5 text-[0.95rem] leading-relaxed text-ink-2">
            <b className="text-ink">Limitations.</b> The Z24 bridge has no ground-truth lifespan data, so the remaining useful life is a prognostic estimate from the assumed degradation model, not a validated measurement. The classifier was trained on one bridge with 9 sensor setups; neighbouring damage stages (for example 2 versus 4 ruptured tendons) are often confused, and the first reference state is frequently mistaken for a late damage state, most likely because of temperature effects.
          </div>
        </Section>
      </main>

      <footer className="border-t border-line bg-surface-2">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-[0.92rem] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>VibraDiagnose · KU Leuven Z24 Progressive Damage Tests</span>
          <span className="flex flex-wrap gap-x-5 gap-y-2">
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-ink">
              Source code
            </a>
            <a href={`${API_URL}/docs`} target="_blank" rel="noreferrer" className="hover:text-ink">
              API docs
            </a>
            <a href={DASHBOARD_URL} target="_blank" rel="noreferrer" className="hover:text-ink">
              Project dashboard
            </a>
          </span>
        </div>
      </footer>
    </div>
  )
}
