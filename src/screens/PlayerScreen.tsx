import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import forward15Icon from '../assets/forward-15.png'
import rewind15Icon from '../assets/rewind-15.png'
import { CoverArt } from '../components/CoverArt'
import { SubtitleCard } from '../components/SubtitleCard'
import {
  ChevronDownIcon,
  PauseIcon,
  PlayIcon,
} from '../components/Icons'
import { TiltCard } from '../components/TiltCard'
import { Waveform } from '../components/Waveform'
import { useEpisodeSubtitles } from '../hooks/useEpisodeSubtitles'
import { useRubberBandScroll } from '../hooks/useRubberBandScroll'
import { NativePlayer } from '../services/nativePlayer'
import type { Episode, PlaybackState } from '../types'

interface PlayerScreenProps {
  episode: Episode
  playback: PlaybackState
  playbackRate: number
  sleepTimerRemainingMs: number
  sleepTimerMinutes: number | null
  sleepTimerOpen: boolean
  stopAfterCurrent: boolean
  showDetails: boolean
  onBack: () => void
  onToggle: () => void
  onSeek: (position: number) => void
  onSeekBy: (delta: number) => void
  onSpeedChange: (rate: number) => void
  onOpenSleepTimer: () => void
  onCloseSleepTimer: () => void
  onSetSleepTimer: (minutes: number | null) => void
  onSetStopAfterCurrent: (enabled: boolean) => void
}

const WHEEL_ITEM_HEIGHT = 42
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, index) => index)
const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, index) => index)

interface WheelPickerProps {
  value: number
  options: number[]
  label: string
  onChange: (value: number) => void
}

function triggerWheelHaptic() {
  if (Capacitor.isNativePlatform()) {
    void NativePlayer.hapticTick().catch(() => undefined)
  } else {
    navigator.vibrate?.(7)
  }
}

function WheelPicker({ value, options, label, onChange }: WheelPickerProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const selectedIndexRef = useRef(value)
  const lastHapticAtRef = useRef(0)
  const positionedRef = useRef(false)

  useEffect(() => {
    if (positionedRef.current) return
    const scroller = scrollerRef.current
    if (!scroller) return
    const index = Math.max(0, options.indexOf(value))
    selectedIndexRef.current = index
    scroller.scrollTop = index * WHEEL_ITEM_HEIGHT
    positionedRef.current = true
  }, [options, value])

  const handleScroll = () => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const nextIndex = Math.max(
      0,
      Math.min(
        options.length - 1,
        Math.round(scroller.scrollTop / WHEEL_ITEM_HEIGHT),
      ),
    )
    if (nextIndex === selectedIndexRef.current) return
    selectedIndexRef.current = nextIndex
    onChange(options[nextIndex])

    const now = performance.now()
    if (now - lastHapticAtRef.current < 24) return
    lastHapticAtRef.current = now
    triggerWheelHaptic()
  }

  return (
    <div className="sleep-wheel">
      <span className="sleep-wheel__label">{label}</span>
      <div
        ref={scrollerRef}
        className="sleep-wheel__scroller"
        role="listbox"
        aria-label={label}
        onScroll={handleScroll}
      >
        {options.map((option) => (
          <button
            key={option}
            type="button"
            role="option"
            aria-selected={option === value}
            className={option === value ? 'is-selected' : ''}
            onClick={() => {
              const scroller = scrollerRef.current
              if (!scroller) return
              scroller.scrollTo({
                top: options.indexOf(option) * WHEEL_ITEM_HEIGHT,
                behavior: 'smooth',
              })
            }}
          >
            {String(option).padStart(2, '0')}
          </button>
        ))}
      </div>
    </div>
  )
}

function formatSleepTimer(remainingMs: number) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function withoutBookMarks(title: string) {
  return title.replace(/^《/, '').replace(/》$/, '').trim()
}

function formatPublicationDate(value: string) {
  const match = value.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/)
  if (!match) return value
  return `${match[1]}年${Number(match[2])}月`
}

function formatLanguage(value: string) {
  const languages: Record<string, string> = {
    zh: '中文',
    'zh-CN': '简体中文',
    'zh-TW': '繁体中文',
    en: '英文',
    ja: '日文',
    ko: '韩文',
    fr: '法文',
    de: '德文',
  }
  return languages[value] ?? value
}

