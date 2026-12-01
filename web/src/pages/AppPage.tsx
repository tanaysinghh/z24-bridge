import { lazy, Suspense, useEffect, useMemo, useRef } from 'react'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { REPO_URL } from '../api'
import { live, MAX_DSI, TIMES, useStore, VIEWS } from '../state/store'
import { HeroHUD } from '../hud/HeroHUD'
import { Fallback, hasWebGL } from '../hud/Fallback'
import { Diagnose } from '../sections/Diagnose'
import { SignalLab } from '../sections/SignalLab'
import { Council } from '../sections/Council'
import { cancelSequence, resetAll, run, skipSequence } from '../diagnosis'
import { navigate } from '../router'

const Hero3D = lazy(() => import('../scene/Hero3D'))
const RUNNING = ['pullback', 'playback', 'collapse', 'zoomin', 'overlay']

export default function AppPage({ active, goApp }: { active: boolean; goApp: (id: string) => void }) {
  const webgl = useMemo(() => hasWebGL(), [])
  useEffect(() => useStore.getState().setFallback(!webgl), [webgl])
  const capture = useMemo(() => new URLSearchParams(location.search).has('capture'), [])
  const api_ = useStore((s) => s.api)
  const busy = useStore((s) => s.busy)
  const livePrediction = useStore((s) => s.prediction)
  const liveChannels = useStore((s) => s.channels)
  const seq = useStore((s) => s.seq)
  const settled = !RUNNING.includes(seq)
  const held = useRef({ prediction: livePrediction, channels: liveChannels })
  if (settled) held.current = { prediction: livePrediction, channels: liveChannels }
  const { prediction, channels } = held.current
  const samples = useStore((s) => s.samples)
  const samplesError = useStore((s) => s.samplesError)
  const error = useStore((s) => s.error)
  const opaque = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!active) return
    const id = location.hash.replace('#', '')
    if (id && id !== 'console') {
      const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 350)
      return () => window.clearTimeout(t)
    }
  }, [active])

  useEffect(() => {
    if (!active) return
    let raf = 0
    const measure = () => {
      raf = 0
      live.scroll = Math.min(1, Math.max(0, window.scrollY / window.innerHeight))
      const top = opaque.current?.getBoundingClientRect().top ?? Infinity
      const covered = top <= 0 || window.scrollY > window.innerHeight * 1.15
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
  }, [active])

  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      const st = useStore.getState()
      const el = e.target as HTMLElement
      if (st.palette || el.closest('input, textarea, select, [contenteditable="true"], [role="slider"]')) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (RUNNING.includes(st.seq)) {
        if (k === 'escape') skipSequence()
        return
      }
      const view = VIEWS.find((v) => v.key.toLowerCase() === k)
      if (view) return st.setView(view.id)
      if (k === '/') return (e.preventDefault(), st.setPalette(true))
      if (k === 'b') return st.toggleBlueprint()
      if (k === 'x') return st.toggleXray()
      if (k === 'r') return resetAll()
      if (k === 'c') return (cancelSequence(), st.replayCollapse())
      if (k === 'd') {
        const order = ['clean', 'standard', 'technical'] as const
        return st.setDetail(order[(order.indexOf(st.detail) + 1) % order.length])
      }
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
  }, [active])

  const wake = busy ? 'running' : api_ === 'waking' ? 'waking' : null

  return (
    <>
      {webgl ? (
        <div className="vd-canvas-wrap" style={{ visibility: active ? 'visible' : 'hidden' }}>
          <img className="vd-still" src="/hero-still.jpg" alt="" aria-hidden="true" />
          <Suspense fallback={null}>
            <Hero3D capture={capture} />
          </Suspense>
        </div>
      ) : (
        active && <Fallback />
      )}
      <main id="main-app">
        <HeroHUD wake={wake} />
        <div className="main">
          <div className="peek" aria-hidden="true" />
          <div className="sheet">
            <Diagnose samples={samples} samplesError={samplesError} onRun={run} busy={busy} error={error} prediction={prediction} />
            <SignalLab set={channels} prediction={prediction} />
            <Council p={prediction} />
          </div>
          <div className="opaque" ref={opaque}>
            <footer className="footer">
              <div className="footer-in">
                <a href="/dashboard" onClick={(e) => (e.preventDefault(), navigate('/dashboard'))}>
                  <ArrowLeft size={12} /> Results dashboard
                </a>
                <a href="#console" onClick={(e) => (e.preventDefault(), goApp('console'))}>
                  Back to the bridge
                </a>
                <a href="/docs" target="_blank" rel="noreferrer">
                  API documentation <ExternalLink size={12} />
                </a>
                <a href={REPO_URL} target="_blank" rel="noreferrer">
                  Source repository <ExternalLink size={12} />
                </a>
                <p>
                  The 3D bridges, damage, collapse and diagnostic overlay are illustrative visualisations, not structural simulations. The river crossing is a generic illustration, not the Z24. DSI 1 marks end of service in the degradation model, not a predicted collapse. Overlay locations are inferred from the predicted damage type, not localised from the sensors. Numbers come from the committed result files and the live API. Textures and sky: CC0 assets from Poly Haven, listed in docs/asset_licenses.md.
                </p>
              </div>
            </footer>
          </div>
        </div>
      </main>
    </>
  )
}
