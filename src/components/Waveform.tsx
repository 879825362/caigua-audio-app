import { useMemo, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { formatClock } from '../utils/time'

interface WaveformProps {
  seed: string
  progress: number
  duration: number
  onSeek?: (position: number) => void
  playing?: boolean
  compact?: boolean
  readOnly?: boolean
  label: string
}

function hashSeed(seed: string) {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
  }
  return hash || 1
}

export function Waveform({
  seed,
  progress,
  duration,
  onSeek,
  playing = false,
  compact = false,
  readOnly = false,
  label,
}: WaveformProps) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)
  const safeDuration = Math.max(1, duration)
  const ratio = Math.max(0, Math.min(1, progress / safeDuration))

  const bars = useMemo(() => {
    const hash = hashSeed(seed)
    return Array.from({ length: compact ? 58 : 78 }, (_, index) => {
      const wave =
        Math.abs(Math.sin(index * 0.53 + (hash % 21) * 0.1) * 0.43) +
        Math.abs(Math.sin(index * 1.37 + (hash % 13)) * 0.24) +
        Math.abs(Math.cos(index * 0.19 + (hash % 7)) * 0.18)
      return Math.round(6 + Math.min(1, wave) * (compact ? 35 : 42))
    })
  }, [compact, seed])

  const seekFromPointer = (clientX: number) => {
    const track = trackRef.current
    if (!track) return
    const bounds = track.getBoundingClientRect()
    const nextRatio = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width))
    onSeek?.(nextRatio * duration)
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation()
    if (readOnly) return
    draggingRef.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
    seekFromPointer(event.clientX)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (readOnly) return
    if (draggingRef.current) seekFromPointer(event.clientX)
  }

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (readOnly) return
    draggingRef.current = false
    event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (readOnly) return
    const step = event.shiftKey ? 30 : 5
    if (event.key === 'ArrowLeft') onSeek(Math.max(0, progress - step))
    else if (event.key === 'ArrowRight') onSeek(Math.min(duration, progress + step))
    else if (event.key === 'Home') onSeek(0)
    else if (event.key === 'End') onSeek(duration)
    else return
    event.preventDefault()
  }

  return (
    <div
      className={`waveform ${compact ? 'waveform--compact' : ''} ${readOnly ? 'waveform--readonly' : ''}`}
      data-no-open
      onClick={(event) => event.stopPropagation()}
    >
      <span
        className="waveform-bubble"
        style={{ left: `${Math.min(86, Math.max(14, ratio * 100))}%` }}
      >
        {formatClock(progress)}
      </span>
      <div
        ref={trackRef}
        className={`waveform-track ${playing ? 'is-playing' : ''}`}
        role={readOnly ? 'img' : 'slider'}
        tabIndex={readOnly ? undefined : 0}
        aria-label={label}
        aria-valuemin={readOnly ? undefined : 0}
        aria-valuemax={readOnly ? undefined : Math.round(duration)}
        aria-valuenow={readOnly ? undefined : Math.round(progress)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          draggingRef.current = false
        }}
        onKeyDown={handleKeyDown}
      >
        <span className="waveform-bars">
          {bars.map((height, index) => (
            <i
              key={index}
              className={index < Math.round(ratio * bars.length) ? 'is-played' : ''}
              style={
                {
                  '--bar-height': `${height}px`,
                } as CSSProperties
              }
            />
          ))}
        </span>
      </div>
      <span className="waveform-times">
        <span>{formatClock(progress)}</span>
        <span>{formatClock(duration)}</span>
      </span>
    </div>
  )
}
