import { Capacitor } from '@capacitor/core'
import { useEffect, useRef, useState } from 'react'
import { NativePlayer } from '../services/nativePlayer'

const IDLE_LEVELS = [0.2, 0.46, 0.28]

function shapeLevels(levels: number[], step: number) {
  return levels.slice(0, 3).map((level, index) => {
    const clamped = Math.max(
      0,
      Math.min(1, Number.isFinite(level) ? level : 0.08),
    )
    const phase = (Math.sin(step * 0.92 + index * 2.13) + 1) / 2
    const shaped = clamped * (0.68 + phase * 0.32)
    return 0.62 + shaped * 0.38
  })
}

declare global {
  interface Window {
    __caiguaAudioContext?: AudioContext
    __caiguaAnalyser?: AnalyserNode
  }
}

function setupWebAnalyser(): AnalyserNode | null {
  const audio = window.__caiguaAudio
  if (!audio) return null

  if (window.__caiguaAnalyser) return window.__caiguaAnalyser

  try {
    const AudioContextClass =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!AudioContextClass) return null

    const context = new AudioContextClass()
    const source = context.createMediaElementSource(audio)
    const analyser = context.createAnalyser()
    analyser.fftSize = 256
    analyser.smoothingTimeConstant = 0.2
    source.connect(analyser)
    analyser.connect(context.destination)
    window.__caiguaAudioContext = context
    window.__caiguaAnalyser = analyser
    return analyser
  } catch {
    return null
  }
}

export function useAudioLevels(playing: boolean) {
  const [levels, setLevels] = useState(IDLE_LEVELS)
  const animationStepRef = useRef(0)
  const native = Capacitor.isNativePlatform()

  useEffect(() => {
    if (!playing) {
      setLevels(IDLE_LEVELS)
      return
    }

    let cancelled = false
    let timer: number | undefined

    if (native) {
      const syncLevels = () => {
        void NativePlayer.getLevels()
          .then((result) => {
            if (!cancelled && result.levels?.length) {
              animationStepRef.current += 1
              setLevels(
                shapeLevels(result.levels, animationStepRef.current),
              )
            }
          })
          .catch(() => {
            // Keep the last frame if the visualizer is temporarily unavailable.
          })
      }
      syncLevels()
      timer = window.setInterval(syncLevels, 50)
      return () => {
        cancelled = true
        if (timer) window.clearInterval(timer)
      }
    }

    const analyser = setupWebAnalyser()
    if (!analyser) return
    const context = window.__caiguaAudioContext
    if (context?.state === 'suspended') void context.resume()

    const frequencyData = new Uint8Array(analyser.frequencyBinCount)
    timer = window.setInterval(() => {
      analyser.getByteFrequencyData(frequencyData)
      const bandSize = Math.floor(frequencyData.length / IDLE_LEVELS.length)
      const next = IDLE_LEVELS.map((_, bandIndex) => {
        const start = bandIndex * bandSize
        const end = bandIndex === IDLE_LEVELS.length - 1
          ? frequencyData.length
          : start + bandSize
        let sum = 0
        for (let index = start; index < end; index += 1) {
          sum += frequencyData[index]
        }
        const average = end > start ? sum / (end - start) : 0
        return Math.max(0.08, Math.min(1, Math.pow(average / 145, 0.62)))
      })
      if (!cancelled) {
        animationStepRef.current += 1
        setLevels(shapeLevels(next, animationStepRef.current))
      }
    }, 45)

    return () => {
      cancelled = true
      if (timer) window.clearInterval(timer)
    }
  }, [native, playing])

  return levels
}
