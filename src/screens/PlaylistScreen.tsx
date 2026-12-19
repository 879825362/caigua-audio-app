import { useState } from 'react'
import { CoverArt } from '../components/CoverArt'
import {
  ChevronLeftIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
} from '../components/Icons'
import { Waveform } from '../components/Waveform'
import { readEpisodeProgress } from '../hooks/useAudioPlayer'
import { useRubberBandScroll } from '../hooks/useRubberBandScroll'
import type { Episode, FeedKind, PlaybackState } from '../types'

interface PlaylistScreenProps {
  episodes: Episode[]
  currentEpisode: Episode | null
  playback: PlaybackState
  onBack: () => void
  onOpenPlayer: (episode: Episode, source?: HTMLElement) => void
  onToggleEpisode: (episode: Episode) => void
  onAddToQueue: (episode: Episode, source?: HTMLElement) => void
}

function isEpisodePlaying(episode: Episode, current: Episode | null, playback: PlaybackState) {
  return current?.id === episode.id && playback.isPlaying
}

export function PlaylistScreen({
  episodes,
  currentEpisode,
  playback,
  onBack,
  onOpenPlayer,
  onToggleEpisode,
  onAddToQueue,
}: PlaylistScreenProps) {
  const scrollRef = useRubberBandScroll<HTMLDivElement>()
  const [filter, setFilter] = useState<FeedKind>('news')
  const [slideDirection, setSlideDirection] = useState<'left' | 'right' | null>(
    null,
  )
  const visibleEpisodes = episodes.filter((episode) => episode.kind === filter)

  const changeFilter = (next: FeedKind) => {
    if (next === filter) return
    setSlideDirection(next === 'news' ? 'right' : 'left')
    setFilter(next)
  }

  return (
    <div ref={scrollRef} className="screen-content playlist-screen">
      <header className="playlist-toolbar">
        <button className="icon-button" aria-label="返回首页" onClick={onBack}>
          <ChevronLeftIcon />
        </button>
      </header>

      <h1 className="screen-heading">播放列表</h1>
      <p className="screen-kicker">
        {filter === 'book'
          ? `BOOKS / ${visibleEpisodes.length} EPISODE / LATEST FIRST`
          : `NEWS / ${visibleEpisodes.length} EPISODES / LATEST FIRST`}
      </p>

      <div className="category-switch" role="tablist" aria-label="播放列表筛选">
        <button
          role="tab"
          aria-selected={filter === 'book'}
          className={filter === 'book' ? 'is-active' : ''}
          onClick={() => changeFilter('book')}
        >
          有声读书
        </button>
        <button
          role="tab"
          aria-selected={filter === 'news'}
          className={filter === 'news' ? 'is-active' : ''}
          onClick={() => changeFilter('news')}
        >
          热点新闻
        </button>
      </div>

      <div
        className={`track-list filter-slide ${slideDirection ? `filter-slide--${slideDirection}` : ''}`.trim()}
      >
        {visibleEpisodes.map((episode) => {
          const active = currentEpisode?.id === episode.id
          const progress = active
            ? playback.position
            : readEpisodeProgress(episode.id)
          const playing = isEpisodePlaying(episode, currentEpisode, playback)

          return (
            <article
              key={episode.id}
              className={`track-card ${active ? 'is-active' : ''}`}
              onClick={(event) =>
                onOpenPlayer(
                  episode,
                  event.currentTarget.querySelector<HTMLElement>('.cover-art') ??
                    event.currentTarget,
                )
              }
            >
              <div className="track-card__top">
                <CoverArt episode={episode} variant="card" />
                <div className="track-card__copy">
                  <h2>{episode.title}</h2>
                  <p>
                    {episode.kind === 'book' ? '菜瓜读书' : '菜瓜热点新闻'} ·{' '}
                    {episode.description}
                  </p>
                </div>
                <div className="track-card__actions">
                  <button
                    className="queue-add-button"
                    aria-label={`将 ${episode.title} 加入播放列表`}
                    onClick={(event) => {
                      event.stopPropagation()
                      onAddToQueue(episode, event.currentTarget.closest<HTMLElement>('.track-card') ?? undefined)
                    }}
                  >
                    <PlusIcon />
                  </button>
                  <button
                    className="track-card__play"
                    aria-label={playing ? '暂停' : '播放'}
                    onClick={(event) => {
                      event.stopPropagation()
                      onToggleEpisode(episode)
                    }}
                  >
                    {playing ? <PauseIcon /> : <PlayIcon />}
                  </button>
                </div>
              </div>
              <Waveform
                seed={episode.id}
                progress={progress}
                duration={episode.duration}
                playing={playing}
                compact
                readOnly
                label={`${episode.title} 播放进度`}
              />
            </article>
          )
        })}
      </div>
    </div>
  )
}