export function PlayerScreen({
  episode,
  playback,
  playbackRate,
  sleepTimerRemainingMs,
  sleepTimerMinutes,
  sleepTimerOpen,
  stopAfterCurrent,
  showDetails,
  onBack,
  onToggle,
  onSeek,
  onSeekBy,
  onSpeedChange,
  onOpenSleepTimer,
  onCloseSleepTimer,
  onSetSleepTimer,
  onSetStopAfterCurrent,
}: PlayerScreenProps) {
  const scrollRef = useRubberBandScroll<HTMLDivElement>()
  const isBook = episode.kind === 'book'
  const bookName = episode.title.match(/《([^》]+)》/)?.[1]?.trim()
  const metadata = episode.bookMetadata
  const contentTitle =
    metadata?.titleZh
      ? withoutBookMarks(metadata.titleZh)
      : isBook && bookName
        ? bookName
        : episode.title.split('｜')[0]
  const originalTitle =
    metadata?.title && metadata.title !== contentTitle
      ? metadata.title
      : undefined
  const bookFacts = metadata
    ? [
        ['作者', metadata.author],
        ['译者', metadata.translator],
        ['出版社', metadata.publisher],
        [
          '出版日期',
          metadata.publicationDate
            ? formatPublicationDate(metadata.publicationDate)
            : undefined,
        ],
        ['ISBN', metadata.isbn13],
        ['页数', metadata.pageCount ? `${metadata.pageCount} 页` : undefined],
        [
          '语言',
          metadata.language ? formatLanguage(metadata.language) : undefined,
        ],
      ].filter((fact): fact is [string, string] => Boolean(fact[1]))
    : []
  const summary = metadata?.descriptionZh || episode.description
  const speedOrder = [0.8, 1, 1.25, 1.5, 2]
  const currentSpeedIndex = Math.max(
    0,
    speedOrder.findIndex((speed) => Math.abs(speed - playbackRate) < 0.01),
  )
  const nextSpeed = speedOrder[(currentSpeedIndex + 1) % speedOrder.length]
  const subtitles = useEpisodeSubtitles(episode)
  const [draftSleepMinutes, setDraftSleepMinutes] = useState(
    sleepTimerMinutes ?? 30,
  )
  const [sleepSheetClosing, setSleepSheetClosing] = useState(false)

  useEffect(() => {
    if (sleepTimerOpen) setDraftSleepMinutes(sleepTimerMinutes ?? 30)
  }, [sleepTimerMinutes, sleepTimerOpen])

  const draftHours = Math.floor(draftSleepMinutes / 60)
  const draftMinutes = draftSleepMinutes % 60

  const closeSleepSheet = () => {
    if (sleepSheetClosing) return
    setSleepSheetClosing(true)
    window.setTimeout(() => {
      onCloseSleepTimer()
      setSleepSheetClosing(false)
    }, 240)
  }

  return (
    <>
      <div ref={scrollRef} className="screen-content player-screen">
      <header className="player-toolbar">
        <button className="icon-button" aria-label="收起播放中心" onClick={onBack}>
          <ChevronDownIcon />
        </button>
        <div className="player-toolbar__title">
          <strong>NOW PLAYING</strong>
          <span>CAIGUA AUDIO</span>
        </div>
        <span className="toolbar-spacer" aria-hidden="true" />
        <div className="player-toolbar__actions">
          <button
            className={`sleep-timer-control ${sleepTimerRemainingMs > 0 || stopAfterCurrent ? 'is-active' : ''}`}
            aria-label={
              sleepTimerRemainingMs > 0
                ? `定时停止剩余 ${formatSleepTimer(sleepTimerRemainingMs)}`
                : stopAfterCurrent
                  ? '播完本集后暂停已开启'
                : '设置定时停止'
            }
            onClick={onOpenSleepTimer}
          >
            {sleepTimerRemainingMs > 0
              ? formatSleepTimer(sleepTimerRemainingMs)
              : stopAfterCurrent
                ? '本集止'
              : '定时'}
          </button>
          <button
            className="speed-control speed-control--top"
            aria-label={`当前 ${playbackRate} 倍速，点击切换`}
            onClick={() => onSpeedChange(nextSpeed)}
          >
            {playbackRate}×
          </button>
        </div>
      </header>

      <TiltCard className="player-cover-wrap" strength={13} locked>
        <CoverArt episode={episode} variant="player" />
      </TiltCard>

      {showDetails && (
        <div className="player-details">
          <SubtitleCard
            cues={subtitles.cues}
            status={subtitles.status}
            position={playback.position}
            onSeek={onSeek}
          />

          <Waveform
            seed={episode.id}
            progress={playback.position}
            duration={playback.duration || episode.duration}
            playing={playback.isPlaying}
            label={`${episode.title} 播放进度`}
            onSeek={onSeek}
          />

          {playback.error && (
            <div className="playback-error" role="alert">
              <span>{playback.error}</span>
              <small>点击播放按钮重试</small>
            </div>
          )}

          <div className="transport">
            <button aria-label="后退15秒" onClick={() => onSeekBy(-15)}>
              <img
                className="transport__skip-icon"
                src={rewind15Icon}
                alt=""
                aria-hidden="true"
              />
            </button>
            <button
              className="transport__main"
              aria-label={playback.isPlaying ? '暂停' : '播放'}
              onClick={onToggle}
            >
              {playback.isPlaying ? <PauseIcon /> : <PlayIcon />}
            </button>
            <button aria-label="前进15秒" onClick={() => onSeekBy(15)}>
              <img
                className="transport__skip-icon"
                src={forward15Icon}
                alt=""
                aria-hidden="true"
              />
            </button>
          </div>

          <section className="book-result" aria-label="书籍资料">
            <header className="book-result__head">
              <span className="book-result__mark">AI</span>
              <div>
                <span>{isBook ? 'BOOK SUMMARY' : 'EPISODE SUMMARY'}</span>
                <strong>{isBook ? '本期书籍概括' : '本期节目概括'}</strong>
              </div>
              <em>简介</em>
            </header>

            <div className="book-result__body">
              <h2>{contentTitle}</h2>
              {originalTitle && (
                <p className="book-result__original">原书名 · {originalTitle}</p>
              )}
              {bookFacts.length > 0 && (
                <dl className="book-result__facts">
                  {bookFacts.map(([label, value]) => (
                    <div className="book-result__fact" key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <p className="book-result__summary">
                {summary || '本期节目暂无更多概括。'}
              </p>
              <footer>
                <span>
                  {metadata
                    ? '封面与书目资料来自 GitHub 仓库'
                    : '内容来自本期节目简介'}
                </span>
                <span>本地直接显示</span>
              </footer>
            </div>
          </section>
        </div>
      )}
      </div>

      {sleepTimerOpen && (
        <div
          className={`sleep-sheet-backdrop ${sleepSheetClosing ? 'is-closing' : ''}`.trim()}
          role="presentation"
          onClick={closeSleepSheet}
        >
          <section
            className={`sleep-sheet ${sleepSheetClosing ? 'is-closing' : ''}`.trim()}
            role="dialog"
            aria-modal="true"
            aria-label="定时停止"
            data-no-swipe
            onClick={(event) => event.stopPropagation()}
          >
            <header className="sleep-sheet__head">
              <div>
                <span>SLEEP TIMER</span>
                <h2>定时停止</h2>
              </div>
              <button
                className="sleep-sheet__close"
                aria-label="关闭定时设置"
                onClick={closeSleepSheet}
              >
                ×
              </button>
            </header>
            <p>到时间后声音会渐弱并暂停，后台播放同样生效。</p>
            <div className="sleep-wheel-picker">
              <WheelPicker
                value={draftHours}
                options={HOUR_OPTIONS}
                label="小时"
                onChange={(hours) =>
                  setDraftSleepMinutes(hours * 60 + draftMinutes)
                }
              />
              <span className="sleep-wheel-picker__separator">:</span>
              <WheelPicker
                value={draftMinutes}
                options={MINUTE_OPTIONS}
                label="分钟"
                onChange={(minutes) =>
                  setDraftSleepMinutes(draftHours * 60 + minutes)
                }
              />
            </div>
            <button
              className={`sleep-queue-stop ${stopAfterCurrent ? 'is-active' : ''}`.trim()}
              role="checkbox"
              aria-checked={stopAfterCurrent}
              onClick={() => {
                triggerWheelHaptic()
                onSetStopAfterCurrent(!stopAfterCurrent)
              }}
            >
              <span className="sleep-queue-stop__copy">
                <strong>播完本集后暂停</strong>
                <small>即使播放列表还有内容，也不会继续下一集</small>
              </span>
              <span className="sleep-queue-stop__check" aria-hidden="true">
                ✓
              </span>
            </button>
            <button
              className="sleep-start"
              disabled={draftSleepMinutes === 0}
              onClick={() => {
                onSetSleepTimer(draftSleepMinutes)
                closeSleepSheet()
              }}
            >
              {draftSleepMinutes > 0
                ? `开始 · ${draftHours > 0 ? `${draftHours} 小时 ` : ''}${draftMinutes} 分钟`
                : '请选择时间'}
            </button>
            <button
              className={`sleep-cancel ${sleepTimerRemainingMs > 0 ? 'is-visible' : ''}`}
              disabled={sleepTimerRemainingMs === 0}
              onClick={() => {
                onSetSleepTimer(null)
                closeSleepSheet()
              }}
            >
              关闭定时
            </button>
          </section>
        </div>
      )}
    </>
  )
}
