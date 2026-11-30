import { useEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { KeyboardEvent } from 'react'
import { Pause, Play } from 'lucide-react'
import { useReducedMotion, useSeenOnce } from '../hooks'
import type { ChannelSet } from '../signals'
import { fmtTick, niceTicks, PAD, useWidth } from './chartUtils'

const ALL = [22, 23, 24, 25, 26]
const HEIGHT = 240
const DRAW_MS = 2600

function playback(raf: RefObject<number>, from: number, ms: number, duration: number, reduced: boolean, setPos: (v: number) => void, setPlaying: (v: boolean) => void) {
  cancelAnimationFrame(raf.current)
  let start = -1
  const tick = (now: number) => {
    if (reduced || !duration) {
      setPos(duration)
      setPlaying(false)
      return
    }
    if (start < 0) {
      start = now
      setPlaying(true)
    }
    const u = Math.min(1, (now - start) / ms)
    setPos(from + (duration - from) * u)
    if (u < 1) raf.current = requestAnimationFrame(tick)
    else setPlaying(false)
  }
  raf.current = requestAnimationFrame(tick)
}

export function SignalViewer({ set, loading }: { set: ChannelSet; loading: boolean }) {
  const available = set.channels.map((c) => c.id)
  const [chosen, setChosen] = useState(22)
  const channel = set.channels.find((c) => c.id === chosen) ?? set.channels[0]
  const [ref, W] = useWidth(320)
  const box = useRef<HTMLDivElement>(null)
  const seen = useSeenOnce(box, 0.35)
  const reduced = useReducedMotion()
  const duration = channel ? channel.t[channel.t.length - 1] : 0
  const [pos, setPos] = useState(0)
  const [playing, setPlaying] = useState(false)
  const raf = useRef(0)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  const geo = useMemo(() => {
    if (!channel) return null
    const t = channel.t
    const y = channel.y
    let ymin = Infinity
    let ymax = -Infinity
    for (const v of y) {
      if (v < ymin) ymin = v
      if (v > ymax) ymax = v
    }
    const lim = Math.max(Math.abs(ymin), Math.abs(ymax)) || 1
    const ih = HEIGHT - PAD.t - PAD.b
    const iw = W - PAD.l - PAD.r
    const tmax = t[t.length - 1] || 1
    const sx = (v: number) => PAD.l + (v / tmax) * iw
    const sy = (v: number) => PAD.t + (1 - (v + lim) / (2 * lim)) * ih
    let d = ''
    for (let i = 0; i < t.length; i++) d += `${i ? 'L' : 'M'}${sx(t[i]).toFixed(1)},${sy(y[i]).toFixed(1)}`
    return { sx, sy, d, ih, iw, xt: niceTicks(0, tmax, W < 420 ? 4 : 7), yt: niceTicks(-lim, lim, 4) }
  }, [channel, W])

  const animate = (from: number, ms: number) => playback(raf, from, ms, duration, reduced, setPos, setPlaying)

  useEffect(() => {
    if (!seen) return
    playback(raf, 0, DRAW_MS, duration, reduced, setPos, setPlaying)
    const r = raf
    return () => cancelAnimationFrame(r.current)
  }, [seen, chosen, set, reduced, duration])

  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  if (!channel || !geo) return null
  const i = Math.min(channel.t.length - 1, Math.max(0, Math.round((pos / (duration || 1)) * (channel.t.length - 1))))
  const headX = geo.sx(pos)
  const headY = geo.sy(channel.y[i])

  const onTabKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const k = available.indexOf(chosen)
    const n = available[(k + (e.key === 'ArrowRight' ? 1 : -1) + available.length) % available.length]
    setChosen(n)
    tabs.current[ALL.indexOf(n)]?.focus()
  }

  const toggle = () => {
    if (playing) {
      cancelAnimationFrame(raf.current)
      setPlaying(false)
      return
    }
    const from = pos >= duration - 0.01 ? 0 : pos
    animate(from, Math.max(400, ((duration - from) / (duration || 1)) * DRAW_MS * 1.6))
  }

  return (
    <div ref={box}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Sensor channel" className="inline-flex flex-wrap gap-1 rounded-xl bg-surface-3 p-1">
          {ALL.map((ch, k) => {
            const ok = available.includes(ch)
            return (
              <button
                key={ch}
                ref={(n) => {
                  tabs.current[k] = n
                }}
                type="button"
                role="tab"
                aria-selected={chosen === ch}
                aria-controls="signal-plot"
                disabled={!ok}
                tabIndex={chosen === ch ? 0 : -1}
                onClick={() => setChosen(ch)}
                onKeyDown={onTabKey}
                title={ok ? `Channel ${ch}` : 'Not available for this input'}
                className={`figure min-h-10 min-w-12 cursor-pointer rounded-[9px] px-3 text-[0.95rem] transition-[background-color,color,box-shadow] duration-200 disabled:cursor-not-allowed disabled:opacity-40 ${chosen === ch ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(15_23_42/0.1),0_0_0_1px_rgb(15_23_42/0.04)]' : 'text-muted hover:text-ink'}`}
              >
                {ch}
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={toggle} className="btn btn-ghost min-h-11 min-w-11 px-3" aria-label={playing ? 'Pause playback' : 'Play the signal from the scrubber position'}>
            {playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
          </button>
          <span className="figure min-w-[7.5rem] text-right text-[0.95rem] text-ink-2" aria-live="off">
            {pos.toFixed(1)} / {duration.toFixed(0)} s
          </span>
        </div>
      </div>
      <div ref={ref} id="signal-plot" role="tabpanel" className={`mt-4 w-full min-w-0 overflow-hidden transition-opacity duration-300 ${loading ? 'opacity-50' : ''}`}>
        <svg key={`${chosen}-${set.source}`} width={W} height={HEIGHT} viewBox={`0 0 ${W} ${HEIGHT}`} className="fade-swap block" role="img" aria-label={`Band-passed acceleration of sensor ${chosen} over ${duration.toFixed(0)} seconds`}>
          <defs>
            <clipPath id="signal-clip">
              <rect x={0} y={0} width={Math.max(0, headX)} height={HEIGHT} />
            </clipPath>
          </defs>
          {geo.yt.map((v) => (
            <g key={`y${v}`}>
              <line x1={PAD.l} x2={W - PAD.r} y1={geo.sy(v)} y2={geo.sy(v)} className="stroke-line" />
              <text x={PAD.l - 6} y={geo.sy(v) + 4} textAnchor="end" fontSize="11.5" className="fill-muted font-mono">
                {fmtTick(v)}
              </text>
            </g>
          ))}
          {geo.xt.map((v) => (
            <text key={`x${v}`} x={geo.sx(v)} y={HEIGHT - PAD.b + 17} textAnchor="middle" fontSize="11.5" className="fill-muted font-mono">
              {v}
            </text>
          ))}
          <path d={geo.d} fill="none" className="stroke-line-2" strokeWidth="1" opacity={seen ? 0.6 : 0} />
          <path d={geo.d} fill="none" className="stroke-accent" strokeWidth="1.3" strokeLinejoin="round" clipPath="url(#signal-clip)" />
          {pos > 0 && pos < duration - 0.01 && (
            <g>
              <line x1={headX} x2={headX} y1={PAD.t} y2={PAD.t + geo.ih} className="stroke-ink" strokeWidth="1" opacity="0.35" />
              <circle cx={headX} cy={headY} r="4" className="fill-surface stroke-accent" strokeWidth="2" />
            </g>
          )}
          <text x={(PAD.l + W - PAD.r) / 2} y={HEIGHT - 3} textAnchor="middle" fontSize="11.5" className="fill-muted">
            Time (s)
          </text>
          <text x={12} y={PAD.t + geo.ih / 2} textAnchor="middle" fontSize="11.5" className="fill-muted" transform={`rotate(-90 12 ${PAD.t + geo.ih / 2})`}>
            Acceleration (raw units)
          </text>
        </svg>
      </div>
      <label htmlFor="scrubber" className="sr-only">
        Playback position in seconds
      </label>
      <input
        id="scrubber"
        type="range"
        min={0}
        max={duration}
        step={0.1}
        value={pos}
        onChange={(e) => {
          cancelAnimationFrame(raf.current)
          setPlaying(false)
          setPos(Number(e.target.value))
        }}
        aria-valuetext={`${pos.toFixed(1)} of ${duration.toFixed(0)} seconds`}
        className="scrubber mt-1 block"
        style={{ marginLeft: PAD.l, width: `calc(100% - ${PAD.l + PAD.r}px)` }}
      />
      <p className="mt-2 text-[0.92rem] text-muted">{set.note}</p>
    </div>
  )
}
