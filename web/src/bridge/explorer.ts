import { createBridge, REST } from './engine'
import type { BridgeController, BridgeParams } from './engine'
import type { Catalog, Scenario } from './scenarios'
import { damageFor, damageLabels, isCumulative, NO_DAMAGE, partInfo, tierFor } from './scenarios'

export type Explorer = { bridge: BridgeController; destroy: () => void }

const ICON_REPLAY = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>'
const ICON_RESET = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'
const ICON_PREV = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>'
const ICON_NEXT = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>'

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: Element, html?: string) {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  if (html !== undefined) node.innerHTML = html
  if (parent) parent.appendChild(node)
  return node
}

export function tierGradient(catalog: Catalog, host: Element) {
  const css = getComputedStyle(host)
  const stops = catalog.tiers.map((t, i) => {
    const c = css.getPropertyValue(`--color-tier-${i}`).trim() || '#64748b'
    return `${c} ${(t.lower * 100).toFixed(1)}% ${(Math.min(t.upper, 1) * 100).toFixed(1)}%`
  })
  return `linear-gradient(to right, ${stops.join(', ')})`
}

export function mountExplorer(host: HTMLElement, catalog: Catalog, opts: { idPrefix?: string } = {}): Explorer {
  const id = opts.idPrefix ?? `vdx${Math.random().toString(36).slice(2, 7)}`
  host.classList.add('vdx')
  const head = el('div', 'vdx-head', host)
  const seg = el('div', 'vdx-seg', head)
  seg.setAttribute('role', 'radiogroup')
  seg.setAttribute('aria-label', 'Explore the bridge by')
  const segSev = el('button', 'vdx-seg-btn', seg, 'Severity slider')
  const segSc = el('button', 'vdx-seg-btn', seg, 'Z24 scenario')
  const actions = el('div', 'vdx-actions', head)
  const replayBtn = el('button', 'vdx-btn', actions, `${ICON_REPLAY}<span>Replay</span>`)
  const resetBtn = el('button', 'vdx-btn', actions, `${ICON_RESET}<span>Reset</span>`)
  for (const b of [segSev, segSc, replayBtn, resetBtn]) b.type = 'button'
  segSev.setAttribute('role', 'radio')
  segSc.setAttribute('role', 'radio')

  const bridgeHost = el('div', 'vdx-bridge', host)
  const bridge = createBridge(bridgeHost, {
    tiers: catalog.tiers,
    spans: catalog.spans,
    totalTendons: catalog.totalTendons,
    anchors: catalog.anchors,
    parts: partInfo(catalog),
    label: 'Illustrative Z24 bridge',
  })

  const readout = el('div', 'vdx-readout', host)
  readout.setAttribute('aria-live', 'polite')
  const chip = el('div', 'vdx-tier', readout)
  el('span', 'vdx-tier-dot', chip)
  const chipText = el('span', 'vdx-tier-text', chip)
  const damages = el('ul', 'vdx-damage', readout)
  damages.setAttribute('aria-label', 'Damage shown')

  const sevPanel = el('div', 'vdx-panel', host)
  const sevLabel = el('label', 'vdx-label', sevPanel, 'Damage Severity Index')
  sevLabel.htmlFor = `${id}-dsi`
  const rangeWrap = el('div', 'vdx-range', sevPanel)
  const range = el('input', 'vdx-range-input', rangeWrap)
  range.type = 'range'
  range.id = `${id}-dsi`
  range.min = '0'
  range.max = '1'
  range.step = '0.01'
  range.value = '0'
  range.setAttribute('aria-describedby', `${id}-dsi-help`)
  const scale = el('div', 'vdx-scale', rangeWrap)
  scale.setAttribute('aria-hidden', 'true')
  for (const t of catalog.tiers) {
    const s = el('span', 'vdx-scale-seg', scale, t.name)
    s.style.flexGrow = String(Math.min(t.upper, 1) - t.lower)
  }
  const ends = el('div', 'vdx-ends', sevPanel)
  el('span', '', ends, '0 · intact')
  el('span', '', ends, '1 · end of service')
  const sevHelp = el('p', 'vdx-help', sevPanel, 'Drag to add damage. Cracks open and widen, the deck sags and the colour moves along the five severity tiers. At the top of the range the bridge breaks, as an illustration only.')
  sevHelp.id = `${id}-dsi-help`

  const scPanel = el('div', 'vdx-panel', host)
  scPanel.hidden = true
  const scLabel = el('label', 'vdx-label', scPanel, 'Z24 damage scenario')
  scLabel.htmlFor = `${id}-sc`
  const picker = el('div', 'vdx-picker', scPanel)
  const prev = el('button', 'vdx-icon-btn', picker, ICON_PREV)
  const select = el('select', 'vdx-select', picker)
  const next = el('button', 'vdx-icon-btn', picker, ICON_NEXT)
  prev.type = 'button'
  next.type = 'button'
  prev.setAttribute('aria-label', 'Previous scenario')
  next.setAttribute('aria-label', 'Next scenario')
  select.id = `${id}-sc`
  select.setAttribute('aria-describedby', `${id}-sc-desc`)
  for (const s of catalog.scenarios) {
    const o = el('option', '', select)
    o.value = String(s.label)
    o.textContent = `${String(s.label).padStart(2, '0')} · ${s.name}`
  }
  const scDesc = el('p', 'vdx-help', scPanel)
  scDesc.id = `${id}-sc-desc`

  el('p', 'vdx-note', host, 'Illustrative, not a physical simulation and not a measured result. Displacements are exaggerated and part positions simplified. The collapse at DSI 1 is a visual flourish: in the method, DSI 1 is the end-of-service threshold, not a predicted collapse.')

  let mode: 'severity' | 'scenario' = 'severity'
  let target: BridgeParams = { ...REST }

  const updateReadout = () => {
    const tier = tierFor(target.dsi, catalog.tiers)
    const i = tier?.index ?? 0
    chip.style.setProperty('--tier', `var(--color-tier-${i})`)
    chipText.textContent = target.collapse > 0.5 ? `DSI ${target.dsi.toFixed(2)} · ${tier?.name ?? ''} · illustrative collapse` : `DSI ${target.dsi.toFixed(2)} · ${tier?.name ?? ''}`
    damages.replaceChildren()
    const labels = mode === 'scenario' ? damageLabels(target, catalog) : []
    if (mode === 'severity') labels.push(target.dsi < 0.15 ? 'No visible damage' : 'Generic cracking and sag')
    if (!labels.length) labels.push('No structural damage')
    for (const l of labels) el('li', 'vdx-damage-item', damages, '').textContent = l
    range.setAttribute('aria-valuetext', `${target.dsi.toFixed(2)}, ${tier?.name ?? ''} tier${target.collapse > 0.5 ? ', illustrative collapse' : ''}`)
  }

  const scenarioState = (s: Scenario): BridgeParams => ({ ...REST, ...damageFor(s, catalog.scenarios), dsi: s.dsi })

  const go = (next: BridgeParams, opts?: { duration?: number }) => {
    const { collapse, ...rest } = next
    target = next
    bridge.set(rest, opts)
    if (collapse > bridge.get().collapse) bridge.onSettle(() => target.collapse > 0.5 && bridge.set({ collapse: 1 }))
    else bridge.set({ collapse })
    updateReadout()
  }

  const setMode = (m: typeof mode, focus = false) => {
    mode = m
    segSev.setAttribute('aria-checked', String(m === 'severity'))
    segSc.setAttribute('aria-checked', String(m === 'scenario'))
    segSev.tabIndex = m === 'severity' ? 0 : -1
    segSc.tabIndex = m === 'scenario' ? 0 : -1
    sevPanel.hidden = m !== 'severity'
    scPanel.hidden = m !== 'scenario'
    if (focus) (m === 'severity' ? segSev : segSc).focus()
    if (m === 'severity') {
      const v = Number(range.value)
      go({ ...REST, ...NO_DAMAGE, dsi: v, collapse: v >= 1 ? 1 : 0 })
    } else showScenario()
  }

  const showScenario = () => {
    const s = catalog.scenarios.find((x) => String(x.label) === select.value) ?? catalog.scenarios[0]
    if (!s) return
    const tier = tierFor(s.dsi, catalog.tiers)
    scDesc.textContent = `${s.group} group · defined DSI ${s.dsi.toFixed(2)} · ${tier?.name ?? s.tier} tier.${isCumulative(s) ? ' In the tests this damage was added on top of earlier damage without repair, so the earlier damage stays visible.' : ''}`
    go(scenarioState(s))
  }

  range.addEventListener('input', () => {
    const v = Number(range.value)
    const next = { ...REST, ...NO_DAMAGE, dsi: v, collapse: v >= 1 ? 1 : 0 }
    target = next
    bridge.set({ ...NO_DAMAGE, dsi: v }, { duration: 160 })
    if (next.collapse > 0.5) bridge.onSettle(() => target.collapse > 0.5 && bridge.set({ collapse: 1 }))
    else bridge.set({ collapse: 0 }, { duration: 600 })
    updateReadout()
  })
  select.addEventListener('change', showScenario)
  const shift = (d: number) => {
    const n = catalog.scenarios.length
    const i = catalog.scenarios.findIndex((x) => String(x.label) === select.value)
    select.value = String(catalog.scenarios[(i + d + n) % n].label)
    showScenario()
  }
  prev.addEventListener('click', () => shift(-1))
  next.addEventListener('click', () => shift(1))
  segSev.addEventListener('click', () => setMode('severity'))
  segSc.addEventListener('click', () => setMode('scenario'))
  seg.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault()
      setMode(mode === 'severity' ? 'scenario' : 'severity', true)
    }
  })
  replayBtn.addEventListener('click', () => {
    const { collapse, ...rest } = target
    bridge.set({ ...REST }, { animate: false })
    requestAnimationFrame(() => {
      bridge.set(rest)
      if (collapse > 0.5) bridge.onSettle(() => target.collapse > 0.5 && bridge.set({ collapse: 1 }))
    })
  })
  resetBtn.addEventListener('click', () => {
    range.value = '0'
    select.value = String(catalog.scenarios[0]?.label ?? 0)
    setMode('severity')
  })

  range.style.setProperty('--track', tierGradient(catalog, host))
  setMode('severity')

  return {
    bridge,
    destroy: () => {
      bridge.destroy()
      host.classList.remove('vdx')
      host.replaceChildren()
    },
  }
}
