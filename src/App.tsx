import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import './App.css'
import { flushSync } from 'react-dom'
import { FALLBACK_EPISODES } from './data/fallback'
import { readEpisodeProgress, useAudioPlayer } from './hooks/useAudioPlayer'
import { loadEpisodes } from './services/feeds'
import { HomeScreen } from './screens/HomeScreen'
import { MiniPlayer } from './components/MiniPlayer'
import { UpdatePrompt } from './components/UpdatePrompt'
import { PlaylistScreen } from './screens/PlaylistScreen'
import { PlayerScreen } from './screens/PlayerScreen'
import { checkForAppUpdate, type AppUpdateInfo } from './services/appUpdate'
import { NativePlayer } from './services/nativePlayer'
import type { Episode, QueueMode } from './types'

type View = 'home' | 'playlist' | 'player'
const QUEUE_MODE_KEY = 'caigua.queue.mode.v1'

interface GestureStart {
  x: number
  y: number
}

export default function App() {
  const [episodes, setEpisodes] = useState<Episode[]>(FALLBACK_EPISODES)
  const [offline, setOffline] = useState(false)
  const [view, setView] = useState<View>('home')
  const [selectedEpisode, setSelectedEpisode] = useState<Episode | null>(null)
  const [queue, setQueue] = useState<Episode[]>([])
  const [queueMode, setQueueMode] = useState<QueueMode>(() =>
    localStorage.getItem(QUEUE_MODE_KEY) === 'shuffle'
      ? 'shuffle'
      : 'sequential',
  )
  const [coverAnimating, setCoverAnimating] = useState(false)
  const [closingPlayer, setClosingPlayer] = useState(false)
  const [openingPlaylist, setOpeningPlaylist] = useState(false)
  const [closingPlaylist, setClosingPlaylist] = useState(false)
  const [suppressCardAnimations, setSuppressCardAnimations] = useState(false)
  const [initialEntrance, setInitialEntrance] = useState(true)
  const [sleepTimerOpen, setSleepTimerOpen] = useState(false)
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(null)
  const [sleepTimerRemainingMs, setSleepTimerRemainingMs] = useState(0)
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number | null>(null)
  const [stopAfterCurrent, setStopAfterCurrent] = useState(false)
  const [appUpdate, setAppUpdate] = useState<AppUpdateInfo | null>(null)
  const [readyUpdate, setReadyUpdate] = useState<AppUpdateInfo | null>(null)
  const returnViewRef = useRef<View>('home')
  const gestureRef = useRef<GestureStart | null>(null)
  const touchGestureRef = useRef<GestureStart | null>(null)
  const suppressClickRef = useRef(false)
  const viewRef = useRef<View>('home')
  const closingPlayerRef = useRef(false)
  const closingPlaylistRef = useRef(false)
  const sleepTimerOpenRef = useRef(false)
  const stopAfterCurrentRef = useRef(false)
  const queueRef = useRef<Episode[]>([])
  const queueModeRef = useRef<QueueMode>(queueMode)
  const handledEndedRef = useRef<string | null>(null)
  const feedRefreshRef = useRef(0)
  const lastFeedRefreshAtRef = useRef(0)
  const updateCheckRef = useRef(0)
  const lastUpdateCheckAtRef = useRef(0)
  const dismissedUpdateRef = useRef<string | null>(null)
  const readyUpdateRef = useRef<AppUpdateInfo | null>(null)
  const player = useAudioPlayer()
  const pausePlayback = player.pause

  useEffect(() => {
    readyUpdateRef.current = readyUpdate
  }, [readyUpdate])

  const refreshAppUpdate = useCallback(async () => {
    const now = Date.now()
    if (now - lastUpdateCheckAtRef.current < 5_000) return
    lastUpdateCheckAtRef.current = now
    const requestId = updateCheckRef.current + 1
    updateCheckRef.current = requestId

    const update = await checkForAppUpdate()
    if (!update || requestId !== updateCheckRef.current) return
    if (dismissedUpdateRef.current === update.latestVersion) return
    if (readyUpdateRef.current?.latestVersion === update.latestVersion) return
    setAppUpdate((current) => current ?? update)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setInitialEntrance(false), 1_200)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (
      import.meta.env.DEV &&
      new URLSearchParams(window.location.search).has('previewUpdate')
    ) {
      setAppUpdate({
        currentVersion: '5.24',
        latestVersion: '5.25',
        notes:
          '新增 App 内下载更新\n优化播放列表在窄屏手机上的显示\n修复部分播放封面圆角异常',
        releaseUrl: 'https://github.com/879825362/caigua-audio-app/releases',
        downloadUrl:
          'https://github.com/879825362/caigua-audio-app/releases',
      })
      return
    }
    void refreshAppUpdate()
    const interval = window.setInterval(() => {
      void refreshAppUpdate()
    }, 5 * 60 * 1000)
    return () => {
      window.clearInterval(interval)
    }
  }, [refreshAppUpdate])

  useEffect(() => {
    viewRef.current = view
  }, [view])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    void NativePlayer.setKeepScreenOn({ enabled: view === 'player' }).catch(
      () => undefined,
    )
    return () => {
      void NativePlayer.setKeepScreenOn({ enabled: false }).catch(
        () => undefined,
      )
    }
  }, [view])

  useEffect(() => {
    queueRef.current = queue
  }, [queue])

  useEffect(() => {
    queueModeRef.current = queueMode
  }, [queueMode])

  const refreshEpisodes = useCallback(async () => {
    const now = Date.now()
    if (now - lastFeedRefreshAtRef.current < 1_500) return
    lastFeedRefreshAtRef.current = now
    const requestId = feedRefreshRef.current + 1
    feedRefreshRef.current = requestId

    const result = await loadEpisodes()
    if (requestId !== feedRefreshRef.current) return
    setEpisodes(result.episodes)
    setOffline(result.offline)
    setQueue((current) =>
      current.map(
        (item) =>
          result.episodes.find((episode) => episode.id === item.id) ?? item,
      ),
    )
    setSelectedEpisode((current) =>
      current
        ? result.episodes.find((episode) => episode.id === current.id) ??
          current
        : current,
    )
    for (const episode of result.episodes) {
      player.syncEpisodeMetadata(episode)
    }
  }, [player.syncEpisodeMetadata])

  useEffect(() => {
    const endedId = player.playback.ended
      ? player.playback.episodeId
      : null
    if (!endedId) {
      handledEndedRef.current = null
      return
    }
    if (handledEndedRef.current === endedId) return
    handledEndedRef.current = endedId

    if (stopAfterCurrentRef.current) {
      setStopAfterCurrent(false)
      setQueue((current) => current.filter((item) => item.id !== endedId))
      return
    }

    const currentQueue = queueRef.current
    const endedIndex = currentQueue.findIndex((item) => item.id === endedId)
    if (endedIndex < 0) return
    const remaining = currentQueue.filter((item) => item.id !== endedId)
    const nextEpisode =
      queueModeRef.current === 'shuffle'
        ? remaining.length > 0
          ? remaining[Math.floor(Math.random() * remaining.length)]
          : null
        : currentQueue[endedIndex + 1] ?? null
    setQueue((current) => current.filter((item) => item.id !== endedId))

    if (nextEpisode) {
      window.setTimeout(() => {
        void player.playEpisode(nextEpisode)
      }, 80)
    }
  }, [
    player.playEpisode,
    player.playback.ended,
    player.playback.episodeId,
  ])

  useEffect(() => {
    sleepTimerOpenRef.current = sleepTimerOpen
  }, [sleepTimerOpen])

  useEffect(() => {
    stopAfterCurrentRef.current = stopAfterCurrent
  }, [stopAfterCurrent])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let cancelled = false
    void NativePlayer.getSleepTimer().then((result) => {
      if (cancelled || result.remainingMs <= 0) return
      setSleepTimerEndsAt(Date.now() + result.remainingMs)
      setSleepTimerRemainingMs(result.remainingMs)
      setSleepTimerMinutes(Math.round(result.durationMs / 60_000))
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!sleepTimerEndsAt) {
      setSleepTimerRemainingMs(0)
      return
    }

    const syncRemaining = () => {
      const remaining = Math.max(0, sleepTimerEndsAt - Date.now())
      setSleepTimerRemainingMs(remaining)
      if (remaining > 0) return
      setSleepTimerEndsAt(null)
      setSleepTimerMinutes(null)
    }

    syncRemaining()
    const tick = window.setInterval(syncRemaining, 1_000)
    const finishTimer = Capacitor.isNativePlatform()
      ? undefined
      : window.setTimeout(
          () => void pausePlayback(),
          Math.max(0, sleepTimerEndsAt - Date.now()),
        )

    return () => {
      window.clearInterval(tick)
      if (finishTimer) window.clearTimeout(finishTimer)
    }
  }, [pausePlayback, sleepTimerEndsAt])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let listener: Awaited<ReturnType<typeof CapacitorApp.addListener>> | undefined

    void CapacitorApp.addListener('backButton', () => {
      if (viewRef.current === 'player') {
        if (sleepTimerOpenRef.current) {
          setSleepTimerOpen(false)
          return
        }
        setView(
          returnViewRef.current === 'player' ? 'home' : returnViewRef.current,
        )
        return
      }
      if (viewRef.current === 'playlist') {
        leavePlaylist()
        return
      }
      void CapacitorApp.exitApp()
    }).then((handle) => {
      listener = handle
    })

    return () => {
      void listener?.remove()
    }
  }, [])

  useEffect(() => {
    void refreshEpisodes()
  }, [refreshEpisodes])

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      let listener: Awaited<ReturnType<typeof CapacitorApp.addListener>> | undefined
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void refreshEpisodes()
          void refreshAppUpdate()
        }
      }).then((handle) => {
        listener = handle
      })
      return () => {
        void listener?.remove()
      }
    }

    const handleVisibility = () => {
      if (!document.hidden) {
        void refreshEpisodes()
        void refreshAppUpdate()
      }
    }
    const handleOnline = () => {
      void refreshEpisodes()
      void refreshAppUpdate()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('online', handleOnline)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('online', handleOnline)
    }
  }, [refreshAppUpdate, refreshEpisodes])

  const leavePlayer = () => {
    if (closingPlayerRef.current) return
    closingPlayerRef.current = true
    setSleepTimerOpen(false)
    setClosingPlayer(true)
    window.setTimeout(() => {
      const targetView =
        returnViewRef.current === 'player' ? 'home' : returnViewRef.current
      setSuppressCardAnimations(true)
      setView(targetView)
      setClosingPlayer(false)
      closingPlayerRef.current = false
      window.setTimeout(() => setSuppressCardAnimations(false), 420)
    }, 300)
  }

  function leavePlaylist() {
    if (closingPlaylistRef.current) return
    setOpeningPlaylist(false)
    closingPlaylistRef.current = true
    setClosingPlaylist(true)
    window.setTimeout(() => {
      setSuppressCardAnimations(true)
      setView('home')
      setClosingPlaylist(false)
      closingPlaylistRef.current = false
      window.setTimeout(() => setSuppressCardAnimations(false), 420)
    }, 380)
  }

  const openPlaylist = () => {
    if (view === 'playlist') return
    setClosingPlaylist(false)
    setOpeningPlaylist(true)
    setView('playlist')
    window.setTimeout(() => setOpeningPlaylist(false), 620)
  }

  const openPlayer = (
    episode: Episode,
    autoplay = true,
    source?: HTMLElement,
  ) => {
    setClosingPlayer(false)
    setSuppressCardAnimations(false)
    closingPlayerRef.current = false
    if (view !== 'player') returnViewRef.current = view
    const sourceCover = source?.matches('.cover-art')
      ? source
      : source?.querySelector<HTMLElement>('.cover-art')

    if (sourceCover) {
      setCoverAnimating(true)
      const sourceRect = sourceCover.getBoundingClientRect()
      const sourceSize = Math.min(sourceRect.width, sourceRect.height)
      const sourceBounds = {
        left: sourceRect.left + (sourceRect.width - sourceSize) / 2,
        top: sourceRect.top + (sourceRect.height - sourceSize) / 2,
        width: sourceSize,
        height: sourceSize,
      }
      const sourceRadius = getComputedStyle(sourceCover).borderRadius

      flushSync(() => {
        setSelectedEpisode(episode)
        setView('player')
      })

      const target = document.querySelector<HTMLElement>('.player-cover-wrap')
      const targetCover = target?.querySelector<HTMLElement>('.cover-art')
      if (!target || !targetCover) {
        setCoverAnimating(false)
        return
      }

      const targetBounds = target.getBoundingClientRect()
      target.classList.add('is-cover-morph-target')
      target.style.opacity = '0'
      target.style.visibility = 'hidden'

      const clone = targetCover.cloneNode(true) as HTMLElement
      clone.classList.add('cover-morph-clone')
      clone.style.position = 'fixed'
      clone.style.left = `${targetBounds.left}px`
      clone.style.top = `${targetBounds.top}px`
      clone.style.width = `${targetBounds.width}px`
      clone.style.height = `${targetBounds.height}px`
      clone.style.margin = '0'
      clone.style.zIndex = '9999'
      clone.style.pointerEvents = 'none'
      clone.style.borderRadius = sourceRadius
      clone.style.viewTransitionName = 'none'

      const offsetX = sourceBounds.left - targetBounds.left
      const offsetY = sourceBounds.top - targetBounds.top
      const scaleX = sourceBounds.width / targetBounds.width
      const scaleY = sourceBounds.height / targetBounds.height
      clone.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${scaleX}, ${scaleY})`
      document.body.appendChild(clone)

      const animation = clone.animate(
        [
          {
            transform: `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${scaleX}, ${scaleY})`,
            borderRadius: sourceRadius,
          },
          {
            transform: 'translate3d(0, 0, 0) scale(1, 1)',
            borderRadius: '24px',
          },
        ],
        {
          duration: 560,
          easing: 'cubic-bezier(0.2, 0.88, 0.22, 1)',
          fill: 'forwards',
        },
      )
      void animation.finished.finally(() => {
        target.style.visibility = ''
        target.style.opacity = '0'
        target.classList.remove('is-cover-morph-target')
        setCoverAnimating(false)
        const cloneFade = clone.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          {
            duration: 520,
            easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
            fill: 'forwards',
          },
        )
        const targetFade = target.animate(
          [{ opacity: 0 }, { opacity: 1 }],
          {
            duration: 520,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'forwards',
          },
        )
        void Promise.all([
          cloneFade.finished,
          targetFade.finished,
        ]).finally(() => {
          clone.remove()
          target.style.opacity = ''
        })
      })
    } else {
      setCoverAnimating(false)
      flushSync(() => {
        setSelectedEpisode(episode)
        setView('player')
      })
    }

    const settlePlayer = () => {
      if (
        autoplay &&
        (player.currentEpisode?.id !== episode.id || !player.playback.isPlaying)
      ) {
        void player.playEpisode(episode)
      }
    }

    requestAnimationFrame(settlePlayer)
  }

  const openCurrentPlayer = () => {
    if (!player.currentEpisode) return
    setClosingPlayer(false)
    setSuppressCardAnimations(false)
    closingPlayerRef.current = false
    if (view !== 'player') returnViewRef.current = view
    openPlayer(
      player.currentEpisode,
      false,
      document.querySelector<HTMLElement>('.mini-player__cover') ?? undefined,
    )
  }

  const removeFromQueue = (id: string) => {
    setQueue((current) => current.filter((item) => item.id !== id))
  }

  const playQueueHead = () => {
    const currentQueue = queueRef.current
    const nextEpisode =
      queueModeRef.current === 'shuffle'
        ? currentQueue[Math.floor(Math.random() * currentQueue.length)]
        : currentQueue[0]
    if (!nextEpisode) return
    if (
      player.currentEpisode?.id === nextEpisode.id &&
      player.playback.isPlaying
    ) {
      return
    }
    void player.playEpisode(nextEpisode)
  }

  const toggleQueueMode = () => {
    setQueueMode((current) => {
      const next = current === 'sequential' ? 'shuffle' : 'sequential'
      localStorage.setItem(QUEUE_MODE_KEY, next)
      return next
    })
  }

  const addToQueue = (episode: Episode, source?: HTMLElement) => {
    const sourceCover = source?.matches('.cover-art')
      ? source
      : source?.querySelector<HTMLElement>('.cover-art')
    let added = false

    flushSync(() => {
      setQueue((current) => {
        if (current.some((item) => item.id === episode.id)) return current
        added = true
        return [...current, episode]
      })
    })
    if (!added || !sourceCover) return

    const sourceBounds = sourceCover.getBoundingClientRect()
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        '.mini-player__cover .cover-art',
      )
      if (!target) return
      const targetBounds = target.getBoundingClientRect()
      const clone = sourceCover.cloneNode(true) as HTMLElement
      clone.classList.add('queue-fly-clone')
      clone.style.position = 'fixed'
      clone.style.left = `${targetBounds.left}px`
      clone.style.top = `${targetBounds.top}px`
      clone.style.width = `${targetBounds.width}px`
      clone.style.height = `${targetBounds.height}px`
      clone.style.margin = '0'
      clone.style.zIndex = '9998'
      clone.style.pointerEvents = 'none'
      clone.style.borderRadius = getComputedStyle(sourceCover).borderRadius
      const offsetX = sourceBounds.left - targetBounds.left
      const offsetY = sourceBounds.top - targetBounds.top
      const scaleX = sourceBounds.width / targetBounds.width
      const scaleY = sourceBounds.height / targetBounds.height
      clone.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${scaleX}, ${scaleY})`
      document.body.appendChild(clone)

      const animation = clone.animate(
        [
          {
            transform: `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${scaleX}, ${scaleY})`,
            opacity: 1,
          },
          {
            transform: 'translate3d(0, 0, 0) scale(1, 1)',
            opacity: 0.88,
          },
        ],
        {
          duration: 460,
          easing: 'cubic-bezier(0.2, 0.88, 0.22, 1)',
          fill: 'forwards',
        },
      )
      void animation.finished.finally(() => {
        clone.remove()
      })
    })
  }

  const setSleepTimer = async (minutes: number | null) => {
    if (minutes === null) {
      setSleepTimerEndsAt(null)
      setSleepTimerRemainingMs(0)
      setSleepTimerMinutes(null)
      if (Capacitor.isNativePlatform()) {
        await NativePlayer.cancelSleepTimer()
      }
      return
    }

    const durationMs = minutes * 60_000
    setSleepTimerEndsAt(Date.now() + durationMs)
    setSleepTimerRemainingMs(durationMs)
    setSleepTimerMinutes(minutes)

    if (Capacitor.isNativePlatform()) {
      const state = await NativePlayer.setSleepTimer({ minutes })
      setSleepTimerEndsAt(Date.now() + state.remainingMs)
      setSleepTimerRemainingMs(state.remainingMs)
    }
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return
    const target = event.target as HTMLElement
    if (
      target.closest(
        'a, input, [role="slider"], [data-no-swipe], [data-no-open]',
      )
    ) {
      gestureRef.current = null
      return
    }
    gestureRef.current = { x: event.clientX, y: event.clientY }
  }

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return
    finishSwipe(gestureRef.current, event.clientX, event.clientY)
    gestureRef.current = null
  }

  const finishSwipe = (start: GestureStart | null, endX: number, endY: number) => {
    if (!start) return
    const dx = endX - start.x
    const dy = endY - start.y
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.35) return

    if (view === 'home' && dx < 0) {
      suppressClickRef.current = true
      openPlaylist()
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 350)
      return
    }
    if (view === 'playlist' && dx > 0) {
      suppressClickRef.current = true
      leavePlaylist()
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 350)
    }
  }

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (target.closest('[role="slider"], [data-no-swipe], [data-no-open]')) {
      touchGestureRef.current = null
      return
    }
    const touch = event.touches[0]
    touchGestureRef.current = { x: touch.clientX, y: touch.clientY }
  }

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const touch = event.changedTouches[0]
    finishSwipe(touchGestureRef.current, touch.clientX, touch.clientY)
    touchGestureRef.current = null
  }

  const playerEpisode = selectedEpisode ?? player.currentEpisode ?? episodes[0]
  const playerPlayback =
    playerEpisode && player.currentEpisode?.id !== playerEpisode.id
      ? {
          episodeId: playerEpisode.id,
          isPlaying: false,
          ended: false,
          position: readEpisodeProgress(playerEpisode.id),
          duration: playerEpisode.duration,
          error: null,
        }
      : player.playback

  return (
    <div
      className={`app-shell app-shell--${view} ${initialEntrance ? 'initial-entrance' : ''} ${closingPlayer ? 'is-player-closing' : ''} ${openingPlaylist ? 'is-playlist-opening' : ''} ${closingPlaylist ? 'is-playlist-closing' : ''} ${suppressCardAnimations ? 'suppress-card-animations' : ''}`.trim()}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        gestureRef.current = null
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        touchGestureRef.current = null
      }}
      onClickCapture={(event) => {
        if (!suppressClickRef.current) return
        suppressClickRef.current = false
        event.preventDefault()
        event.stopPropagation()
      }}
    >
      <div className="screen-stage">
        {view === 'home' && (
          <HomeScreen
            episodes={episodes}
            currentEpisode={player.currentEpisode}
            playback={player.playback}
            offline={offline}
            onOpenPlaylist={openPlaylist}
            onOpenPlayer={(episode, source) => openPlayer(episode, false, source)}
            onToggleEpisode={(episode) => void player.playEpisode(episode)}
            onAddToQueue={addToQueue}
          />
        )}

        {view === 'playlist' && (
          <>
            {(openingPlaylist || closingPlaylist) && (
              <div className="screen-underlay" aria-hidden="true">
                <HomeScreen
                  episodes={episodes}
                  currentEpisode={player.currentEpisode}
                  playback={player.playback}
                  offline={offline}
                  onOpenPlaylist={() => undefined}
                  onOpenPlayer={() => undefined}
                  onToggleEpisode={() => undefined}
                  onAddToQueue={() => undefined}
                />
              </div>
            )}
            <PlaylistScreen
              episodes={episodes}
              currentEpisode={player.currentEpisode}
              playback={player.playback}
              onBack={leavePlaylist}
              onOpenPlayer={(episode, source) => openPlayer(episode, false, source)}
              onToggleEpisode={(episode) => void player.playEpisode(episode)}
              onAddToQueue={addToQueue}
            />
          </>
        )}

        {view === 'player' && returnViewRef.current === 'home' && (
          <div className="screen-underlay" aria-hidden="true">
            <HomeScreen
              episodes={episodes}
              currentEpisode={player.currentEpisode}
              playback={player.playback}
              offline={offline}
              onOpenPlaylist={() => undefined}
              onOpenPlayer={() => undefined}
              onToggleEpisode={() => undefined}
              onAddToQueue={() => undefined}
            />
          </div>
        )}

        {view === 'player' && returnViewRef.current === 'playlist' && (
          <div className="screen-underlay" aria-hidden="true">
            <PlaylistScreen
              episodes={episodes}
              currentEpisode={player.currentEpisode}
              playback={player.playback}
              onBack={() => undefined}
              onOpenPlayer={() => undefined}
              onToggleEpisode={() => undefined}
              onAddToQueue={() => undefined}
            />
          </div>
        )}

        {view === 'player' && playerEpisode && (
          <div className="player-layer">
            <PlayerScreen
              episode={playerEpisode}
              playback={playerPlayback}
              playbackRate={player.playbackRate}
              sleepTimerRemainingMs={sleepTimerRemainingMs}
              sleepTimerMinutes={sleepTimerMinutes}
              sleepTimerOpen={sleepTimerOpen}
              stopAfterCurrent={stopAfterCurrent}
              showDetails={!coverAnimating}
              onBack={leavePlayer}
              onToggle={() => {
                if (player.currentEpisode?.id === playerEpisode.id) {
                  void player.toggle()
                } else {
                  void player.playEpisode(playerEpisode)
                }
              }}
              onSeek={(position) => {
                void player.seek(position)
              }}
              onSeekBy={(delta) => {
                void player.seekBy(delta)
              }}
              onSpeedChange={(rate) => {
                void player.setPlaybackRate(rate)
              }}
              onOpenSleepTimer={() => setSleepTimerOpen(true)}
              onCloseSleepTimer={() => setSleepTimerOpen(false)}
              onSetSleepTimer={(minutes) => {
                void setSleepTimer(minutes)
              }}
              onSetStopAfterCurrent={setStopAfterCurrent}
            />
          </div>
        )}
      </div>

      {view !== 'player' && (player.currentEpisode || queue.length > 0) && (
        <MiniPlayer
          episode={player.currentEpisode}
          playback={player.playback}
          queue={queue}
          queueMode={queueMode}
          onToggle={() => {
            if (player.currentEpisode) void player.toggle()
            else playQueueHead()
          }}
          onOpen={() => {
            if (player.currentEpisode) {
              openCurrentPlayer()
            } else if (queue[0]) {
              openPlayer(
                queue[0],
                false,
                document.querySelector<HTMLElement>('.mini-player__cover') ??
                  undefined,
              )
            }
          }}
          onToggleQueueMode={toggleQueueMode}
          onRemoveFromQueue={removeFromQueue}
        />
      )}

      {appUpdate && (
        <UpdatePrompt
          update={appUpdate}
          onDismiss={() => {
            dismissedUpdateRef.current = appUpdate.latestVersion
            setAppUpdate(null)
          }}
          onDownloadedLater={() => {
            setReadyUpdate(appUpdate)
            setAppUpdate(null)
          }}
        />
      )}

      {readyUpdate && !appUpdate && (
        <button
          className="update-ready-chip"
          onClick={() => setAppUpdate(readyUpdate)}
        >
          <span>更新已下载</span>
          <strong>去安装</strong>
        </button>
      )}
    </div>
  )
}
