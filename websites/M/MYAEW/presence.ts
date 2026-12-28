import { ActivityType, getTimestampsFromMedia, supports } from 'premid'

const presence = new Presence({
  clientId: '1587224303638810756',
})

// Set to true to show internal diagnostics in the state line.
const DEBUG = false

// The MYAEW wordmark logo (square 512x512, hosted on Imgur per the
// activity guidelines). Discord renders external image URLs used as
// activity asset keys.
const LOGO_URL = 'https://i.imgur.com/uJo1JU3.png'

// The site's backend API. Public video records are readable with the
// site's public guest token (served from the site's own site.json).
const THOR_API = 'https://thor-api.kiswe.com'

// Where the site's chapter/marker files live (plain public static files).
const MARKERS_BASE = 'https://cortex-data.kiswe.com/markers/'

interface Chapter {
  title: string
  start: number
  end?: number
  kind?: string
}

// Elapsed-time anchor, reset whenever the user navigates to a new page.
let elapsed = Math.floor(Date.now() / 1000)
let prevHref = document.location.href

// Data captured from the site's API.
let chapters: Chapter[] = []
let capturedVideoTitle: string | undefined
let domVideoTitle: string | undefined
let lastFetchedVideoId: string | undefined

// The site's public guest token, fetched lazily from its site.json.
let guestToken: string | undefined
let guestTokenFailed = false

const TITLE_KEYS = [
  'title',
  'name',
  'label',
  'video_title',
  'videoTitle',
]
const START_KEYS = [
  'action_start_media_seconds',
  'start_seconds',
  'startSeconds',
  'start_time',
  'startTime',
  'start',
]
const END_KEYS = [
  'action_end_media_seconds',
  'end_seconds',
  'endSeconds',
  'end_time',
  'endTime',
  'end',
]

function pickNumber(obj: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = obj[key]
    if (typeof value === 'number' && Number.isFinite(value))
      return value
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)))
      return Number(value)
  }

  return undefined
}

function pickString(obj: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = obj[key]
    if (typeof value === 'string' && value.trim() !== '')
      return value.trim()
    // Localized objects like { en: '...' }
    if (value && typeof value === 'object') {
      for (const nested of Object.values(value as Record<string, unknown>)) {
        if (typeof nested === 'string' && nested.trim() !== '')
          return nested.trim()
      }
    }
  }

  return undefined
}

function isChapterLike(value: unknown): boolean {
  if (!value || typeof value !== 'object')
    return false
  const obj = value as Record<string, unknown>
  return pickString(obj, TITLE_KEYS) !== undefined && pickNumber(obj, START_KEYS) !== undefined
}

function normalizeChapter(value: unknown): Chapter {
  const obj = value as Record<string, unknown>
  return {
    title: pickString(obj, TITLE_KEYS) ?? '',
    start: pickNumber(obj, START_KEYS) ?? 0,
    end: pickNumber(obj, END_KEYS),
    kind: typeof obj.kind === 'string'
      ? obj.kind
      : undefined,
  }
}

/**
 * Recursively searches a parsed JSON payload for an array of
 * chapter-like objects.
 */
function findChapterPayload(data: unknown): Chapter[] | undefined {
  const find = (value: unknown): Chapter[] | undefined => {
    if (Array.isArray(value)) {
      const chapterLike = value.filter(isChapterLike)
      if (value.length >= 3 && chapterLike.length / value.length >= 0.8)
        return chapterLike.map(normalizeChapter)

      for (const item of value) {
        const result = find(item)
        if (result)
          return result
      }

      return undefined
    }

    if (value && typeof value === 'object') {
      for (const nested of Object.values(value as Record<string, unknown>)) {
        const result = find(nested)
        if (result)
          return result
      }
    }

    return undefined
  }

  return find(data)
}

// Capture chapter data from any request the extension can observe,
// as an extra fallback.
if (supports(presence, 'onRequest')) {
  presence.onRequest({}, (request) => {
    if (!request.responseBody)
      return

    let data: unknown
    try {
      data = JSON.parse(request.responseBody)
    }
    catch {
      return
    }

    const found = findChapterPayload(data)
    if (found && found.length > 0) {
      // If the payload carries the site's structural chapter markers,
      // prefer those over the full marker list (matches the site's panel).
      const structural = found.filter(chapter => chapter.kind === 'chapter_start')
      chapters = (structural.length >= 3
        ? structural
        : found).sort((a, b) => a.start - b.start)
    }
  })
}

/**
 * The video id from the current /video/{id}/{slug} route.
 */
function getVideoIdFromPath(): string | undefined {
  const match = document.location.pathname.match(/^\/video\/([^/?]+)/)
  return match?.[1]
}

/**
 * Fetches the site's public guest token (the same one the site sends
 * as Authorization for anonymous visitors). Cached for the session.
 */
