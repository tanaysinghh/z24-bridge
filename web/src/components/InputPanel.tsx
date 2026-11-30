import { useRef, useState } from 'react'
import type { DragEvent, FormEvent, KeyboardEvent } from 'react'
import { Database, FileUp, Loader2, Play, Upload } from 'lucide-react'
import type { SampleIndex } from '../api'
import { ErrorCard, WakeScreen } from './Status'

const MAX_BYTES = 10 * 1024 * 1024
const ACCEPT = ['.npy', '.csv', '.txt', '.mat']
const GROUPS = ['Healthy', 'Settlement', 'Foundation', 'Hinge', 'Tendon']

export type InputError = { message: string; code: string }

type Props = {
  samples: SampleIndex | null
  samplesError: string | null
  waking: boolean
  busy: boolean
  error: InputError | null
  onRetry: (() => void) | null
  onSample: (id: string) => void
  onFile: (file: File, fs?: number) => void
}

export function InputPanel({ samples, samplesError, waking, busy, error, onRetry, onSample, onFile }: Props) {
  const [mode, setMode] = useState<'sample' | 'upload'>('sample')
  const [sampleId, setSampleId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [fs, setFs] = useState('100')
  const [localError, setLocalError] = useState<InputError | null>(null)
  const [drag, setDrag] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const selected = sampleId || samples?.samples[0]?.id || ''

  const pick = (f: File | null) => {
    setLocalError(null)
    if (!f) return setFile(null)
    const name = f.name.toLowerCase()
    if (!ACCEPT.some((ext) => name.endsWith(ext))) {
      setFile(null)
      return setLocalError({ code: 'unsupported_type', message: `"${f.name}" is not a supported file. Use .npy, .csv or .mat.` })
    }
    if (f.size > MAX_BYTES) {
      setFile(null)
      return setLocalError({ code: 'too_large', message: `"${f.name}" is ${(f.size / 1e6).toFixed(1)} MB. The limit is ${MAX_BYTES / 1024 / 1024} MB.` })
    }
    setFile(f)
  }

  const submitUpload = (e: FormEvent) => {
    e.preventDefault()
    if (!file) return setLocalError({ code: 'not_chosen', message: 'Choose or drop a sensor file first.' })
    const rate = fs.trim() === '' ? undefined : Number(fs)
    if (rate !== undefined && (!Number.isFinite(rate) || rate < 50 || rate > 2000)) return setLocalError({ code: 'bad_fs', message: 'Sampling rate must be a number between 50 and 2000 Hz.' })
    setLocalError(null)
    onFile(file, rate)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrag(false)
    pick(e.dataTransfer.files?.[0] ?? null)
  }

  const keys = ['sample', 'upload'] as const
  const onTabKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next = mode === 'sample' ? 'upload' : 'sample'
    setMode(next)
    tabs.current[keys.indexOf(next)]?.focus()
  }

  const tab = (key: 'sample' | 'upload', label: string, Icon: typeof Database, i: number) => (
    <button
      ref={(n) => {
        tabs.current[i] = n
      }}
      type="button"
      role="tab"
      id={`tab-${key}`}
      aria-controls={`panel-${key}`}
      aria-selected={mode === key}
      tabIndex={mode === key ? 0 : -1}
      onClick={() => setMode(key)}
      onKeyDown={onTabKey}
      className={`relative inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] px-3 text-[0.98rem] font-semibold transition-colors duration-200 sm:px-4 ${mode === key ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(15_23_42/0.1),0_0_0_1px_rgb(15_23_42/0.04)]' : 'text-muted hover:text-ink'}`}
    >
      <Icon size={17} aria-hidden="true" />
      {label}
    </button>
  )

  const shownError = localError ?? error
  const grouped = GROUPS.map((g) => [g, samples?.samples.filter((s) => s.group === g) ?? []] as const).filter(([, xs]) => xs.length)

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-line bg-surface-2 p-2 sm:p-3">
        <div role="tablist" aria-label="Input source" className="inline-flex gap-1 rounded-xl bg-surface-3 p-1">
          {tab('sample', 'Test recording', Database, 0)}
          {tab('upload', 'Upload a file', Upload, 1)}
        </div>
      </div>
      <div className="p-5 sm:p-8">
        {mode === 'sample' ? (
          <div key="sample" id="panel-sample" role="tabpanel" aria-labelledby="tab-sample" className="fade-swap">
            {waking && !samples && !samplesError ? (
              <WakeScreen />
            ) : (
              <form
                className="flex flex-col gap-4 sm:flex-row sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (selected) onSample(selected)
                }}
              >
                <div className="min-w-0 flex-1">
                  <label htmlFor="sample" className="text-[0.95rem] font-semibold text-ink">
                    Recording from the held-out test setups (8 and 9)
                  </label>
                  <select
                    id="sample"
                    value={selected}
                    onChange={(e) => setSampleId(e.target.value)}
                    disabled={!samples}
                    aria-describedby="sample-help"
                    className="mt-2 block min-h-12 w-full cursor-pointer rounded-[var(--radius-sm)] border border-line-2 bg-surface px-3 text-base text-ink transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {grouped.map(([g, xs]) => (
                      <optgroup key={g} label={g}>
                        {xs.map((s) => (
                          <option key={s.id} value={s.id}>
                            {String(s.label).padStart(2, '0')} · {s.scenario} · setup {s.setup}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <p id="sample-help" className="mt-2 text-[0.94rem] text-muted">
                    {samplesError ? <span className="font-semibold text-warn">{samplesError}</span> : samples ? 'One 60 s recording from the five reference sensors, never used for training or tuning.' : 'Connecting to the API.'}
                  </p>
                </div>
                <button type="submit" disabled={busy || !selected} className="btn btn-primary sm:mb-[1.95rem]">
                  {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
                  {busy ? 'Running models' : 'Diagnose'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <form key="upload" id="panel-upload" role="tabpanel" aria-labelledby="tab-upload" onSubmit={submitUpload} className="fade-swap flex flex-col gap-5">
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDrag(true)
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={onDrop}
              className={`flex flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] border-2 border-dashed px-4 py-10 text-center transition-[background-color,border-color] duration-200 ${drag ? 'border-accent bg-accent-soft' : file ? 'border-accent-line bg-accent-soft/40' : 'border-line-2 bg-surface-2'}`}
            >
              <span className={`grid h-12 w-12 place-items-center rounded-full bg-surface text-accent shadow-[var(--shadow-card)] transition-transform duration-300 ${drag ? 'scale-110' : ''}`}>
                <FileUp size={22} aria-hidden="true" />
              </span>
              <div className="mt-1 max-w-full truncate text-lg font-semibold text-ink">{file ? file.name : 'Drop a sensor file here'}</div>
              <div className="text-[0.94rem] text-muted">{file ? `${file.size < 10240 ? (file.size / 1024).toFixed(1) : (file.size / 1024).toFixed(0)} KB · ready` : '.npy, .csv or .mat · up to 10 MB · at least 20 s of signal'}</div>
              <button type="button" onClick={() => inputRef.current?.click()} className="btn btn-ghost mt-2 min-h-11 px-4 text-[0.95rem]">
                {file ? 'Choose a different file' : 'Browse files'}
              </button>
              <input ref={inputRef} id="file" type="file" accept={ACCEPT.join(',')} className="sr-only" aria-label="Sensor file" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            </div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="sm:w-56">
                <label htmlFor="fs" className="text-[0.95rem] font-semibold text-ink">
                  Sampling rate (Hz)
                </label>
                <input id="fs" inputMode="decimal" value={fs} onChange={(e) => setFs(e.target.value)} className="tnum mt-2 block min-h-12 w-full rounded-[var(--radius-sm)] border border-line-2 px-3 text-base transition-colors hover:border-accent" aria-describedby="fs-help" />
                <p id="fs-help" className="mt-2 text-[0.9rem] text-muted">
                  Leave empty to use a CSV time column, else 100 Hz.
                </p>
              </div>
              <div className="flex-1 text-[0.94rem] text-muted sm:pt-8">Accepted layouts: the 5 Z24 reference sensors (channels 22 to 26, in order) or all 27 channels, as rows or columns. A single channel 22 runs the reduced single-sensor mode. A CSV may start with a time column.</div>
              <button type="submit" disabled={busy || !file} className="btn btn-primary self-start sm:mt-[1.85rem]">
                {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
                {busy ? 'Running models' : 'Diagnose file'}
              </button>
            </div>
            <p className="text-[0.94rem] text-muted">
              Example raw files from the test set:{' '}
              <a className="link" href="/samples/z24_test_setup8_scenario00_ch22-26.csv" download>
                reference (CSV)
              </a>
              ,{' '}
              <a className="link" href="/samples/z24_test_setup8_scenario04_ch22-26.csv" download>
                pier −80 mm (CSV)
              </a>
              ,{' '}
              <a className="link" href="/samples/z24_test_setup8_scenario16_ch22-26.npy" download>
                6 tendons ruptured (NPY)
              </a>
              .
            </p>
          </form>
        )}
        {shownError && !busy && (
          <ErrorCard
            message={shownError.message}
            code={shownError.code}
            onRetry={localError ? undefined : (onRetry ?? undefined)}
            onPickAnother={
              mode === 'upload'
                ? () => {
                    setLocalError(null)
                    inputRef.current?.click()
                  }
                : undefined
            }
          />
        )}
      </div>
    </div>
  )
}
