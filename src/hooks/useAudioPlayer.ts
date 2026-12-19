import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NativePlayer, type NativeLoadOptions } from '../services/nativePlayer'
import type { Episode, NativePlaybackEvent, PlaybackState } from '../types'

const PROGRESS_PREFIX = 'caigua.progress.v1.'
const initialPlayback: PlaybackState = {
  episodeId: null,
  isPlaying: false,
  ended: false,
  position: 0,
  duration: 0,
  error: null,
}

function progressKey(id: string) {
  return `${PROGRESS_PREFIX}${id}`
}

export function readEpisodeProgress(id: string): number {
  const stored = Number(localStorage.getItem(progressKey(id)))
  return Number.isFinite(stored) && stored > 0 ? stored : 0
}

function saveEpisodeProgress(id: string, position: number, duration: number) {
  if (!duration || position >= duration - 3) {
    localStorage.removeItem(progressKey(id))
    return
  }
  localStorage.setItem(progressKey(id), String(position))
}

declare global {
  interface Window {
    __caiguaAudio?: HTMLAudioElement
  }
}

function getBrowserAudio(): HTMLAudioElement {
  if (window.__caiguaAudio) return window.__caiguaAudio
  const element = new Audio()
  element.crossOrigin = 'anonymous'
  element.preload = 'metadata'
  window.__caiguaAudio = element
  return element
}

interface AudioFadeState {
  frame: number
  resolve: () => void
}

const audioFadeStates = new WeakMap<HTMLAudioElement, AudioFadeState>()

function cancelAudioFade(audio: HTMLAudioElement) {
  const state = audioFadeStates.get(audio)
  if (!state) return
  cancelAnimationFrame(state.frame)
  state.resolve()
  audioFadeStates.delete(audio)
}

function fadeAudioVolume(
  audio: HTMLAudioElement,
  targetVolume: number,
  durationMs = 350,
): Promise<void> {
  cancelAudioFade(audio)
  const startVolume = audio.volume
  const startedAt = performance.now()

  return new Promise((resolve) => {
    const state: AudioFadeState = {
      frame: 0,
      resolve,
    }
    audioFadeStates.set(audio, state)

    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / durationMs)
      const eased = 1 - Math.pow(1 - progress, 3)
      audio.volume = Math.max(
        0,
        Math.min(1, startVolume + (targetVolume - startVolume) * eased),
      )
      if (progress < 1) {
        state.frame = requestAnimationFrame(step)
      } else {
        audio.volume = targetVolume
        audioFadeStates.delete(audio)
        resolve()
      }
    }

    state.frame = requestAnimationFrame(step)
  })
}