async function ensureGuestToken(): Promise<string | undefined> {
  if (guestToken || guestTokenFailed)
    return guestToken

  try {
    const response = await fetch(`${document.location.origin}/event-management/${document.location.hostname}/site.json`)
    if (!response.ok)
      throw new Error('site.json not ok')

    const config = await response.json() as Record<string, unknown>
    const token = typeof config.analytics_token === 'string'
      ? config.analytics_token
      : undefined
    if (!token)
      throw new Error('no analytics_token')

    guestToken = token
    return guestToken
  }
  catch {
    guestTokenFailed = true
    return undefined
  }
}

/**
 * The site stores a user's JWT in localStorage under `JwtToken` when
 * logged in; content scripts share the page's origin storage.
 */
function getJwtToken(): string | undefined {
  try {
    const token = localStorage.getItem('JwtToken')
    return token && token.length > 0
      ? token
      : undefined
  }
  catch {
    return undefined
  }
}

/**
 * Fetches the video's chapters from the site's public marker file.
 * Marker files exist per video, keyed by the video id from the URL.
 */
async function fetchChapters(videoId: string): Promise<void> {
  try {
    const response = await fetch(`${MARKERS_BASE}${encodeURIComponent(videoId)}.json`)
    if (!response.ok)
      return

    const data = await response.json() as { markers?: unknown[] }
    if (!Array.isArray(data.markers))
      return

    const raw = data.markers as Record<string, unknown>[]

    // The site's chapters panel shows the structural chapter boundaries;
    // prefer those, but keep the full list if nothing matches.
    const structural = raw
      .filter(marker => marker.kind === 'chapter_start')
      .filter(isChapterLike)
      .map(normalizeChapter)
      .sort((a, b) => a.start - b.start)

    const all = raw
      .filter(isChapterLike)
      .map(normalizeChapter)
      .sort((a, b) => a.start - b.start)

    chapters = structural.length > 0
      ? structural
      : all
  }
  catch {
    // Marker file missing (e.g. live stream) — chapters stay empty.
  }
}

/**
 * Fetches the video's title from the site's backend API using the
 * public guest token (or the user's JWT if logged in).
 */
async function fetchVideoTitle(videoId: string): Promise<void> {
  const token = getJwtToken() ?? await ensureGuestToken()

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (token)
    headers.Authorization = `Token ${token}`

  try {
    const response = await fetch(`${THOR_API}/thor/video/${encodeURIComponent(videoId)}/`, { headers })
    if (!response.ok)
      return

    const data = await response.json() as Record<string, unknown>

    if (capturedVideoTitle)
      return

    const mediaInfo = data.media_info as Record<string, unknown> | undefined
    const candidates = [
      mediaInfo?.title,
      mediaInfo?.name,
      data.title,
      data.name,
    ]

    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim() !== '') {
        capturedVideoTitle = candidate.trim()
        return
      }
    }
  }
  catch {
    // Network failure — fall back to other title sources.
  }
}

/**
 * The main video element. The site may render several <video> elements
 * (e.g. related-video previews), so pick the one with the longest duration.
 */
function getMainVideo(): HTMLVideoElement | undefined {
  const videos = Array.from(document.querySelectorAll('video'))
  if (videos.length === 0)
    return undefined

  return videos.reduce((best, video) => {
    const bestDuration = Number.isFinite(best.duration)
      ? best.duration
      : 0
    const duration = Number.isFinite(video.duration)
      ? video.duration
      : 0
    return duration > bestDuration
      ? video
      : best
  })
}

/** Text that should never be mistaken for the video title. */
const UI_TEXT_BLACKLIST = /^(?:myaew|chapters|search chapters|related videos|continuous play|show spoilers|click to unmute|streams|english|\d+ chapters)$/i

/**
 * Scrapes the site's prominent page title (e.g. "AEW Dynamite - 12/23/2026")
 * straight out of the rendered DOM: the largest bold, visible text in the
 * top-left area of the page. Used when the API fetch is unavailable.
 */
function scrapeTitleFromDOM(): string | undefined {
  let bestText: string | undefined
  let bestSize = 0
  let bestTop = Number.POSITIVE_INFINITY

  for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
    if (el.children.length > 1)
      continue

    const text = el.textContent?.trim() ?? ''
    if (!text || text.length > 120 || UI_TEXT_BLACKLIST.test(text))
      continue

    const style = getComputedStyle(el)
    const size = Number.parseFloat(style.fontSize)
    if (!Number.isFinite(size) || size < 16)
      continue

    const weight = Number.parseInt(style.fontWeight, 10)
    const boldWeight = Number.isFinite(weight)
      ? weight
      : style.fontWeight === 'bold'
        ? 700
        : 400
    if (boldWeight < 600)
      continue

    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0)
      continue

    // The title lives near the top of the page, on the left side.
    if (rect.top > window.innerHeight * 0.5 || rect.left > window.innerWidth * 0.66)
      continue

    if (size > bestSize || (size === bestSize && rect.top < bestTop)) {
      bestSize = size
      bestTop = rect.top
      bestText = text
    }
  }

  return bestText
}

