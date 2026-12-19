export interface SubtitleCue {
  start: number
  end: number
  text: string
}

const subtitleCache = new Map<string, SubtitleCue[]>()

function parseTimestamp(value: string): number {
  const parts = value.trim().replace(',', '.').split(':').map(Number)
  if (parts.some((part) => !Number.isFinite(part))) return 0
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2]
  }
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  return 0
}

function cleanCueText(lines: string[]): string {
  return lines
    .join('\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim()
}

export function parseSubtitle(content: string): SubtitleCue[] {
  const blocks = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)

  const cues: SubtitleCue[] = []
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    if (
      lines.length === 0 ||
      lines[0].startsWith('WEBVTT') ||
      lines[0].startsWith('NOTE') ||
      lines[0].startsWith('STYLE') ||
      lines[0].startsWith('REGION')
    ) {
      continue
    }

    const timingIndex = lines.findIndex((line) => line.includes('-->'))
    if (timingIndex < 0) continue
    const [startRaw, endRaw] = lines[timingIndex].split('-->')
    const start = parseTimestamp(startRaw)
    const end = parseTimestamp((endRaw ?? '').trim().split(/\s+/)[0] ?? '')
    const text = cleanCueText(lines.slice(timingIndex + 1))
    if (!text || end <= start) continue
    cues.push({ start, end, text })
  }

  return cues.sort((a, b) => a.start - b.start)
}

export async function fetchSubtitles(
  url: string,
  signal?: AbortSignal,
): Promise<SubtitleCue[]> {
  const cached = subtitleCache.get(url)
  if (cached) return cached

  const response = await fetch(url, {
    cache: 'force-cache',
    signal,
    headers: { Accept: 'text/vtt, application/x-subrip, text/plain' },
  })
  if (!response.ok) throw new Error(`Subtitle request failed: ${response.status}`)
  const cues = parseSubtitle(await response.text())
  subtitleCache.set(url, cues)
  return cues
}

export function findActiveCueIndex(
  cues: SubtitleCue[],
  position: number,
): number {
  let low = 0
  let high = cues.length - 1
  let candidate = -1

  while (low <= high) {
    const middle = Math.floor((low + high) / 2)
    if (cues[middle].start <= position) {
      candidate = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }

  return candidate >= 0 && position < cues[candidate].end ? candidate : -1
}
