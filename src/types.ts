export type FeedKind = 'book' | 'news'
export type QueueMode = 'sequential' | 'shuffle'

export interface BookMetadata {
  slug?: string
  title?: string
  titleZh?: string
  author?: string
  translator?: string
  publisher?: string
  publicationDate?: string
  isbn13?: string
  pageCount?: number
  language?: string
  descriptionZh?: string
  coverAttribution?: string
}

export interface Episode {
  id: string
  title: string
  description: string
  audioUrl: string
  duration: number
  publishedAt: string
  kind: FeedKind
  coverUrl: string
  bookCoverUrl?: string
  bookMetadata?: BookMetadata
  subtitleVttUrl?: string
  subtitleSrtUrl?: string
}

export interface PlaybackState {
  episodeId: string | null
  isPlaying: boolean
  ended: boolean
  position: number
  duration: number
  error: string | null
}

export interface NativePlaybackEvent extends PlaybackState {}
