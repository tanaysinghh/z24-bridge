import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { RefObject } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

function subscribeMotion(cb: () => void) {
  const m = window.matchMedia(QUERY)
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}

export const FORCE_REDUCED = typeof location !== 'undefined' && new URLSearchParams(location.search).get('motion') === 'reduce'

export function prefersReducedMotion() {
  return FORCE_REDUCED || window.matchMedia(QUERY).matches
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => false)
}

export function useSeenOnce<T extends Element>(ref: RefObject<T | null>, threshold = 0.2) {
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true)
          io.disconnect()
        }
      },
      { threshold },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [ref, seen, threshold])
  return seen
}

export function useTweened(value: number, active: boolean, duration = 900) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(0)
  const from = useRef(0)
  const live = useRef(0)
  useEffect(() => {
    if (!active) return
    if (reduced) {
      live.current = value
      return
    }
    from.current = live.current
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const u = Math.min(1, (now - start) / duration)
      const e = 1 - Math.pow(1 - u, 3)
      const v = from.current + (value - from.current) * e
      live.current = v
      setShown(v)
      if (u < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, active, reduced, duration])
  if (!active) return 0
  return reduced ? value : shown
}

export function useElapsed() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const id = window.setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 250)
    return () => window.clearInterval(id)
  }, [])
  return seconds
}

export function useActiveSection(ids: readonly string[]) {
  const [active, setActive] = useState<string | null>(null)
  useEffect(() => {
    let raf = 0
    const measure = () => {
      raf = 0
      const line = window.innerHeight * 0.4
      let current: string | null = null
      for (const id of ids) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top <= line) current = id
      }
      setActive(current)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    onScroll()
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [ids])
  return active
}
