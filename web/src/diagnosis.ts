import { api, ApiError } from './api'
import type { Prediction } from './api'
import { atEndOfService, useStore } from './state/store'
import type { Detail, View } from './state/store'
import { scenarioByLabel, catalog } from './bridge/catalog'
import { damageFor } from './bridge/scenarios'
import { assess, mechanismsOf } from './overlay/mapping'
import { framePose, sceneDef } from './scene/defs'
import { focusKind } from './scene/damage'
import { seqClock, TIMING } from './state/seq'
import type { SeqPlan } from './state/seq'
import { prefersReducedMotion } from './hooks'
import { apiChannel, loadSampleChannels, parseUploadChannels } from './signals'

export type Job = { kind: 'sample'; id: string } | { kind: 'file'; file: File; fs?: number }

const ORDER = ['settlement', 'tilt', 'spalling', 'landslide', 'hinge', 'anchors', 'tendons']

let runToken = 0
let seqToken = 0
let timers: number[] = []
let savedDetail: Detail | null = null
let lastJob: Job | null = null

const st = () => useStore.getState()

function clearTimers() {
  timers.forEach((t) => window.clearTimeout(t))
  timers = []
}

function later(ms: number, fn: () => void) {
  const tok = seqToken
  timers.push(window.setTimeout(() => tok === seqToken && fn(), ms))
}

function setPhase(p: typeof seqClock.phase) {
  seqClock.phase = p
  seqClock.t0 = performance.now()
  st().setSeq(p)
}

export function planFor(p: Prediction): SeqPlan {
  const label = p.prediction.label
  const s = scenarioByLabel.get(label)
  const dsi = s?.dsi ?? p.severity.defined_dsi_of_prediction
  const d = s ? damageFor(s, catalog.scenarios) : null
  const mechanisms = d ? mechanismsOf(d).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)) : []
  const tendons = d?.tendons ?? 0
  const anchors = d?.anchors ?? 0
  const collapse = atEndOfService(dsi)
  const playback = Math.min(collapse ? TIMING.collapsePlayback : TIMING.playbackMax, TIMING.playbackBase + TIMING.perMechanism * mechanisms.length + TIMING.perTendon * Math.max(0, tendons - 2))
  return { label, dsi, collapse, mechanisms, tendons, anchors, playback }
}

function zoomPose(plan: SeqPlan) {
  const def = sceneDef(st().scene)
  if (plan.collapse) return def.wreck
  const p = st().prediction
  const marked = p ? assess(p.prediction.probabilities).filter((r) => r.status !== 'sound').map((r) => r.id as string) : []
  return marked.length ? framePose(def, marked) : def.focus[focusKind(plan.label)]
}

let savedQuality: 'high' | 'medium' | 'low' | null = null

function restoreQuality() {
  if (savedQuality) st().setQuality(savedQuality)
  savedQuality = null
}

function restoreDetail() {
  if (savedDetail) st().setDetail(savedDetail)
  savedDetail = null
  restoreQuality()
}

export function finalize(p: Prediction | null = st().prediction, moveCamera = true) {
  clearTimers()
  seqToken++
  if (!p) {
    seqClock.phase = 'idle'
    seqClock.plan = null
    st().setSeq('idle')
    restoreDetail()
    return
  }
  const plan = planFor(p)
  seqClock.plan = plan
  seqClock.snap++
  st().applyState(plan.label, plan.dsi)
  if (plan.collapse) {
    const s = st()
    if (s.collapsePhase === 'falling') s.settleCollapse()
    else if (s.collapsePhase !== 'settled') {
      seqClock.instantCollapse = true
      s.triggerCollapse()
    }
  }
  if (moveCamera && !st().fallback) st().flyTo(zoomPose(plan), 0.001, 'focus' as View)
  st().patch({ overlay: 'on', ghost: false })
  setPhase('done')
  restoreDetail()
}

export function cancelSequence() {
  const ph = seqClock.phase
  if (ph === 'idle' || ph === 'done') return
  if (ph === 'request') {
    runToken++
    clearTimers()
    seqClock.phase = 'idle'
    st().patch({ seq: 'idle', busy: false })
    restoreDetail()
    return
  }
  finalize(st().prediction, false)
}

