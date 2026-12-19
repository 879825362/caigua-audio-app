import type { CSSProperties } from 'react'
import { bookCoverColor, CoverArt } from '../components/CoverArt'
import {
  PauseIcon,
  PlayIcon,
  PlusIcon,
  QueueIcon,
} from '../components/Icons'
import { TiltCard } from '../components/TiltCard'
import { useRubberBandScroll } from '../hooks/useRubberBandScroll'
import type { Episode, PlaybackState } from '../types'
import { formatClock } from '../utils/time'

interface HomeScreenProps {
  episodes: Episode[]
  currentEpisode: Episode | null
  playback: PlaybackState
  offline: boolean
  onOpenPlaylist: () => void
  onOpenPlayer: (episode: Episode, source?: HTMLElement) => void
  onToggleEpisode: (episode: Episode) => void
  onAddToQueue: (episode: Episode, source?: HTMLElement) => void
}

function isEpisodePlaying(episode: Episode, current: Episode | null, playback: PlaybackState) {
  return current?.id === episode.id && playback.isPlaying
}

export function HomeScreen({
  episodes,
  currentEpisode,
  playback,
  offline,
  onOpenPlaylist,
  onOpenPlayer,
  onToggleEpisode,
  onAddToQueue,
}: HomeScreenProps) {
  const scrollRef = useRubberBandScroll<HTMLDivElement>()
  const featured = episodes.find((episode) => episode.kind === 'book') ?? episodes[0]
  const latestNews = episodes.filter((episode) => episode.kind === 'news')
  const continueEpisode = currentEpisode ?? latestNews[0] ?? episodes[1]
  const dateLabel = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
  }).format(new Date())

  if (!featured) {
    return <main className="loading-screen">正在读取菜瓜的声音…</main>
  }

  return (
    <div ref={scrollRef} className="screen-content home-screen">
      <header className="topbar">
        <div className="wordmark">
          <span className="wordmark-copy">
            <strong>HOT NEWS</strong>
            <small>CAIGUA AUDIO</small>
          </span>
        </div>
        <div className="topbar-actions">
          {offline && <span className="offline-badge">离线缓存</span>}
          <button className="icon-button" aria-label="播放列表" onClick={onOpenPlaylist}>
            <QueueIcon />
          </button>
        </div>
      </header>

      <p className="date-line">{dateLabel}</p>

      <TiltCard
        className={`featured-card ${featured.bookCoverUrl ? 'featured-card--book-cover' : ''}`.trim()}
        strength={10}
        locked
        style={
          {
            '--featured-cover-color': bookCoverColor(featured),
          } as CSSProperties
        }
        onClick={(event) => onOpenPlayer(featured, event.currentTarget)}
      >
        <CoverArt episode={featured} variant="featured" />
        <div className="featured-card__body">
          <div className="featured-card__copy">
            <span>最新一期 · {formatClock(featured.duration)}</span>
            <h1>{featured.title.split('｜')[0]}</h1>
            <p>{featured.description}</p>
          </div>
          <div className="featured-card__actions">
            <button
              className="queue-add-button queue-add-button--dark"
              aria-label={`将 ${featured.title} 加入播放列表`}
              onClick={(event) => {
                event.stopPropagation()
                onAddToQueue(
                  featured,
                  event.currentTarget.closest<HTMLElement>('.featured-card') ??
                    undefined,
                )
              }}
            >
              <PlusIcon />
            </button>
            <button
              className="round-play"
              aria-label={
                isEpisodePlaying(featured, currentEpisode, playback)
                  ? '暂停'
                  : '播放'
              }
              onClick={(event) => {
                event.stopPropagation()
                onToggleEpisode(featured)
              }}
            >
              {isEpisodePlaying(featured, currentEpisode, playback) ? (
                <PauseIcon />
              ) : (
                <PlayIcon />
              )}
            </button>
          </div>
        </div>
      </TiltCard>

      <section className="content-section">
        <header className="section-title">
          <h2>继续收听</h2>
          <span>CONTINUE</span>
        </header>
        {continueEpisode && (
          <button
            className="continue-card"
            onClick={(event) => onOpenPlayer(continueEpisode, event.currentTarget)}
          >
            <CoverArt episode={continueEpisode} variant="card" />
            <span className="continue-card__copy">
              <strong>{continueEpisode.title}</strong>
              <span>
                {formatClock(
                  currentEpisode?.id === continueEpisode.id
                    ? playback.position
                    : 0,
                )}{' '}
                / {formatClock(continueEpisode.duration)}
              </span>
              <i>
                <span
                  style={{
                    width: `${
                      currentEpisode?.id === continueEpisode.id
                        ? Math.min(
                            100,
                            (playback.position / continueEpisode.duration) * 100,
                          )
                        : 0
                    }%`,
                  }}
                />
              </i>
            </span>
            <span
              className="queue-add-button continue-card__add"
              role="button"
              tabIndex={0}
              aria-label={`将 ${continueEpisode.title} 加入播放列表`}
              onClick={(event) => {
                event.stopPropagation()
                onAddToQueue(
                  continueEpisode,
                  event.currentTarget.closest<HTMLElement>('.continue-card') ??
                    undefined,
                )
              }}
            >
              <PlusIcon />
            </span>
            <span className="continue-card__play">
              {isEpisodePlaying(continueEpisode, currentEpisode, playback) ? (
                <PauseIcon />
              ) : (
                <PlayIcon />
              )}
            </span>
          </button>
        )}
      </section>

      <section className="content-section">
        <header className="section-title">
          <h2>最近更新</h2>
          <span>LATEST</span>
        </header>
        <div className="latest-list">
          {episodes.slice(0, 5).map((episode, index) => (
            <button
              key={episode.id}
              className="latest-row"
              onClick={(event) => onOpenPlayer(episode, event.currentTarget)}
            >
              <span className="latest-row__index">
                {String(index + 1).padStart(2, '0')}
              </span>
              <CoverArt episode={episode} variant="card" />
              <span className="latest-row__copy">
                <strong>{episode.title}</strong>
                <span>{episode.description}</span>
              </span>
              <span className="latest-row__actions">
                <span className="latest-row__duration">
                  {formatClock(episode.duration)}
                </span>
                <span
                  className="queue-add-button"
                  role="button"
                  tabIndex={0}
                  aria-label={`将 ${episode.title} 加入播放列表`}
                  onClick={(event) => {
                    event.stopPropagation()
                    onAddToQueue(
                      episode,
                      event.currentTarget.closest<HTMLElement>('.latest-row') ??
                        undefined,
                    )
                  }}
                >
                  <PlusIcon />
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <p className="swipe-hint">
        <span aria-hidden="true">←</span> 左滑查看播放列表
      </p>
    </div>
  )
}
