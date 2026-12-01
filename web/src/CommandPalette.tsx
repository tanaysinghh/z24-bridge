import { useEffect, useMemo, useRef, useState } from 'react'
import { catalog } from './bridge/catalog'
import { DETAILS, SCENES, TIMES, useStore, VIEWS } from './state/store'
import { TABS } from './tabs'
import type { TabId } from './tabs'
import { navigate } from './router'
import { cancelSequence, replaySequence, resetAll, skipSequence } from './diagnosis'

type Item = { id: string; label: string; kind: string; run: () => void }

export function CommandPalette({ goApp, goDashboard }: { goApp: (id: string) => void; goDashboard: (t?: TabId) => void }) {
  const open = useStore((s) => s.palette)
  const setOpen = useStore((s) => s.setPalette)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const items = useMemo<Item[]>(() => {
    const st = () => useStore.getState()
    const onApp = (fn: () => void) => () => {
      cancelSequence()
      fn()
      goApp('console')
    }
    return [
      { id: 'p-home', label: 'Landing page', kind: 'Page', run: () => navigate('/') },
      { id: 'p-dash', label: 'Results dashboard', kind: 'Page', run: () => goDashboard() },
      { id: 'p-app', label: 'Interactive app', kind: 'Page', run: () => goApp('console') },
      ...[
        ['console', 'Bridge console'],
        ['diagnose', 'Run a diagnosis'],
        ['signal', 'Signal and spectrum'],
        ['council', 'Model council'],
      ].map(([id, label]) => ({ id: `s-${id}`, label: `App · ${label}`, kind: 'Section', run: () => goApp(id) })),
      ...TABS.map(([id, label]) => ({ id: `t-${id}`, label: `Dashboard · ${label}`, kind: 'Results', run: () => goDashboard(id) })),
      ...SCENES.map((s) => ({ id: `sc-${s.id}`, label: `Scene · ${s.label}`, kind: s.hint, run: onApp(() => st().setScene(s.id)) })),
      ...DETAILS.map((d) => ({ id: `dl-${d.id}`, label: `Detail · ${d.label}`, kind: 'Key D', run: onApp(() => st().setDetail(d.id)) })),
      ...catalog.scenarios.map((s) => ({ id: `c-${s.label}`, label: `${String(s.label).padStart(2, '0')} · ${s.name}`, kind: `DSI ${s.dsi.toFixed(2)}`, run: onApp(() => st().setScenario(s.label)) })),
      ...VIEWS.map((v) => ({ id: `v-${v.id}`, label: `View · ${v.label}`, kind: `Key ${v.key}`, run: onApp(() => st().setView(v.id)) })),
      ...TIMES.map((t) => ({ id: `d-${t.id}`, label: `Time of day · ${t.label}`, kind: 'Lighting', run: onApp(() => st().setTime(t.id)) })),
      { id: 'a-demo', label: 'Start the guided demo (about 90 s)', kind: 'Action', run: () => st().setTour(true) },
      { id: 'a-replayseq', label: 'Replay the diagnosis sequence', kind: 'Action', run: () => (goApp('console'), replaySequence()) },
      { id: 'a-skip', label: 'Skip the running sequence', kind: 'Esc', run: skipSequence },
      { id: 'a-blue', label: 'Toggle blueprint mode', kind: 'Key B', run: onApp(() => st().toggleBlueprint()) },
      { id: 'a-xray', label: 'Toggle X-ray (tendons)', kind: 'Key X', run: onApp(() => st().toggleXray()) },
      { id: 'a-amb', label: 'Play or pause traffic and ambient motion', kind: 'Space', run: () => st().setAmbient(!st().ambient) },
      { id: 'a-reset', label: 'Reset the scene', kind: 'Key R', run: onApp(resetAll) },
      { id: 'a-collapse', label: 'Replay the end-of-service collapse', kind: 'Key C', run: onApp(() => st().replayCollapse()) },
      { id: 'a-slow', label: 'Toggle slow motion', kind: 'Action', run: () => st().setSlowmo(!st().slowmo) },
    ]
  }, [goApp, goDashboard])
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return items.filter((i) => words.every((w) => `${i.label} ${i.kind}`.toLowerCase().includes(w))).slice(0, 60)
  }, [items, q])
  useEffect(() => {
    if (open) {
      setQ('')
      setSel(0)
      requestAnimationFrame(() => input.current?.focus())
    }
  }, [open])
  useEffect(() => setSel(0), [q])
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [sel])
  if (!open) return null
  const choose = (i: Item | undefined) => {
    if (!i) return
    setOpen(false)
    i.run()
  }
  return (
    <div className="palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Jump to a page, section, scene, scenario, view or action…"
          aria-label="Search commands"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={shown[sel] ? `pi-${shown[sel].id}` : undefined}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') (e.preventDefault(), setSel((s) => Math.min(shown.length - 1, s + 1)))
            if (e.key === 'ArrowUp') (e.preventDefault(), setSel((s) => Math.max(0, s - 1)))
            if (e.key === 'Enter') (e.preventDefault(), choose(shown[sel]))
            if (e.key === 'Escape') setOpen(false)
          }}
        />
        <ul ref={listRef} id="palette-list" role="listbox">
          {shown.map((i, k) => (
            <li key={i.id} role="presentation">
              <button type="button" id={`pi-${i.id}`} role="option" aria-selected={k === sel} onMouseEnter={() => setSel(k)} onClick={() => choose(i)}>
                {i.label}
                <span className="kind">{i.kind}</span>
              </button>
            </li>
          ))}
          {!shown.length && <li style={{ padding: 14, color: 'var(--color-muted)' }}>No matches.</li>}
        </ul>
        <footer>
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>Enter</kbd> run
          </span>
          <span>
            <kbd>Esc</kbd> close
          </span>
        </footer>
      </div>
    </div>
  )
}
