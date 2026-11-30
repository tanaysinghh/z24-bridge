import { useMemo } from 'react'
import { AlertCircle, Download, FileWarning, RotateCcw, Upload, WifiOff } from 'lucide-react'
import { useElapsed } from '../hooks'
import { BridgeView } from './BridgeView'

const WAKE_TYPICAL_S = 35

function wavePath(width: number, height: number, cycles: number) {
  const pts: string[] = []
  const n = 600
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * width
    const u = (i / n) * cycles * Math.PI * 2
    const env = 0.55 + 0.45 * Math.sin(u / 9) * Math.sin(u / 23 + 1)
    const y = height / 2 + (height / 2 - 2) * env * (0.62 * Math.sin(u) + 0.26 * Math.sin(2.61 * u + 0.4) + 0.12 * Math.sin(6.3 * u + 1.1))
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
  }
  return `M${pts.join('L')}`
}

export function Waveform({ className = '', height = 40 }: { className?: string; height?: number }) {
  const d = useMemo(() => wavePath(1200, height, 46), [height])
  return (
    <div className={`overflow-hidden ${className}`} aria-hidden="true">
      <svg viewBox={`0 0 2400 ${height}`} preserveAspectRatio="none" className="wave-track block h-full w-[200%]">
        <path d={d} fill="none" className="stroke-accent" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
        <path d={d} transform="translate(1200 0)" fill="none" className="stroke-accent" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

export function WakeScreen() {
  const s = useElapsed()
  const slow = s > WAKE_TYPICAL_S * 1.8
  return (
    <div className="fade-swap" role="status" aria-live="polite">
      <div className="mx-auto max-w-2xl">
        <BridgeView target={{}} assemble interactive={false} showSpans={false} badge="Illustrative" label="Bridge being assembled while the server starts" />
      </div>
      <Waveform className="mx-auto mt-2 h-8 max-w-2xl opacity-60" height={32} />
      <div className="mx-auto mt-5 flex max-w-2xl flex-col items-center gap-2 text-center">
        <div className="inline-flex items-center gap-2 text-lg font-semibold text-ink">
          <span className="pulse-dot inline-block h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
          Waking the server
          <span className="figure ml-1 text-base font-medium text-muted" aria-label={`${s} seconds elapsed`}>
            {mmss(s)}
          </span>
        </div>
        <p className="max-w-xl text-[0.98rem] text-muted">
          {slow
            ? 'This is taking longer than usual. The server may still be starting; you can keep waiting or reload the page.'
            : `The API runs on a free server that sleeps when idle. Waking it usually takes about ${WAKE_TYPICAL_S} seconds, then every diagnosis is quick.`}
        </p>
      </div>
    </div>
  )
}

export function BusyPanel({ label }: { label: string }) {
  const s = useElapsed()
  return (
    <div className="card fade-swap mt-6 overflow-hidden p-6 sm:p-8" role="status" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex items-center gap-2 text-lg font-semibold text-ink">
          <span className="pulse-dot inline-block h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
          {label}
        </div>
        <span className="figure text-base text-muted">{mmss(s)}</span>
      </div>
      <Waveform className="mt-5 h-14" height={56} />
      <p className="mt-4 text-[0.95rem] text-muted">
        {s < 6
          ? 'Filtering the signal, cutting it into 20 s windows and running WaveNet, InceptionTime and MiniRocket.'
          : `Still working. If the server was asleep it needs about ${WAKE_TYPICAL_S} seconds to wake before it can answer.`}
      </p>
    </div>
  )
}

const TITLES: Record<string, string> = {
  unsupported_type: 'That file type is not supported',
  unreadable: 'The file could not be read',
  empty: 'The file is empty',
  non_numeric: 'The file contains non-numeric values',
  ragged: 'Rows have different lengths',
  bad_shape: 'The data has an unexpected shape',
  non_finite: 'The signal has missing values',
  too_large: 'The file is too large',
  too_short: 'The recording is too short',
  too_long: 'The recording is too long',
  bad_fs: 'The sampling rate is out of range',
  bad_channels: 'The channels do not match',
  flat_signal: 'A channel is constant',
  not_chosen: 'No file chosen',
  network: 'The server could not be reached',
  http_error: 'The server returned an error',
}

export function ErrorCard({ message, code, onRetry, onPickAnother }: { message: string; code: string; onRetry?: () => void; onPickAnother?: () => void }) {
  const Icon = code === 'network' ? WifiOff : code === 'http_error' ? AlertCircle : FileWarning
  const fileProblem = code !== 'network' && code !== 'http_error'
  return (
    <div role="alert" className="fade-swap mt-5 rounded-[var(--radius-lg)] border border-warn-line bg-warn-soft p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface text-warn shadow-[var(--shadow-card)]">
          <Icon size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-lg font-semibold text-ink">{TITLES[code] ?? 'Something went wrong'}</div>
          <p className="mt-1 text-ink-2">{message}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {onRetry && !fileProblem && (
              <button type="button" onClick={onRetry} className="btn btn-ghost min-h-11 px-4 text-[0.95rem]">
                <RotateCcw size={16} aria-hidden="true" /> Try again
              </button>
            )}
            {fileProblem && onPickAnother && (
              <button type="button" onClick={onPickAnother} className="btn btn-ghost min-h-11 px-4 text-[0.95rem]">
                <Upload size={16} aria-hidden="true" /> Choose another file
              </button>
            )}
            {fileProblem && (
              <a className="btn btn-ghost min-h-11 px-4 text-[0.95rem]" href="/samples/z24_test_setup8_scenario00_ch22-26.csv" download>
                <Download size={16} aria-hidden="true" /> Example CSV
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
