import { useEffect, useRef } from 'react'
import { createBridge, REST } from '../bridge/engine'
import type { BridgeController, BridgeParams } from '../bridge/engine'
import { catalog, parts } from '../bridge/catalog'
import { mountExplorer } from '../bridge/explorer'

type Props = {
  target: Partial<BridgeParams>
  playKey?: unknown
  assemble?: boolean
  idle?: boolean
  interactive?: boolean
  showSpans?: boolean
  badge?: string
  label?: string
  className?: string
}

export function BridgeView({ target, playKey, assemble = false, idle = false, interactive = true, showSpans = true, badge, label, className = '' }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const ctrl = useRef<BridgeController | null>(null)
  const last = useRef<unknown>(Symbol('none'))
  const visible = useRef(true)

  useEffect(() => {
    if (!host.current) return
    const c = createBridge(host.current, {
      tiers: catalog.tiers,
      spans: catalog.spans,
      totalTendons: catalog.totalTendons,
      anchors: catalog.anchors,
      parts: interactive ? parts : undefined,
      interactive,
      showSpans,
      badge,
      label,
    })
    ctrl.current = c
    return () => {
      c.destroy()
      ctrl.current = null
      last.current = Symbol('none')
    }
  }, [interactive, showSpans, badge, label])

  useEffect(() => {
    const c = ctrl.current
    if (!c) return
    c.assembleLoop(assemble)
  }, [assemble])

  useEffect(() => {
    const c = ctrl.current
    if (!c || assemble) return
    const { collapse, ...rest } = { ...REST, ...target }
    if (playKey !== undefined && playKey !== last.current) {
      last.current = playKey
      c.replay({ ...REST }, rest)
    } else c.set(rest)
    if (collapse !== undefined) c.set({ collapse })
  }, [target, playKey, assemble])

  useEffect(() => {
    const el = host.current
    const c = ctrl.current
    if (!el || !c || !idle) return
    const io = new IntersectionObserver((entries) => {
      visible.current = entries.some((e) => e.isIntersecting)
      c.set({ vib: visible.current ? 2.2 : 0 }, { animate: false })
    })
    io.observe(el)
    return () => {
      io.disconnect()
      c.set({ vib: 0 }, { animate: false })
    }
  }, [idle])

  return <div ref={host} className={className} />
}

export function Explorer() {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!host.current) return
    const ex = mountExplorer(host.current, catalog, { idPrefix: 'explore' })
    return () => ex.destroy()
  }, [])
  return <div ref={host} />
}
