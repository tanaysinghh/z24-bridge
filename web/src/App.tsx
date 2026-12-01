import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Command, ExternalLink, Presentation } from 'lucide-react'
import { api, ApiError, REPO_URL } from './api'
import type { SampleIndex } from './api'
import { live, MAX_DSI, TIMES, useStore, VIEWS } from './state/store'
import { useActiveSection, useReducedMotion } from './hooks'
import { HeroHUD } from './hud/HeroHUD'
import { Fallback, hasWebGL } from './hud/Fallback'
import { Diagnose } from './sections/Diagnose'
import type { Job } from './sections/Diagnose'
import { SignalLab } from './sections/SignalLab'
import { Council } from './sections/Council'
import { Results, TABS } from './sections/Results'
import type { TabId } from './sections/Results'
import { CommandPalette } from './CommandPalette'
import { DemoTour } from './DemoTour'
import { apiChannel, loadSampleChannels, parseUploadChannels } from './signals'
import type { ChannelSet } from './signals'

const Hero3D = lazy(() => import('./scene/Hero3D'))

const NAV = [
  ['console', 'Console'],
  ['diagnose', 'Diagnose'],
  ['signal', 'Signal'],
  ['council', 'Council'],
  ['results', 'Results'],
] as const
const NAV_IDS = NAV.map(([id]) => id)