export function useAudioPlayer() {
  const native = Capacitor.isNativePlatform()
  const [currentEpisode, setCurrentEpisode] = useState<Episode | null>(null)
  const [playback, setPlayback] = useState<PlaybackState>(initialPlayback)
  const [playbackRate, setPlaybackRateState] = useState(1)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const currentRef = useRef<Episode | null>(null)
  const lastSavedAtRef = useRef(0)
  const playRequestRef = useRef(0)

  const audio = useMemo(() => {
    if (native || typeof Audio === 'undefined') return null
    return getBrowserAudio()
  }, [native])

  useEffect(() => {
    currentRef.current = currentEpisode
  }, [currentEpisode])

  useEffect(() => {
    if (audio) audioRef.current = audio
  }, [audio])

  useEffect(() => {
    if (native) {
      let disposed = false
      let listener: Awaited<ReturnType<typeof NativePlayer.addListener>> | undefined
      let syncTimer: number | undefined

      const applyNativeState = (event: NativePlaybackEvent) => {
        if (disposed) return
        const episode = currentRef.current
        setPlayback({
          episodeId: event.episodeId,
          isPlaying: event.isPlaying,
          ended: Boolean(event.ended),
          position: event.position,
          duration: event.duration || episode?.duration || 0,
          error: event.error ?? null,
        })
        if (episode) {
          saveEpisodeProgress(
            episode.id,
            event.position,
            event.duration || episode.duration,
          )
        }
      }

      void NativePlayer.addListener('stateChange', applyNativeState).then((handle) => {
        listener = handle
      })
      syncTimer = window.setInterval(() => {
        void NativePlayer.getState()
          .then((state) => {
            if (!disposed) applyNativeState(state)
          })
          .catch(() => {
            // The controller may briefly disconnect while the activity is rebuilding.
          })
      }, 250)

      return () => {
        disposed = true
        if (syncTimer) window.clearInterval(syncTimer)
        void listener?.remove()
      }
    }

    const element = audioRef.current
    if (!element) return

    const update = () => {
      const episode = currentRef.current
      if (!episode) return
      const duration = Number.isFinite(element.duration)
        ? element.duration
        : episode.duration
      const next = {
        episodeId: episode.id,
        isPlaying: !element.paused && !element.ended,
        ended: false,
        position: element.currentTime,
        duration,
        error: null,
      }
      setPlayback(next)

      if (Date.now() - lastSavedAtRef.current > 4_000) {
        lastSavedAtRef.current = Date.now()
        saveEpisodeProgress(episode.id, next.position, next.duration)
      }
    }

    const handleEnded = () => {
      const episode = currentRef.current
      if (episode) saveEpisodeProgress(episode.id, episode.duration, episode.duration)
      setPlayback((state) => ({
        ...state,
        isPlaying: false,
        ended: true,
        position: 0,
        error: null,
      }))
    }

    const handleError = () => {
      setPlayback((state) => ({
        ...state,
        isPlaying: false,
        error: '音频加载失败，请检查网络后点击播放重试',
      }))
    }

    element.addEventListener('timeupdate', update)
    element.addEventListener('durationchange', update)
    element.addEventListener('play', update)
    element.addEventListener('pause', update)
    element.addEventListener('ended', handleEnded)
    element.addEventListener('error', handleError)

    return () => {
      element.removeEventListener('timeupdate', update)
      element.removeEventListener('durationchange', update)
      element.removeEventListener('play', update)
      element.removeEventListener('pause', update)
      element.removeEventListener('ended', handleEnded)
      element.removeEventListener('error', handleError)
    }
  }, [audio, native])

  useEffect(() => {
    if (!audio) return
    return () => {
      cancelAudioFade(audio)
      audio.pause()
    }
  }, [audio])

  const loadEpisode = useCallback(
    async (episode: Episode, autoplay = false) => {
      const startingAt = readEpisodeProgress(episode.id)
      const requestId = playRequestRef.current + 1
      playRequestRef.current = requestId

      const previousEpisode = currentRef.current
      if (previousEpisode?.id !== episode.id) {
        if (native) {
          await NativePlayer.pause()
        } else if (audio && !audio.paused) {
          await fadeAudioVolume(audio, 0, 300)
          audio.pause()
        }
        if (playRequestRef.current !== requestId) return
      }

      setCurrentEpisode(episode)
      currentRef.current = episode

      if (native) {
        const payload: NativeLoadOptions = {
          id: episode.id,
          title: episode.title,
          artist: episode.kind === 'book' ? '菜瓜读书' : '菜瓜热点新闻',
          audioUrl: episode.audioUrl,
          artworkUrl: episode.coverUrl,
          duration: episode.duration,
          position: startingAt,
        }
        await NativePlayer.loadItem(payload)
        await NativePlayer.setSpeed({ speed: playbackRate })
        if (playRequestRef.current !== requestId) return
        setPlayback({
          episodeId: episode.id,
          isPlaying: false,
          ended: false,
          position: startingAt,
          duration: episode.duration,
          error: null,
        })
        if (autoplay) {
          await NativePlayer.play()
        } else {
          await NativePlayer.pause()
          for (const delay of [800, 2_500]) {
            window.setTimeout(() => {
              if (playRequestRef.current === requestId) {
                void NativePlayer.pause()
              }
            }, delay)
          }
        }
        return
      }

      if (!audio) return
      cancelAudioFade(audio)
      audio.pause()
      audio.currentTime = 0
      audio.removeAttribute('src')
      audio.load()
      audio.src = episode.audioUrl
      audio.playbackRate = playbackRate
      audio.volume = autoplay ? 0 : 1
      if (startingAt > 0) {
        audio.addEventListener(
          'loadedmetadata',
          () => {
            audio.currentTime = Math.min(startingAt, audio.duration || startingAt)
          },
          { once: true },
        )
      }
      setPlayback({
        episodeId: episode.id,
        isPlaying: false,
        ended: false,
        position: startingAt,
        duration: episode.duration,
        error: null,
      })
      if (autoplay) {
        try {
          await audio.play()
          await fadeAudioVolume(audio, 1)
        } catch (error) {
          audio.volume = 1
          if (
            playRequestRef.current === requestId &&
            !(error instanceof DOMException && error.name === 'AbortError')
          ) {
            throw error
          }
        }
      } else {
        audio.pause()
        for (const delay of [800, 2_500]) {
          window.setTimeout(() => {
            if (playRequestRef.current === requestId) audio.pause()
          }, delay)
        }
      }
    },
    [audio, native, playbackRate],
  )

  const playEpisode = useCallback(
    async (episode: Episode) => {
      setPlayback((state) => ({ ...state, error: null }))
      try {
        if (currentRef.current?.id !== episode.id) {
          await loadEpisode(episode, true)
          return
        }
        playRequestRef.current += 1
        if (native) {
          await NativePlayer.setSpeed({ speed: playbackRate })
          if (playback.isPlaying) await NativePlayer.pause()
          else await NativePlayer.play()
        } else if (audio) {
          audio.playbackRate = playbackRate
          if (playback.isPlaying) {
            await fadeAudioVolume(audio, 0)
            audio.pause()
            audio.volume = 1
          } else {
            audio.volume = 0
            await audio.play()
            await fadeAudioVolume(audio, 1)
          }
        }
      } catch (error) {
        if (audio) audio.volume = 1
        setPlayback((state) => ({
          ...state,
          isPlaying: false,
          error:
            error instanceof Error && error.message
              ? error.message
              : '播放服务暂时不可用，请点击播放重试',
        }))
      }
    },
    [audio, loadEpisode, native, playback.isPlaying, playbackRate],
  )

  const toggle = useCallback(async () => {
    if (!currentRef.current) return
    await playEpisode(currentRef.current)
  }, [playEpisode])

  const pause = useCallback(async () => {
    if (!currentRef.current) return
    playRequestRef.current += 1
    if (native) {
      await NativePlayer.pause()
    } else if (audio && !audio.paused) {
      await fadeAudioVolume(audio, 0)
      audio.pause()
      audio.volume = 1
    }
  }, [audio, native])

  const syncEpisodeMetadata = useCallback((episode: Episode) => {
    if (currentRef.current?.id !== episode.id) return
    currentRef.current = episode
    setCurrentEpisode(episode)
  }, [])

  const seek = useCallback(
    async (position: number) => {
      const episode = currentRef.current
      if (!episode) return
      const bounded = Math.max(0, Math.min(episode.duration, position))
      setPlayback((state) => ({
        ...state,
        ended: false,
        position: bounded,
      }))
      saveEpisodeProgress(episode.id, bounded, episode.duration)

      if (native) await NativePlayer.seek({ position: bounded })
      else if (audio) audio.currentTime = bounded
    },
    [audio, native],
  )

  const setPlaybackRate = useCallback(
    async (rate: number) => {
      const bounded = Math.max(0.5, Math.min(3, rate))
      setPlaybackRateState(bounded)
      if (native) {
        await NativePlayer.setSpeed({ speed: bounded })
      } else if (audio) {
        audio.playbackRate = bounded
      }
    },
    [audio, native],
  )

  return {
    currentEpisode,
    playback,
    playbackRate,
    loadEpisode,
    playEpisode,
    toggle,
    pause,
    syncEpisodeMetadata,
    seek,
    setPlaybackRate,
    seekBy: (delta: number) => seek(playback.position + delta),
    isNative: native,
  }
}