export function startSequence(p: Prediction) {
  clearTimers()
  seqToken++
  const s = st()
  const plan = planFor(p)
  seqClock.plan = plan
  seqClock.instantCollapse = false
  const reduced = prefersReducedMotion() || s.fallback
  if (reduced) {
    finalize(p, true)
    return
  }
  if (savedDetail === null) savedDetail = s.detail
  s.patch({ detail: 'clean', overlay: 'off', ghost: false, selectedPart: null, slowmo: false, ready: null })
  s.applyState(plan.label, 0)
  s.flyTo(sceneDef(s.scene).wide, TIMING.pullback, 'aerial')
  setPhase('pullback')
  later(TIMING.pullback * 1000, () => {
    st().applyState(plan.label, plan.dsi)
    setPhase('playback')
    const playMs = (TIMING.lead + plan.playback + (plan.collapse ? 0.25 : TIMING.hold)) * 1000
    later(playMs, () => {
      const zoom = () => {
        st().flyTo(zoomPose(plan), TIMING.zoom, 'focus' as View)
        setPhase('zoomin')
        later(TIMING.zoom * 1000, () => {
          st().setOverlay('sweep')
          setPhase('overlay')
          later(TIMING.sweep * 1000 + 150, () => {
            st().setOverlay('on')
            setPhase('done')
            restoreDetail()
          })
        })
      }
      if (!plan.collapse) return zoom()
      setPhase('collapse')
      st().triggerCollapse()
      const t0 = performance.now()
      const poll = () => {
        const el = (performance.now() - t0) / 1000
        if ((el >= TIMING.collapseMin && st().collapsePhase === 'settled') || el >= TIMING.collapseMax) zoom()
        else later(120, poll)
      }
      later(TIMING.collapseMin * 1000, poll)
    })
  })
}

export function replaySequence() {
  const p = st().prediction
  if (!p) return
  const s = st()
  if (s.collapsePhase !== 'idle') s.patch({ collapsePhase: 'idle' })
  s.applyState(s.scenario, 0)
  window.requestAnimationFrame(() => startSequence(p))
}

export function skipSequence() {
  if (seqClock.phase === 'idle' || seqClock.phase === 'done' || seqClock.phase === 'request') return
  finalize(st().prediction, true)
}

export function resetAll() {
  clearTimers()
  seqToken++
  seqClock.phase = 'idle'
  seqClock.plan = null
  restoreDetail()
  st().resetScene()
}

export async function run(job: Job) {
  cancelSequence()
  const my = ++runToken
  lastJob = job
  const s = st()
  if (s.quality === 'high') {
    savedQuality = 'high'
    s.setQuality('medium')
  }
  s.patch({ busy: true, error: null, ready: null, overlay: 'off' })
  seqClock.phase = 'request'
  seqClock.t0 = performance.now()
  s.setSeq('request')
  window.dispatchEvent(new Event('vd:prewarm'))
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  try {
    const p = job.kind === 'sample' ? await api.predictSample(job.id) : await api.predictFile(job.file, job.fs)
    if (my !== runToken) return
    st().setApi('online')
    st().setPrediction(p, job.kind === 'sample' ? job.id : null)
    st().patch({ channels: apiChannel(p.signal), busy: false, ready: p.prediction.scenario })
    startSequence(p)
    const richer = job.kind === 'sample' ? await loadSampleChannels(job.id) : await parseUploadChannels(job.file, job.fs)
    if (richer && lastJob === job && my === runToken) st().patch({ channels: richer })
  } catch (e) {
    if (my !== runToken) return
    seqClock.phase = 'idle'
    st().patch({ error: e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Something went wrong.', seq: 'idle', busy: false })
    restoreQuality()
  }
}

export function loadSamples() {
  if (st().samples) return
  api.samples().then(
    (s) => st().patch({ samples: s }),
    (e: ApiError) => st().patch({ samplesError: e.message }),
  )
}