/**
 * The name of the video/show being watched, used as the big presence line.
 * Sources: the site's API title, the scraped DOM title, document.title,
 * og:title, then a bare document.title.
 */
function getVideoName(): string | undefined {
  const candidates = [capturedVideoTitle, domVideoTitle, document.title]

  const ogTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content
  if (ogTitle)
    candidates.push(ogTitle)

  for (const candidate of candidates) {
    if (!candidate)
      continue

    const cleaned = candidate
      // "MYAEW | AEW Collision - ..." -> keep the part after the pipe
      .replace(/^\s*MYAEW\s*\|\s*/i, '')
      // "Some title - MYAEW" -> drop a trailing site suffix
      .replace(/\s*[|\-\u2014\u2013]\s*MYAEW\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim()

    if (cleaned && cleaned.toUpperCase() !== 'MYAEW')
      return cleaned
  }

  return undefined
}

/**
 * The chapter the site itself highlights as active, scraped straight
 * from the DOM (the chapters panel marks the active item with
 * aria-current="true"). This always matches what the user sees on the
 * site and updates live as playback crosses chapter boundaries.
 */
function getActiveChapterFromDOM(): string | undefined {
  const titles = document.querySelectorAll('[aria-current="true"] [class*="--color-chapter-item-title"]')
  for (const el of titles) {
    const text = el.textContent?.trim()
    if (text)
      return text
  }

  return undefined
}

/**
 * Computes the current chapter from the marker-file timings and the
 * video's playback position. Used when the chapters panel isn't
 * rendered. Returns undefined for live videos without chapters.
 */
function getCurrentChapterFromAPI(): string | undefined {
  if (chapters.length === 0)
    return undefined

  const video = getMainVideo()
  if (!video || !Number.isFinite(video.currentTime))
    return undefined

  const time = video.currentTime
  let current: Chapter | undefined

  for (const chapter of chapters) {
    if (chapter.start <= time + 1)
      current = chapter
    else
      break
  }

  return current?.title
}

function getCurrentChapter(): string | undefined {
  return getActiveChapterFromDOM() ?? getCurrentChapterFromAPI()
}

presence.on('UpdateData', async () => {
  // Reset per-page state when the route changes (SPA navigation).
  if (document.location.href !== prevHref) {
    prevHref = document.location.href
    elapsed = Math.floor(Date.now() / 1000)
    chapters = []
    capturedVideoTitle = undefined
    domVideoTitle = undefined
    lastFetchedVideoId = undefined
  }

  const videoId = getVideoIdFromPath()

  // Fetch the video's title + chapters once per video.
  if (videoId && videoId !== lastFetchedVideoId) {
    lastFetchedVideoId = videoId
    void fetchVideoTitle(videoId)
    void fetchChapters(videoId)

    // Give the SPA time to render the title element, then scrape it as a fallback.
    setTimeout(() => {
      if (!capturedVideoTitle && !domVideoTitle)
        domVideoTitle = scrapeTitleFromDOM()
    }, 3000)
    setTimeout(() => {
      if (!capturedVideoTitle && !domVideoTitle)
        domVideoTitle = scrapeTitleFromDOM()
    }, 10000)
  }

  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    startTimestamp: elapsed,
  }

  // The site's own wordmark logo. Discord renders external image URLs used
  // as activity asset keys (this is how PreMiD's built-in Assets enum works).
  presenceData.largeImageKey = LOGO_URL

  if (videoId) {
    //* Watching a show
    presenceData.details = getVideoName() ?? 'Watching MYAEW'

    const chapter = getCurrentChapter()
    if (chapter)
      presenceData.state = chapter

    // If the site uses a native <video> element, show real playback timestamps.
    const video = getMainVideo()
    if (video && !video.paused && video.duration > 0) {
      const [start, end] = getTimestampsFromMedia(video)
      presenceData.startTimestamp = start
      presenceData.endTimestamp = end
    }

    presenceData.buttons = [
      {
        label: 'Watch on MYAEW',
        url: document.location.href,
      },
    ]

    if (DEBUG) {
      const videoCount = document.querySelectorAll('video').length
      const currentTime = video
        ? Math.floor(video.currentTime)
        : 'n/a'
      const domChapter = getActiveChapterFromDOM()
        ? 'y'
        : 'n'
      const chapterNow = getCurrentChapter() ?? 'none'
      presenceData.state = `D|ch:${chapters.length}|cap:${capturedVideoTitle ? 'y' : 'n'}|dom:${domChapter}|domT:${domVideoTitle ? 'y' : 'n'}|gt:${guestToken ? 'y' : 'n'}|vids:${videoCount}|ct:${currentTime}|cur:${chapterNow}`
    }
  }
  else {
    //* Browsing the site
    presenceData.details = 'Browsing MYAEW'
    presenceData.state = document.querySelector('h1')?.textContent?.trim()
  }

  if (presenceData.details) {
    presence.setActivity(presenceData)
  }
  else {
    presence.clearActivity()
  }
})