function initialTab(): TabId {
  const m = location.hash.match(/^#results\/([a-z0-9]+)/)
  const id = m?.[1] as TabId | undefined
  return id && TABS.some(([t]) => t === id) ? id : 'overview'
}

export default function App() {
  const reduced = useReducedMotion()
  const webgl = useMemo(() => hasWebGL(), [])
  useEffect(() => useStore.getState().setFallback(!webgl), [webgl])
  const capture = useMemo(() => new URLSearchParams(location.search).has('capture'), [])
  const [samples, setSamples] = useState<SampleIndex | null>(null)
  const [samplesError, setSamplesError] = useState<string | null>(null)
  const [channels, setChannels] = useState<ChannelSet | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<TabId>(initialTab)
  const [ready, setReady] = useState<string | null>(null)
  const api_ = useStore((s) => s.api)
  const setApi = useStore((s) => s.setApi)
  const setPrediction = useStore((s) => s.setPrediction)
  const prediction = useStore((s) => s.prediction)
  const active = useActiveSection(NAV_IDS)
  const opaque = useRef<HTMLDivElement>(null)
  const lastJob = useRef<Job | null>(null)

  const goTo = useCallback(
    (id: string) => {
      const el = document.getElementById(id === 'console' ? 'console' : id)
      if (id === 'console') window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
      else el?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    },
    [reduced],
  )

  useEffect(() => {
    let cancelled = false
    const t = window.setTimeout(() => !cancelled && setApi('waking'), 900)
    api
      .health()
      .then(() => !cancelled && setApi('online'))
      .catch(() => !cancelled && setApi('error'))
      .finally(() => window.clearTimeout(t))
    api.samples().then(
      (s) => !cancelled && setSamples(s),
      (e: ApiError) => !cancelled && setSamplesError(e.message),
    )
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [setApi])

  useEffect(() => {
    if (location.pathname.replace(/\/$/, '') === '/dashboard' || location.hash.startsWith('#results')) {
      const id = window.setTimeout(() => document.getElementById('results')?.scrollIntoView({ block: 'start' }), 300)
      return () => window.clearTimeout(id)
    }
  }, [])

  useEffect(() => {
    const url = `${location.pathname.replace(/\/dashboard\/?$/, '/')}${tab === 'overview' && !location.hash.startsWith('#results') ? location.hash : `#results/${tab}`}`
    if (location.hash.startsWith('#results') || tab !== 'overview') history.replaceState(null, '', url)
  }, [tab])

  const run = useCallback(
    async (job: Job) => {
      lastJob.current = job
      const quality = useStore.getState().quality
      if (quality !== 'low') useStore.getState().setQuality('low')
      setBusy(true)
      setError(null)
      setReady(null)
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
      try {
        const p = job.kind === 'sample' ? await api.predictSample(job.id) : await api.predictFile(job.file, job.fs)
        setApi('online')
        setPrediction(p, job.kind === 'sample' ? job.id : null)
        useStore.getState().setView('focus')
        setChannels(apiChannel(p.signal))
        setReady(p.prediction.scenario)
        const richer = job.kind === 'sample' ? await loadSampleChannels(job.id) : await parseUploadChannels(job.file, job.fs)
        if (richer && lastJob.current === job) setChannels(richer)
      } catch (e) {
        setError(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Something went wrong.')
      } finally {
        setBusy(false)
        if (quality !== 'low') useStore.getState().setQuality(quality)
      }
    },
    [reduced, setApi, setPrediction],
  )

  useEffect(() => {
    if (!ready) return
    const id = window.setTimeout(() => setReady(null), 9000)
    return () => window.clearTimeout(id)
  }, [ready])

  useEffect(() => {
    let raf = 0
    const measure = () => {
      raf = 0
      live.scroll = Math.min(1, Math.max(0, window.scrollY / window.innerHeight))
      const top = opaque.current?.getBoundingClientRect().top ?? Infinity
      const covered = top <= 0
      if (useStore.getState().heroPaused !== covered) useStore.getState().setHeroPaused(covered)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    measure()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useStore.getState()
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        st.setPalette(!st.palette)
        return
      }
      const el = e.target as HTMLElement
      if (st.palette || el.closest('input, textarea, select, [contenteditable="true"], [role="slider"]')) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      const view = VIEWS.find((v) => v.key.toLowerCase() === k)
      if (view) return st.setView(view.id)
      if (k === '/') return (e.preventDefault(), st.setPalette(true))
      if (k === 'b') return st.toggleBlueprint()
      if (k === 'x') return st.toggleXray()
      if (k === 'r') return st.resetScene()
      if (k === 'c') return st.replayCollapse()
      if (k === 't') {
        const i = TIMES.findIndex((t) => t.id === st.time)
        return st.setTime(TIMES[(i + 1) % TIMES.length].id)
      }
      if (k === ' ' && !el.closest('button, a')) return (e.preventDefault(), st.setAmbient(!st.ambient))
      if ((k === 'arrowright' || k === 'arrowleft') && window.scrollY < window.innerHeight * 0.5 && !el.closest('button, a, [role="tab"]')) {
        e.preventDefault()
        st.setDsi(Math.min(MAX_DSI, Math.max(0, st.dsi + (k === 'arrowright' ? 0.05 : -0.05))))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const startDemo = useCallback(() => useStore.getState().setTour(true), [])
  const wake = busy ? 'running' : api_ === 'waking' ? 'waking' : null

  return (
    <>
      <a className="skip" href="#diagnose">
        Skip to the diagnosis
      </a>
      {webgl ? (
        <div className="vd-canvas-wrap">
          <img className="vd-still" src="/hero-still.jpg" alt="" aria-hidden="true" />
          <Suspense fallback={null}>
            <Hero3D capture={capture} />
          </Suspense>
        </div>
      ) : (
        <Fallback />
      )}
      <nav className="nav" aria-label="Primary">
        <a className="brand" href="#console" onClick={(e) => (e.preventDefault(), goTo('console'))}>
          <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
            <rect x="1" y="1" width="30" height="30" rx="8" fill="none" stroke="#5cc8e6" strokeOpacity="0.6" />
            <path d="M5 19h22M9 19v6M23 19v6M5 15c4-5 18-5 22 0" fill="none" stroke="#e8edf4" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          VibraDiagnose <small>Z24 structural analysis console</small>
        </a>
        <div className="nav-links">
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={active === id || (id === 'console' && !active)} onClick={(e) => (e.preventDefault(), goTo(id))}>
              {label}
            </a>
          ))}
        </div>
        <div className="nav-right">
          <span className={`chip ${api_ === 'online' ? 'chip-good' : api_ === 'error' ? 'chip-bad' : ''}`} role="status" title="Analysis API status">
            <span className="dot" />
            API {api_ === 'online' ? 'ONLINE' : api_ === 'error' ? 'OFFLINE' : api_ === 'waking' ? 'WAKING' : 'CHECKING'}
          </span>
          <button type="button" className="btn desktop-only" onClick={startDemo}>
            <Presentation size={16} /> Guided demo
          </button>
          <button type="button" className="btn" onClick={() => useStore.getState().setPalette(true)} aria-label="Open command palette">
            <Command size={16} />
            <kbd className="desktop-only">Ctrl K</kbd>
          </button>
        </div>
      </nav>
      <main id="main">
        <HeroHUD wake={wake} />
        <div className="main">
          <div className="peek" aria-hidden="true" />
          <div className="sheet">
            <Diagnose samples={samples} samplesError={samplesError} onRun={run} busy={busy} error={error} />
            <SignalLab set={channels} prediction={prediction} />
            <Council p={prediction} />
          </div>
          <div className="opaque" ref={opaque}>
            <Results tab={tab} setTab={setTab} />
            <footer className="footer">
              <div className="section" style={{ padding: 0, display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                  <a href="/docs" target="_blank" rel="noreferrer">
                    API documentation <ExternalLink size={12} />
                  </a>
                  <a href={REPO_URL} target="_blank" rel="noreferrer">
                    Source repository <ExternalLink size={12} />
                  </a>
                </div>
                <p style={{ margin: 0 }}>
                  The 3D bridge, damage and collapse are illustrative visualisations, not structural simulations. DSI 1 marks end of service in the degradation model, not a predicted collapse. Numbers come from the committed result files and the live API. Textures and sky: CC0 assets from Poly Haven, listed in docs/asset_licenses.md.
                </p>
              </div>
            </footer>
          </div>
        </div>
      </main>
      {ready && (
        <div className="glass toast" role="status">
          Diagnosis ready: <b>{ready}</b>
          <button type="button" className="btn btn-primary" onClick={() => (setReady(null), goTo('diagnose'))}>
            View analysis ↓
          </button>
        </div>
      )}
      <CommandPalette goTo={goTo} setTab={setTab} startDemo={startDemo} />
      <DemoTour goTo={goTo} setTab={setTab} run={run} />
    </>
  )
}
