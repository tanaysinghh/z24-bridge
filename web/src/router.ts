import { useSyncExternalStore } from 'react'

export type Route = '/' | '/dashboard' | '/app'

const LEGACY_APP = /^#(console|diagnose|signal|council)\b/

function normalise(): Route {
  const path = location.pathname.replace(/\/+$/, '') || '/'
  if (path === '/dashboard') return '/dashboard'
  if (path === '/app') return '/app'
  return '/'
}

function redirectLegacy() {
  const path = location.pathname.replace(/\/+$/, '') || '/'
  if (path !== '/') return
  if (location.hash.startsWith('#results')) history.replaceState(null, '', `/dashboard${location.hash}`)
  else if (LEGACY_APP.test(location.hash)) history.replaceState(null, '', `/app${location.search}${location.hash}`)
}

if (typeof window !== 'undefined') redirectLegacy()

const listeners = new Set<() => void>()
let current: Route = typeof window !== 'undefined' ? normalise() : '/'

function emit() {
  const next = normalise()
  if (next === current) return
  current = next
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', emit)
  window.addEventListener('hashchange', () => {
    redirectLegacy()
    emit()
  })
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  const url = new URL(to, location.origin)
  const same = url.pathname === location.pathname && url.search === location.search
  if (opts.replace) history.replaceState(null, '', url.pathname + url.search + url.hash)
  else history.pushState(null, '', url.pathname + url.search + url.hash)
  emit()
  if (!same && !url.hash) window.scrollTo({ top: 0, behavior: 'auto' })
  window.dispatchEvent(new Event('vd:navigate'))
}

export function useRoute() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
    () => current,
  )
}

export const getRoute = () => current
