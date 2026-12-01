import raw from 'virtual:vd-results'

export type Pair = [number, number]
export type Acc = { test_segment_acc: Pair; test_window_acc: Pair; val_segment_acc: Pair }
export type Table = { title: string; header: string[]; rows: string[][] }
export type TierDef = { name: string; lower: number; upper: number; action: string; urgency: string }

export type Results = {
  sources: string[]
  shortNames: string[]
  classNames: string[]
  dataset: {
    built: number | null
    place: string | null
    lengthM: number | null
    spansM: number[]
    recordings: number | null
    channels: number | null
    samplesPerRecording: number | null
    scenarios: number | null
    setups: number | null
    fs: number | null
    campaignYear: number | null
  }
  prep: {
    bandLow: number | null
    bandHigh: number | null
    order: number | null
    windowSamples: number | null
    windowSeconds: number | null
    strideSamples: number | null
    overlapPct: number | null
    split: { name: string; setups: string; segments: number; windows: number }[]
  }
  splitCounts: Record<'train' | 'val' | 'test', number[]>
  headline: {
    ensemble_test_segment_acc: number
    ensemble_test_window_acc: number
    stage1_test_segment_acc: number
    flat_group_test_segment_acc: number
    adjacent_test_segment_acc: number
    spearman_rho_test: number
    baseline_v1_test_segment_acc: number
  }
  metricsVersion: string
  metricsGenerated: string
  metricsRows: { name: string; kind: string; val_segment_acc: number; test_window_acc: number; test_segment_acc: number; deployed: boolean }[]
  final: { seeds: number[]; models: Record<string, { name: string; parameters: number; inChannels: number; recall: number[]; summary: Acc; review2: Acc }> }
  ensemble: { primary: string; nOof: number; metaC: number; summary: Record<string, Acc>; confusion: number[][] }
  hierarchical: { flatMethod: string; groups: Record<string, number[]>; summary: Record<string, Acc>; stage2: Record<string, { test_segment_acc: Pair }>; comparison: string }
  v2: {
    members: string[]
    screened: Record<string, { name: string; valWindow: number }>
    test: { segment: number; window: number; group: number; adjacent: number; recall: number[]; confusion: number[][] }
    test16: { segment: number; window: number; group: number; adjacent: number }
    hierarchy: { stage1: number; endToEnd: number; stage1_16: number; endToEnd_16: number }
    rul: { spearman_rho: number; kendall_tau: number; dsi_mae: number; tier_accuracy: number; tier_within_one: number }
    fallback: { model: string; segment: number } | null
  }
  baseline: { segment: Pair; window: Pair; group: Pair; adjacent: Pair; recall: number[]; stage1: Pair; endToEnd: Pair }
  rul: {
    note: string
    summary: Record<string, Pair>
    model: { n_samples: number; dsi_noise_sd: number; design_life_mean: number; design_life_sd: number; design_life_min: number; beta_low: number; beta_high: number; interval: number }
    tiers: TierDef[]
    dsi: number[]
    perClass: Record<string, { mean: number; sd: number }>
    byClass: Record<string, { median: number; lower: number; upper: number }>
  }
  experiments: Table[]
  team: { name: string; modules: string[] }[]
}

export const R = raw as Results

export const ARCH = ['wavenet', 'inceptiontime', 'minirocket'] as const
export const METHODS = ['simple_average', 'val_weighted_average', 'stacking'] as const
export const METHOD_NAMES: Record<string, string> = {
  wavenet: 'WaveNet',
  inceptiontime: 'InceptionTime',
  minirocket: 'MiniRocket',
  simple_average: 'Simple average',
  val_weighted_average: 'Validation-weighted average',
  stacking: 'Stacking (logistic regression)',
}
export const HIER_NAMES: Record<string, string> = {
  stage1_dedicated: 'Stage 1, dedicated group classifier',
  stage1_from_flat_ensemble: 'Stage 1, group implied by the flat ensemble',
  end_to_end_hard: 'Hierarchical end to end (hard routing)',
  end_to_end_soft: 'Hierarchical end to end (soft routing)',
  end_to_end_hard_flat_stage1: 'Flat-ensemble Stage 1 + specialists',
  flat_ensemble: 'Flat ensemble, 17 classes',
}

export const N_CLASSES = R.shortNames.length
export const CHANCE = 100 / N_CLASSES
export const GROUP_NAMES = Object.keys(R.hierarchical.groups)
export const GROUP_OF = (() => {
  const m: Record<number, string> = {}
  for (const [g, cs] of Object.entries(R.hierarchical.groups)) for (const c of cs) m[c] = g
  return m
})()

export const shortName = (c: number) => (R.shortNames[c] ?? `Class ${c}`).replace(' m2', ' m²').replace(/(^|\s)-(\d)/, '$1−$2')
export const pct = (x: number, d = 1) => `${x.toFixed(d)}%`
export const pct01 = (x: number, d = 1) => `${(100 * x).toFixed(d)}%`

export const tierIndex = (dsi: number) => {
  const t = R.rul.tiers
  const i = t.findIndex((x, k) => dsi >= x.lower && (dsi < x.upper || k === t.length - 1))
  return i < 0 ? (dsi < t[0].lower ? 0 : t.length - 1) : i
}
