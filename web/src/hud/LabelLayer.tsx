import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { live, useStore } from '../state/store'
import { useLabelSpecs } from '../scene/labels'
import type { LabelSpec, LabelTone } from '../scene/labels'
import { sceneDef } from '../scene/defs'
import { partsFor } from '../parts'

function Icon({ tone }: { tone: LabelTone }) {
  if (tone === 'sound')
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    )
  if (tone === 'warning')
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
        <path d="M12 8v5M12 17h.01" />
        <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" strokeWidth="2" />
      </svg>
    )
  if (tone === 'critical')
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
        <path d="M18 6 6 18M6 6l12 12" />
      </svg>
    )
  return null
}

const visibleGroups = (detail: string) => ({ part: detail !== 'clean' })

export function LabelLayer() {
  const specs = useLabelSpecs()
  const scene = useStore((s) => s.scene)
  const detail = useStore((s) => s.detail)
  const hover = useStore((s) => s.hoverPart)
  const selected = useStore((s) => s.selectedPart)
  const collapse = useStore((s) => s.collapsePhase)
  const seq = useStore((s) => s.seq)
  const fallback = useStore((s) => s.fallback)
  const xray = useStore((s) => s.xray)
  const def = sceneDef(scene)
  const parts = partsFor(scene)
  const partSpecs = useMemo<LabelSpec[]>(() => {
    if (collapse !== 'idle' || (seq !== 'idle' && seq !== 'done')) return []
    const showAll = visibleGroups(detail).part
    return def.anchors
      .filter((a) => parts[a.id])
      .filter((a) => showAll || a.id === hover || a.id === selected)
      .filter((a) => (a.id === 'tendons' || a.id === 'anchorsK' ? showAll || xray || a.id === hover || a.id === selected : true))
      .map((a) => ({ id: `part-${a.id}`, text: parts[a.id]!.title, pos: a.pos, priority: a.id === hover || a.id === selected ? 50 : a.priority, tone: 'part' as const, group: 'part' as const }))
  }, [def, parts, detail, hover, selected, collapse, seq, xray])
  const all = useMemo(() => [...specs, ...partSpecs].sort((a, b) => b.priority - a.priority), [specs, partSpecs])
  const els = useRef(new Map<string, HTMLDivElement>())
  const sizes = useRef(new Map<string, [number, number]>())
  useLayoutEffect(() => {
    for (const s of all) {
      const el = els.current.get(s.id)
      if (el) sizes.current.set(s.id, [el.offsetWidth, el.offsetHeight])
    }
  }, [all])
  useEffect(() => {
    let raf = 0
    const rects: [number, number, number, number][] = []
    const hud: [number, number, number, number][] = []
    let hudAt = 0
    const SEL = '.hud-readout, .dock, .scene-switch, .overlay-card, .diag-card, .seq-bar, .part-panel, .hud-instruments, .result-bar, .banner, .nav, .tour-card, .wake-card'
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const now = performance.now()
      if (now - hudAt > 250) {
        hudAt = now
        hud.length = 0
        document.querySelectorAll(SEL).forEach((el) => {
          const b = el.getBoundingClientRect()
          if (b.width && b.height) hud.push([b.left - 4, b.top - 4, b.right + 4, b.bottom + 4])
        })
      }
      const st = useStore.getState()
      const hidden = !live.camReady || st.heroPaused
      const m = live.viewProj
      const W = live.viewW
      const H = live.viewH
      rects.length = 0
      rects.push(...hud)
      for (const s of all) {
        const el = els.current.get(s.id)
        if (!el) continue
        let alpha = 0
        let x = 0
        let y = 0
        if (!hidden) {
          const [px, py, pz] = s.pos
          const cw = m[3] * px + m[7] * py + m[11] * pz + m[15]
          if (cw > 1e-4) {
            const nx = (m[0] * px + m[4] * py + m[8] * pz + m[12]) / cw
            const ny = (m[1] * px + m[5] * py + m[9] * pz + m[13]) / cw
            const nz = (m[2] * px + m[6] * py + m[10] * pz + m[14]) / cw
            if (Math.abs(nx) < 1.02 && Math.abs(ny) < 1.02 && nz < 1) {
              const ax = (nx * 0.5 + 0.5) * W
              const ay = (0.5 - ny * 0.5) * H
              const [w, h] = sizes.current.get(s.id) ?? [80, 24]
              const revealed = s.reveal === undefined || live.sweepX >= s.reveal
              const tries: [number, number][] = s.group === 'dim' ? [[0, 0]] : [[0, 0], [w / 2 + 10, 0], [-(w / 2 + 10), 0], [0, -(h + 8)], [0, h + 8], [w / 2 + 10, -(h + 8)]]
              for (const [dx, dy] of revealed ? tries : []) {
                const cx = ax + dx
                const cy = ay + dy
                const r: [number, number, number, number] = [cx - w / 2 - 5, cy - h / 2 - 4, cx + w / 2 + 5, cy + h / 2 + 4]
                if (r[0] < 4 || r[2] > W - 4 || r[1] < 4 || r[3] > H - 4) continue
                if (rects.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1])) continue
                rects.push(r)
                x = cx
                y = cy
                alpha = s.group === 'overlay' ? live.overlayAlpha : live.annotAlpha
                break
              }
            }
          }
        }
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`
        el.style.opacity = alpha.toFixed(3)
        el.style.visibility = alpha > 0.01 ? 'visible' : 'hidden'
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [all])
  if (fallback) return null
  return (
    <div className="label-layer" aria-hidden="true">
      {all.map((s) => (
        <div key={s.id} ref={(r) => void (r ? els.current.set(s.id, r) : els.current.delete(s.id))} className={`vd-label vd-label-${s.tone}`}>
          <Icon tone={s.tone} />
          <span>{s.text}</span>
          {s.sub && <small>{s.sub}</small>}
        </div>
      ))}
    </div>
  )
}
