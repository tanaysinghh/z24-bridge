import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Command, Presentation } from 'lucide-react'
import { api } from './api'
import { useStore } from './state/store'
import { useActiveSection } from './hooks'
import { navigate, useRoute } from './router'
import type { Route } from './router'
import { TABS } from './tabs'
import type { TabId } from './tabs'
import { CommandPalette } from './CommandPalette'
import { DemoTour } from './DemoTour'
import { Landing } from './pages/Landing'
import { cancelSequence, loadSamples } from './diagnosis'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const AppPage = lazy(() => import('./pages/AppPage'))

const APP_SECTIONS = [
  ['console', 'Console'],
  ['diagnose', 'Diagnose'],
  ['signal', 'Signal'],
  ['council', 'Council'],
] as const
const APP_IDS = APP_SECTIONS.map(([id]) => id)

function initialTab(): TabId {
  const m = location.hash.match(/^#results\/([a-z0-9]+)/)
  const id = m?.[1] as TabId | undefined
  return id && TABS.some(([t]) => t === id) ? id : 'overview'
}

export function scrollToId(id: string, smooth = true) {
  const behavior: ScrollBehavior = smooth && !document.documentElement.classList.contains('reduce-motion') ? 'smooth' : 'auto'
  if (id === 'console' || id === 'top') return window.scrollTo({ top: 0, behavior })
  document.getElementById(id)?.scrollIntoView({ behavior, block: 'start' })
}

function Brand() {
  return (
    <a className="brand" href="/" onClick={(e) => (e.preventDefault(), navigate('/'))}>
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
        <rect x="1" y="1" width="30" height="30" rx="8" fill="none" stroke="#5cc8e6" strokeOpacity="0.6" />
        <path d="M5 19h22M9 19v6M23 19v6M5 15c4-5 18-5 22 0" fill="none" stroke="#e8edf4" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      VibraDiagnose <small>Structural analysis console</small>
    </a>
  )
}

function Nav({ route, goApp }: { route: Route; goApp: (id: string) => void }) {
  const api_ = useStore((s) => s.api)
  const active = useActiveSection(APP_IDS)
  const link = (to: Route, label: string) => (
    <a href={to} aria-current={route === to ? 'page' : undefined} onClick={(e) => (e.preventDefault(), navigate(to))}>
      {label}
    </a>
  )
  return (
    <nav className="nav" aria-label="Primary">
      <Brand />
      {route !== '/' && (
        <div className="nav-links">
          {link('/dashboard', 'Dashboard')}
          {link('/app', 'App')}
          {route === '/app' && (
            <>
              <span className="nav-div" aria-hidden="true" />
              {APP_SECTIONS.map(([id, label]) => (
                <a key={id} href={`#${id}`} aria-current={active === id || (id === 'console' && !active) ? 'location' : undefined} onClick={(e) => (e.preventDefault(), goApp(id))}>
                  {label}
                </a>
              ))}
            </>
          )}
        </div>
      )}
      <div className="nav-right">
        {route !== '/' && (
          <span className={`chip ${api_ === 'online' ? 'chip-good' : api_ === 'error' ? 'chip-bad' : ''}`} role="status" title="Analysis API status">
            <span className="dot" />
            API {api_ === 'online' ? 'ONLINE' : api_ === 'error' ? 'OFFLINE' : api_ === 'waking' ? 'WAKING' : 'CHECKING'}
          </span>
        )}
        {route !== '/' && (
          <button type="button" className="btn desktop-only" onClick={() => useStore.getState().setTour(true)}>
            <Presentation size={16} /> Guided demo
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={() => useStore.getState().setPalette(true)} aria-label="Open command palette">
          <Command size={16} />
          <kbd className="desktop-only">Ctrl K</kbd>
        </button>
      </div>
    </nav>
  )
}

export default function Shell() {
  const route = useRoute()
  const [tab, setTabState] = useState<TabId>(initialTab)
  const [appVisited, setAppVisited] = useState(route === '/app')
  const setApi = useStore((s) => s.setApi)

  useEffect(() => {
    if (route !== '/dashboard') return
    const sync = () => {
      const m = location.hash.match(/^#results\/([a-z0-9]+)/)
      const id = m?.[1] as TabId | undefined
      if (id && TABS.some(([t]) => t === id)) setTabState(id)
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [route])

  useEffect(() => {
    if (route === '/app') setAppVisited(true)
    if (route !== '/app') cancelSequence()
    useStore.getState().setHeroPaused(route !== '/app')
    document.title = route === '/dashboard' ? 'Results dashboard · VibraDiagnose' : route === '/app' ? 'Bridge console · VibraDiagnose' : 'VibraDiagnose'
  }, [route])

  useEffect(() => {
    let cancelled = false
    const t = window.setTimeout(() => !cancelled && setApi('waking'), 900)
    api
      .health()
      .then(() => !cancelled && setApi('online'))
      .catch(() => !cancelled && setApi('error'))
      .finally(() => window.clearTimeout(t))
    loadSamples()
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [setApi])

  const setTab = useCallback((t: TabId) => {
    setTabState(t)
    if (location.pathname.startsWith('/dashboard')) history.replaceState(null, '', t === 'overview' ? '/dashboard' : `/dashboard#results/${t}`)
  }, [])

  const goApp = useCallback((id: string) => {
    if (location.pathname.replace(/\/+$/, '') !== '/app') {
      navigate(`/app#${id}`)
      window.setTimeout(() => scrollToId(id, false), 450)
    } else scrollToId(id)
  }, [])

  const goDashboard = useCallback(
    (t?: TabId) => {
      if (t) setTabState(t)
      navigate(t && t !== 'overview' ? `/dashboard#results/${t}` : '/dashboard')
      if (t) window.setTimeout(() => scrollToId('results', false), 350)
    },
    [],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useStore.getState()
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        st.setPalette(!st.palette)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <a className="skip" href={route === '/app' ? '#diagnose' : '#main'}>
        {route === '/app' ? 'Skip to the diagnosis' : 'Skip to content'}
      </a>
      <Nav route={route} goApp={goApp} />
      {route === '/' && <Landing />}
      {route === '/dashboard' && (
        <Suspense fallback={<div className="page-loading" aria-busy="true" />}>
          <Dashboard tab={tab} setTab={setTab} />
        </Suspense>
      )}
      {appVisited && (
        <div hidden={route !== '/app'} className="app-route">
          <Suspense fallback={<div className="page-loading" aria-busy="true" />}>
            <AppPage active={route === '/app'} goApp={goApp} />
          </Suspense>
        </div>
      )}
      <CommandPalette goApp={goApp} goDashboard={goDashboard} />
      <DemoTour goApp={goApp} goDashboard={goDashboard} />
    </>
  )
}
