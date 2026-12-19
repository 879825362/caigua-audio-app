import { useEffect, useMemo, useRef, useState } from 'react'
import type { SubtitleStatus } from '../hooks/useEpisodeSubtitles'
import {
  findActiveCueIndex,
  type SubtitleCue,
} from '../services/subtitles'
import { formatClock } from '../utils/time'

interface SubtitleCardProps {
  cues: SubtitleCue[]
  status: SubtitleStatus
  position: number
  onSeek: (position: number) => void
}

const SUBTITLE_ENABLED_KEY = 'caigua.subtitles.enabled.v1'

function readSubtitleEnabled() {
  return localStorage.getItem(SUBTITLE_ENABLED_KEY) !== 'false'
}

export function SubtitleCard({
  cues,
  status,
  position,
  onSeek,
}: SubtitleCardProps) {
  const [enabled, setEnabled] = useState(readSubtitleEnabled)
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const lastActiveIndexRef = useRef(-1)
  const activeIndex = useMemo(
    () => findActiveCueIndex(cues, position),
    [cues, position],
  )
  const displayIndex = Math.min(
    cues.length - 1,
    activeIndex >= 0 ? activeIndex : lastActiveIndexRef.current,
  )
  const activeCue = displayIndex >= 0 ? cues[displayIndex] : null

  useEffect(() => {
    lastActiveIndexRef.current = -1
  }, [cues])

  useEffect(() => {
    if (activeIndex >= 0) lastActiveIndexRef.current = activeIndex
  }, [activeIndex])

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller || displayIndex < 0) return
    const active = scroller.querySelector<HTMLElement>(
      `[data-cue-index="${displayIndex}"]`,
    )
    if (!active) return

    const startTop = scroller.scrollTop
    const targetTop = Math.max(
      0,
      active.offsetTop - (scroller.clientHeight - active.offsetHeight) / 2,
    )
    const distance = targetTop - startTop
    if (Math.abs(distance) < 1) return

    const startedAt = performance.now()
    const duration = 520
    let frame = 0
    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      scroller.scrollTop = startTop + distance * eased
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)

    return () => cancelAnimationFrame(frame)
  }, [displayIndex, enabled])

  const toggleEnabled = () => {
    setEnabled((current) => {
      const next = !current
      localStorage.setItem(SUBTITLE_ENABLED_KEY, String(next))
      return next
    })
  }

  let content
  if (!enabled) {
    content = <p className="subtitle-card__placeholder">字幕已关闭</p>
  } else if (status === 'loading' || status === 'idle') {
    content = (
      <p className="subtitle-card__placeholder subtitle-card__placeholder--loading">
        <i />
        <i />
        <i />
        正在读取本期字幕
      </p>
    )
  } else if (status === 'missing') {
    content = <p className="subtitle-card__placeholder">本期暂未提供字幕文件</p>
  } else if (status === 'error') {
    content = <p className="subtitle-card__placeholder">字幕加载失败</p>
  } else {
    content = (
      <div
        ref={scrollerRef}
        className="subtitle-card__rolling"
        aria-live="polite"
      >
        {cues.map((cue, index) => (
          <button
            key={`${cue.start}-${index}`}
            type="button"
            data-cue-index={index}
            className={`subtitle-card__cue ${index === displayIndex ? 'is-current' : ''}`}
            onClick={() => onSeek(cue.start)}
          >
            {cue.text}
          </button>
        ))}
      </div>
    )
  }

  return (
    <section
      className={`subtitle-card ${enabled ? 'is-enabled' : ''}`}
      aria-label="实时字幕"
    >
      <header className="subtitle-card__head">
        <span>LIVE CAPTION</span>
        <button
          className={`subtitle-toggle ${enabled ? 'is-active' : ''}`}
          role="switch"
          aria-checked={enabled}
          onClick={toggleEnabled}
        >
          <i />
          {enabled ? '字幕开' : '字幕关'}
        </button>
      </header>

      <div className="subtitle-card__body" aria-live="polite">
        {content}
      </div>

      <footer className="subtitle-card__foot">
        <span>
          {activeCue
            ? `SUBTITLE ${String(activeIndex + 1).padStart(2, '0')} / ${cues.length}`
            : 'SYNCED WITH AUDIO'}
        </span>
        <span>{activeCue ? formatClock(activeCue.start) : '--:--'}</span>
      </footer>
    </section>
  )
}
