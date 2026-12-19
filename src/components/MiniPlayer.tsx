import { useState } from 'react'
import { CoverArt } from './CoverArt'
import {
  PauseIcon,
  PlayIcon,
  QueueIcon,
  ShuffleIcon,
} from './Icons'
import type { Episode, PlaybackState, QueueMode } from '../types'

interface MiniPlayerProps {
  episode: Episode | null
  playback: PlaybackState
  queue: Episode[]
  queueMode: QueueMode
  onToggle: () => void
  onOpen: () => void
  onToggleQueueMode: () => void
  onRemoveFromQueue: (id: string) => void
}

export function MiniPlayer({
  episode,
  playback,
  queue,
  queueMode,
  onToggle,
  onOpen,
  onToggleQueueMode,
  onRemoveFromQueue,
}: MiniPlayerProps) {
  const [queueOpen, setQueueOpen] = useState(false)
  const [queueClosing, setQueueClosing] = useState(false)
  const [removingIds, setRemovingIds] = useState<string[]>([])
  const displayEpisode = episode ?? queue[0] ?? null
  if (!displayEpisode) return null

  const removeQueueItem = (id: string) => {
    if (removingIds.includes(id)) return
    setRemovingIds((current) => [...current, id])
    window.setTimeout(() => {
      onRemoveFromQueue(id)
      setRemovingIds((current) => current.filter((item) => item !== id))
    }, 300)
  }

  const toggleQueue = () => {
    if (queueOpen) {
      if (queueClosing) return
      setQueueClosing(true)
      window.setTimeout(() => {
        setQueueOpen(false)
        setQueueClosing(false)
      }, 240)
      return
    }
    setQueueClosing(false)
    setQueueOpen(true)
  }

  return (
    <aside
      className={`mini-player ${episode ? '' : 'is-queue-only'}`.trim()}
      aria-live="polite"
      data-no-swipe
    >
      {queueOpen && (
        <section
          className={`queue-popover ${queueClosing ? 'is-closing' : ''}`.trim()}
          aria-label="播放队列"
        >
          <header className="queue-popover__head">
            <div>
              <span>UP NEXT</span>
              <strong>播放列表</strong>
            </div>
            <div className="queue-popover__actions">
              <button
                className={`queue-mode-toggle is-${queueMode}`}
                onClick={onToggleQueueMode}
              >
                {queueMode === 'shuffle' ? <ShuffleIcon /> : <QueueIcon />}
                {queueMode === 'shuffle' ? '随机播放' : '顺序播放'}
              </button>
            </div>
          </header>

          {queue.length === 0 ? (
            <p className="queue-popover__empty">点击+号添加播放列表</p>
          ) : (
            <div className="queue-popover__list">
              {queue.map((item, index) => (
                <div
                  key={item.id}
                  className={`queue-row ${episode?.id === item.id ? 'is-current' : ''} ${removingIds.includes(item.id) ? 'is-removing' : ''}`.trim()}
                >
                  <span className="queue-row__index">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="queue-row__cover">
                    <CoverArt episode={item} variant="mini" />
                  </span>
                  <span className="queue-row__copy">
                    <strong>{item.title}</strong>
                    <span>
                      {item.kind === 'book' ? '菜瓜读书' : '菜瓜热点新闻'} ·{' '}
                      {Math.floor(item.duration / 60)} 分钟
                    </span>
                  </span>
                  <button
                    className="queue-row__remove"
                    aria-label={`从播放列表移除 ${item.title}`}
                    onClick={() => removeQueueItem(item.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <button
        className="mini-player__main"
        aria-label={episode ? '打开播放中心' : '打开播放列表首项'}
        onClick={onOpen}
      >
        <span className="mini-player__cover">
          <CoverArt episode={displayEpisode} variant="mini" />
        </span>
        <span className="mini-player__copy">
          <strong>{episode?.title ?? '待播放列表'}</strong>
          <span>
            {episode
              ? `${episode.kind === 'book' ? '菜瓜读书' : '菜瓜热点新闻'} · ${
                  playback.isPlaying ? '正在播放' : '已暂停'
                }`
              : `${queue.length} 项排队中`}
          </span>
        </span>
      </button>

      <span
        className={`mini-player__levels ${playback.isPlaying ? 'is-playing' : ''}`}
        aria-hidden="true"
      >
        <i />
        <i />
        <i />
        <i />
      </span>

      <button
        className={`mini-player__queue-toggle ${queueOpen && !queueClosing ? 'is-open' : ''}`}
        aria-label="查看播放列表"
        aria-expanded={queueOpen && !queueClosing}
        onClick={toggleQueue}
      >
        <QueueIcon />
        {queue.length > 0 && <span>{queue.length}</span>}
      </button>

      <button
        className="mini-player__pause"
        aria-label={
          episode
            ? playback.isPlaying
              ? '暂停'
              : '继续播放'
            : queueMode === 'shuffle'
              ? '开始随机播放'
              : '开始顺序播放'
        }
        onClick={onToggle}
      >
        {playback.isPlaying ? <PauseIcon /> : <PlayIcon />}
      </button>
    </aside>
  )
}
