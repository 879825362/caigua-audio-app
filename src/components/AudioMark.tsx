import type { CSSProperties } from 'react'
import { useAudioLevels } from '../hooks/useAudioLevels'

interface AudioMarkProps {
  playing: boolean
}

export function AudioMark({ playing }: AudioMarkProps) {
  const levels = useAudioLevels(playing)

  return (
    <span
      className={`audio-mark ${playing ? 'is-playing' : ''}`}
      aria-label={playing ? '正在播放' : '已暂停'}
      role="img"
    >
      {levels.slice(0, 3).map((level, index) => (
        <i
          key={index}
          style={{ '--level': Math.max(0.62, Math.min(1, level)) } as CSSProperties}
        />
      ))}
    </span>
  )
}
