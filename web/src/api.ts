export const API_URL = ((import.meta.env.VITE_API_BASE as string | undefined) ?? '').replace(/\/$/, '')
export const REPO_URL = 'https://github.com/tanaysinghh/z24-bridge'
export const MAX_BODY_BYTES = 4.5 * 1024 * 1024

export type Health = { status: string; models_loaded: number; ensemble: string; artifact_version: string; uptime_s: number }

export type ClassProb = { label: number; name: string; group: string; probability: number }

export type ModelVote = {
  key: string
  name: string
  label: number
  scenario: string
  group: string
  probability: number
  probability_of_ensemble_class: number
  agrees: boolean
  agrees_group: boolean
  probabilities: number[]
}

export type Tier = { index: number; name: string; lower: number; upper: number; action: string; urgency: string }

export type Hierarchy = {
  group: { name: string; probability: number; description: string; probabilities: Record<string, number> }
  scenario: { label: number; name: string; probability_within_group: number; within_group: { label: number; name: string; probability: number }[] }
}

export type Prediction = {
  mode: 'multi' | 'single'
  input: {
    source: string | null
    n_channels: number
    channels: number[]
    fs_input: number
    fs_model: number
    duration_s: number
    n_windows: number
    warnings: string[]
  }
  prediction: { label: number; scenario: string; group: string; probability: number; method: string; probabilities: ClassProb[] }
  agreement: { models_agreeing: number; models_total: number; hierarchy_agrees: boolean | null; hierarchy_group_agrees: boolean | null; models: ModelVote[] }
  hierarchy: Hierarchy | null
  severity: {
    dsi: { expected: number; mean: number; median: number; lower: number; upper: number }
    defined_dsi_of_prediction: number
    tier: Tier
    tier_probabilities: Record<string, number>
  }
  rul: {
    mean: number
    median: number
    lower: number
    upper: number
    interval: number
    histogram: { edges: number[]; counts: number[] }
    params: Record<string, number>
    disclaimer: string
  }
  windows: { start_s: number; label: number; scenario: string; probability: number }[]
  signal: { t: number[]; y: number[]; fs: number }
  spectrum: { f: number[]; db: number[]; first_mode_hz: number | null }
  truth?: { label: number; scenario: string; group: string; setup: number; defined_dsi: number }
  elapsed_ms: number
}

export type Sample = {
  id: string
  row: number
  label: number
  scenario: string
  group: string
  setup: number
  segment_id: number
  duration_s: number
  expected: { label: number; scenario: string; probability: number }
}

export type SampleIndex = { channels: number[]; note: string; samples: Sample[] }

export type MetricRow = { name: string; kind: string; val_segment_acc: number; test_window_acc: number; test_segment_acc: number; deployed: boolean }

export type Metrics = {
  version: string
  generated: string
  source: string
  headline: {
    ensemble_test_segment_acc: number
    ensemble_test_window_acc: number
    stage1_test_segment_acc: number
    flat_group_test_segment_acc: number
    adjacent_test_segment_acc: number
    spearman_rho_test: number
    baseline_v1_test_segment_acc: number
  }
  rows: MetricRow[]
}

export class ApiError extends Error {
  code: string
  constructor(message: string, code = 'error') {
    super(message)
    this.code = code
  }
}

async function handle<T>(res: Response): Promise<T> {
  if (res.ok) return (await res.json()) as T
  let message = `Request failed with status ${res.status}.`
  let code = 'http_error'
  try {
    const body = await res.json()
    if (typeof body.detail === 'string') message = body.detail
    if (typeof body.code === 'string') code = body.code
  } catch {
    code = 'http_error'
  }
  throw new ApiError(message, code)
}

const WAKE_STATUSES = new Set([502, 503, 504])
const WAKE_ATTEMPTS = 8
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const idempotent = !init?.method || init.method === 'GET'
  const attempts = idempotent ? WAKE_ATTEMPTS : 1
  for (let attempt = 1; ; attempt++) {
    let res: Response | null = null
    try {
      res = await fetch(`${API_URL}${path}`, init)
    } catch {
      res = null
    }
    const retry = (res === null || WAKE_STATUSES.has(res.status)) && attempt < attempts
    if (retry) {
      await wait(Math.min(2000 * attempt, 10000))
      continue
    }
    if (res === null) throw new ApiError('Could not reach the VibraDiagnose API. Check your connection and try again.', 'network')
    return handle<T>(res)
  }
}

export const api = {
  health: () => request<Health>('/health'),
  samples: () => request<SampleIndex>('/api/samples'),
  metrics: () => request<Metrics>('/api/metrics'),
  predictSample: (id: string) => request<Prediction>(`/api/samples/${encodeURIComponent(id)}/prediction`),
  predictFile: (file: File, fs?: number) => {
    const form = new FormData()
    form.append('file', file)
    if (fs !== undefined && Number.isFinite(fs)) form.append('fs', String(fs))
    return request<Prediction>('/api/predict', { method: 'POST', body: form })
  },
}

export const pct = (x: number, digits = 1) => `${(100 * x).toFixed(digits)}%`
