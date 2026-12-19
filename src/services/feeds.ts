import { FALLBACK_EPISODES } from '../data/fallback'
import type { BookMetadata, Episode, FeedKind } from '../types'

interface RawEpisode {
  id: string
  title: string
  description: string
  audio_path: string
  duration_seconds: number
  published_at: string
  subtitle_vtt_path?: string
  subtitle_srt_path?: string
}

interface RawBookMetadata {
  slug?: string
  title?: string
  title_zh: string
  author?: string
  description_zh?: string
  cover_url?: string
  detail_url?: string
  episode_slug?: string
}

interface RawBookDetail extends RawBookMetadata {
  translator?: string | null
  publisher?: string | null
  publication_date?: string | null
  isbn13?: string | null
  page_count?: number | null
  language?: string | null
  cover_attribution?: string | null
}

interface LoadedBook {
  index: RawBookMetadata
  detail: RawBookDetail | null
}

interface FeedConfig {
  kind: FeedKind
  endpoint: string
  baseUrl: string
  coverUrl: string
}

const FEEDS: FeedConfig[] = [
  {
    kind: 'book',
    endpoint: 'https://879825362.github.io/caigua-book-podcast/episodes.json',
    baseUrl: 'https://879825362.github.io/caigua-book-podcast/',
    coverUrl: 'https://879825362.github.io/caigua-book-podcast/cover.jpg',
  },
  {
    kind: 'news',
    endpoint: 'https://879825362.github.io/caigua-podcast/episodes.json',
    baseUrl: 'https://879825362.github.io/caigua-podcast/',
    coverUrl: 'https://879825362.github.io/caigua-podcast/cover.jpg',
  },
]

const CACHE_KEY = 'caigua.feed.v5'
const CACHE_TTL = 10 * 60 * 1000
const BOOK_INDEX_ENDPOINT =
  'https://879825362.github.io/caigua-book-podcast/books/index.json'

interface FeedCache {
  savedAt: number
  episodes: Episode[]
}

function normalizeEpisode(raw: RawEpisode, feed: FeedConfig): Episode {
  return {
    id: raw.id,
    title: raw.title,
    description: raw.description,
    audioUrl: new URL(raw.audio_path, feed.baseUrl).href,
    duration: raw.duration_seconds,
    publishedAt: raw.published_at,
    kind: feed.kind,
    coverUrl: feed.coverUrl,
    subtitleVttUrl: raw.subtitle_vtt_path
      ? new URL(raw.subtitle_vtt_path, feed.baseUrl).href
      : undefined,
    subtitleSrtUrl: raw.subtitle_srt_path
      ? new URL(raw.subtitle_srt_path, feed.baseUrl).href
      : undefined,
  }
}

function readCache(allowExpired = false): Episode[] | null {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as FeedCache | null
    if (
      !cached ||
      (!allowExpired && Date.now() - cached.savedAt > CACHE_TTL)
    ) {
      return null
    }
    return cached.episodes
  } catch {
    return null
  }
}

function writeCache(episodes: Episode[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), episodes }))
  } catch {
    // A full or disabled storage area should not block the app.
  }
}

function optionalText(value: string | null | undefined) {
  const text = value?.trim()
  return text ? text : undefined
}

function bookMetadataFrom(book: LoadedBook): BookMetadata {
  const detail = book.detail
  return {
    slug: optionalText(detail?.slug) ?? optionalText(book.index.slug),
    title: optionalText(detail?.title) ?? optionalText(book.index.title),
    titleZh: optionalText(detail?.title_zh) ?? optionalText(book.index.title_zh),
    author: optionalText(detail?.author) ?? optionalText(book.index.author),
    translator: optionalText(detail?.translator),
    publisher: optionalText(detail?.publisher),
    publicationDate: optionalText(detail?.publication_date),
    isbn13: optionalText(detail?.isbn13),
    pageCount:
      typeof detail?.page_count === 'number' ? detail.page_count : undefined,
    language: optionalText(detail?.language),
    descriptionZh:
      optionalText(detail?.description_zh) ??
      optionalText(book.index.description_zh),
    coverAttribution: optionalText(detail?.cover_attribution),
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 30_000)
  const separator = url.includes('?') ? '&' : '?'
  const requestUrl = `${url}${separator}refresh=${Date.now()}`

  try {
    const response = await fetch(requestUrl, {
      cache: 'no-cache',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`Feed request failed: ${response.status}`)
    return (await response.json()) as T
  } finally {
    window.clearTimeout(timeout)
  }
}

export async function loadEpisodes(): Promise<{ episodes: Episode[]; offline: boolean }> {
  const cached = readCache()
  const previousEpisodes = cached ?? readCache(true) ?? FALLBACK_EPISODES

  try {
    const [feedResults, bookIndex] = await Promise.all([
      Promise.allSettled(
        FEEDS.map(async (feed) => {
          const rows = await fetchJson<RawEpisode[]>(feed.endpoint)
          return {
            kind: feed.kind,
            episodes: rows.map((row) => normalizeEpisode(row, feed)),
          }
        }),
      ),
      fetchJson<RawBookMetadata[]>(BOOK_INDEX_ENDPOINT).catch(() => []),
    ])
    const successfulFeeds = feedResults.flatMap((result) =>
      result.status === 'fulfilled' ? [result.value] : [],
    )
    if (successfulFeeds.length === 0) throw new Error('All feeds failed')

    const mergedFeeds = FEEDS.flatMap((feed) => {
      const fresh = successfulFeeds.find((item) => item.kind === feed.kind)
      if (fresh) return fresh.episodes
      return previousEpisodes.filter((episode) => episode.kind === feed.kind)
    })
    const books = await Promise.all(
      bookIndex.map(async (book): Promise<LoadedBook> => {
        if (!book.detail_url) return { index: book, detail: null }
        const detailUrl = new URL(book.detail_url, FEEDS[0].baseUrl).href
        const detail = await fetchJson<RawBookDetail>(detailUrl).catch(
          () => null,
        )
        return { index: book, detail }
      }),
    )
    const episodes = mergedFeeds
      .map((episode) => {
        if (episode.kind !== 'book') return episode
        const book = books.find(
          (item) =>
            item.index.title_zh === episode.title ||
            Boolean(
              item.index.episode_slug &&
                episode.id.includes(item.index.episode_slug),
            ),
        )
        if (!book) return episode
        const rawCoverUrl =
          book.detail?.cover_url ?? book.index.cover_url
        return {
          ...episode,
          bookCoverUrl: rawCoverUrl
            ? new URL(rawCoverUrl, FEEDS[0].baseUrl).href
            : undefined,
          bookMetadata: bookMetadataFrom(book),
        }
      })
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    writeCache(episodes)
    return {
      episodes,
      offline: successfulFeeds.length < FEEDS.length,
    }
  } catch {
    return { episodes: previousEpisodes, offline: true }
  }
}
