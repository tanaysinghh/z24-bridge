export type SeqPlan = {
  label: number
  dsi: number
  collapse: boolean
  mechanisms: string[]
  tendons: number
  anchors: number
  playback: number
}

export const seqClock = {
  phase: 'idle' as 'idle' | 'request' | 'pullback' | 'playback' | 'collapse' | 'zoomin' | 'overlay' | 'done',
  t0: 0,
  plan: null as SeqPlan | null,
  snap: 0,
  instantCollapse: false,
}

export const seqElapsed = () => (performance.now() - seqClock.t0) / 1000

export const TIMING = {
  pullback: 1.4,
  lead: 0.8,
  playbackBase: 2.4,
  perMechanism: 0.5,
  perTendon: 0.35,
  playbackMax: 4.6,
  hold: 0.5,
  collapseMin: 4.2,
  collapseMax: 5.0,
  collapsePlayback: 3.6,
  zoom: 1.6,
  sweep: 1.5,
}

export function collapseTimeScale() {
  if (seqClock.phase !== 'collapse') return 1
  const t = seqElapsed()
  if (t < 1.5) return 0.35
  if (t > 2.3) return 1
  return 0.35 + ((t - 1.5) / 0.8) * 0.65
}
