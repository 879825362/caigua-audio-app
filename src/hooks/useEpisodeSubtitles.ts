import { useEffect, useState } from 'react'
import type { Episode } from '../types'
import {
  fetchSubtitles,
  type SubtitleCue,
} from '../services/subtitles'

export type SubtitleStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'missing'
  | 'error'

export function useEpisodeSubtitles(episode: Episode) {
  const [cues, setCues] = useState<SubtitleCue[]>([])
  const [status, setStatus] = useState<SubtitleStatus>('idle')

  useEffect(() => {
    const url = episode.subtitleVttUrl ?? episode.subtitleSrtUrl
    if (!url) {
      setCues([])
      setStatus('missing')
      return
    }

    const controller = new AbortController()
    setCues([])
    setStatus('loading')
    void fetchSubtitles(url, controller.signal)
      .then((nextCues) => {
        if (controller.signal.aborted) return
        setCues(nextCues)
        setStatus(nextCues.length > 0 ? 'ready' : 'missing')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        console.warn('Unable to load subtitles', error)
        setCues([])
        setStatus('error')
      })

    return () => controller.abort()
  }, [
    episode.id,
    episode.subtitleSrtUrl,
    episode.subtitleVttUrl,
  ])

  return { cues, status }
}
