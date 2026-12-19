import type { CSSProperties } from 'react'
import type { Episode } from '../types'

interface CoverArtProps {
  episode: Episode
  variant?: 'featured' | 'card' | 'player' | 'mini'
}

function bookName(title: string) {
  return title.match(/《([^》]+)》/)?.[1] ?? title.split('｜')[0]
}

function newsDate(episode: Episode) {
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
  })
    .format(new Date(episode.publishedAt))
    .replace('/', '.')
}

const BOOK_PALETTES = [
  { base: '#853247', deep: '#c44a63', glow: '#e9a0ae' },
  { base: '#87452a', deep: '#cc6939', glow: '#e7ad82' },
  { base: '#725a1d', deep: '#a98825', glow: '#dbc06b' },
  { base: '#2f6140', deep: '#4a9468', glow: '#8bc6a1' },
  { base: '#23665d', deep: '#369b8e', glow: '#8bd1c8' },
  { base: '#285a70', deep: '#3f86ad', glow: '#94c2d7' },
  { base: '#385585', deep: '#5379c9', glow: '#a3b9e5' },
  { base: '#4c4a7e', deep: '#6e69c7', glow: '#b0addd' },
  { base: '#654277', deep: '#9167b9', glow: '#c7a8dc' },
  { base: '#7a3d5b', deep: '#b75b8d', glow: '#dda0bc' },
]

function hashEpisode(id: string) {
  let hash = 0
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0
  }
  return hash
}

function paletteForEpisode(id: string) {
  const hash = hashEpisode(id)
  return BOOK_PALETTES[hash % BOOK_PALETTES.length]
}

export function bookCoverColor(episode: Episode) {
  return episode.kind === 'book'
    ? paletteForEpisode(episode.id).deep
    : '#161616'
}

export function CoverArt({ episode, variant = 'card' }: CoverArtProps) {
  const isBook = episode.kind === 'book'
  const name = isBook ? bookName(episode.title) : 'NEWS'
  const palette = isBook ? paletteForEpisode(episode.id) : null
  const isScienceMonthly =
    isBook && name.includes('科学') && /前沿|月刊/.test(name)
  const sciencePeriod = name.match(/(\d{4})年(\d{1,2})月/)
  const displayName = isScienceMonthly
    ? (name.match(/科学(?:前沿|月刊)/)?.[0] ?? name)
    : name
  const characters = Array.from(displayName)
  const longTitle =
    isBook &&
    characters.length >= 8 &&
    characters.some((character) => /[\u3400-\u9fff]/.test(character))

  return (
    <div
      className={`cover-art cover-art--${variant} cover-art--${episode.kind} ${isBook && episode.bookCoverUrl ? 'cover-art--book-cover' : ''} ${isScienceMonthly ? 'cover-art--news-style' : ''} ${longTitle ? 'cover-art--long-title' : ''}`.trim()}
      style={
        palette
          ? ({
              '--book-base': palette.base,
              '--book-deep': palette.deep,
              '--book-glow': palette.glow,
            } as CSSProperties)
          : undefined
      }
    >
      <span className="cover-grid" aria-hidden="true" />
      {isBook && episode.bookCoverUrl && (
        <span className="cover-book-frame">
          <img
            src={episode.bookCoverUrl}
            alt=""
            loading={
              variant === 'featured' || variant === 'player' ? 'eager' : 'lazy'
            }
            decoding="async"
          />
        </span>
      )}
      <span className="cover-orbit" aria-hidden="true" />
      <div className="cover-copy">
        {isScienceMonthly && sciencePeriod && (
          <em className="cover-month">{Number(sciencePeriod[2])}月</em>
        )}
        <small>
          {isScienceMonthly
            ? `SCIENCE / ${sciencePeriod ? `${sciencePeriod[1]}.${sciencePeriod[2].padStart(2, '0')}` : 'MONTHLY'}`
            : isBook
              ? 'BOOK 001 / WEEKLY'
              : `NEWS / ${newsDate(episode)}`}
        </small>
        <strong>{isBook ? displayName : 'HOT\nNEWS'}</strong>
        <span>
          {isScienceMonthly
            ? 'CAIGUA SCIENCE'
            : isBook
              ? 'CAIGUA READING'
              : 'CAIGUA DAILY'}
        </span>
      </div>
    </div>
  )
}
