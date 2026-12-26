import { ActivityType, Assets, getTimestamps, StatusDisplayType } from 'premid'

const presence = new Presence({
  // Application ID from https://discord.com/developers/applications
  // (the application's name is what Discord shows after "Watching").
  clientId: '1583908845376376984',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.imgur.com/353hBV8.png',
}

interface VideoInfo {
  currentTime: number
  duration: number
  paused: boolean
  live: boolean
  poster?: string
}

interface Episode {
  season?: number
  episode?: number
}

// Ads and trailers are short, so anything under this length is ignored.
const MIN_DURATION = 120
// Data from the player iframe is dropped if it stops arriving (player closed).
const IFRAME_TIMEOUT = 5000

const SITE_NAME = /^(?:www\.)?pop\s*corn\s*filmz?(?:\.com)?$/i
const GENERIC_TITLE = /^(?:(?:popular|trending|top rated|top imdb|latest|new|upcoming|all)\s+)?(?:home|watch|search|movies?|films?|tv(?: shows?)?|tv series|series|shows?|browse|trending|popular|genres?|404|not found|just a moment\.*)$|free movies|movies (?:&|and) tv|watch movies|tv shows online/i
// Path segments that mean a list of titles rather than one title.
const LISTING_SEGMENT = /\/(?:page|popular|trending|top[-_]?rated|top[-_]?imdb|latest|new|recent|upcoming|airing|now[-_]playing|all|list|filter|genres?|categor(?:y|ies)|countr(?:y|ies)|years?|search)(?:\/|$)/
const TRAILING_FILLER = /(?:\s+(?:online|free|for free|in hd|full hd|hd|4k|1080p|720p|streaming|stream|full movie|full episodes?|full series|watch now|eng(?:lish)? sub(?:bed|titles?)?|with subtitles?))+\s*$/i
const EPISODE_PATTERNS: RegExp[] = [
  /\bS(\d{1,2})\s*(?:[:.\-]\s*)?E(\d{1,4})\b/i,
  /\bSeason\s*(\d{1,2})\D{0,6}?Episode\s*(\d{1,4})\b/i,
]

let iframeVideo: (VideoInfo & { frame: string, receivedAt: number }) | null = null
let lastHref = document.location.href
// When each player (iframe address) last reported, and the length of what it was playing.
const frameReports = new Map<string, { receivedAt: number, duration: number }>()
// Players that were reporting when the address changed. They're ignored for a few seconds while
// the page swaps them out, unless they start playing something else (e.g. the next episode).
let staleFrames = new Map<string, { until: number, duration: number }>()

function sameLength(a: number, b: number): boolean {
  return a === b || (Number.isNaN(a) && Number.isNaN(b))
}

function dropDataFromPreviousPage(): void {
  if (document.location.href === lastHref)
    return
  lastHref = document.location.href
  iframeVideo = null

  const now = Date.now()
  staleFrames = new Map()
  for (const [frame, report] of frameReports) {
    if (now - report.receivedAt < 3000)
      staleFrames.set(frame, { until: now + 15000, duration: report.duration })
    else if (now - report.receivedAt > 60000)
      frameReports.delete(frame)
  }
}

presence.on('iFrameData', (data: unknown) => {
  dropDataFromPreviousPage()
  const video = data as (Partial<VideoInfo> & { frame?: string }) | undefined
  if (typeof video?.currentTime !== 'number' || typeof video.paused !== 'boolean')
    return

  const now = Date.now()
  const frame = typeof video.frame === 'string'
    ? video.frame
    : ''
  const duration = typeof video.duration === 'number'
    ? video.duration
    : Number.NaN

  const stale = staleFrames.get(frame)
  if (stale && now < stale.until) {
    if (sameLength(stale.duration, duration))
      return
    staleFrames.delete(frame)
  }
  frameReports.set(frame, { receivedAt: now, duration })

  // Several players can report at once; a paused one doesn't replace a different player that
  // is playing. A pause from the same player always goes through.
  if (
    iframeVideo
    && iframeVideo.frame !== frame
    && !iframeVideo.paused
    && video.paused
    && now - iframeVideo.receivedAt < 2000
  ) {
    return
  }

  iframeVideo = {
    currentTime: video.currentTime,
    duration,
    paused: video.paused,
    live: Boolean(video.live),
    poster: typeof video.poster === 'string'
      ? video.poster
      : undefined,
    frame,
    receivedAt: now,
  }
})

function getArea(video: HTMLVideoElement): number {
  const { width, height } = video.getBoundingClientRect()
  return width * height
}

function getVideo(): VideoInfo | undefined {
  dropDataFromPreviousPage()

  const video = Array.from(document.querySelectorAll<HTMLVideoElement>('video'))
    .filter(v => v.duration === Infinity || (Number.isFinite(v.duration) && v.duration >= MIN_DURATION))
    .sort((a, b) => Number(!b.paused) - Number(!a.paused) || getArea(b) - getArea(a))[0]

  if (video) {
    return {
      currentTime: video.currentTime,
      duration: video.duration,
      paused: video.paused || video.ended,
      live: video.duration === Infinity,
    }
  }

  if (iframeVideo && Date.now() - iframeVideo.receivedAt < IFRAME_TIMEOUT)
    return iframeVideo
}

function getMeta(name: string, doc: Document = document): string | undefined {
  return doc.querySelector<HTMLMetaElement>(`meta[property="${name}"], meta[name="${name}"]`)
    ?.content
    ?.trim() || undefined
}

function getText(selector: string): string | undefined {
  return document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() || undefined
}

function toNumber(value: string | null | undefined): number | undefined {
  if (!value || !/^\d{1,4}$/.test(value))
    return undefined
  return Number(value)
}

function prettify(slug: string): string {
  let decoded = slug
  try {
    decoded = decodeURIComponent(slug)
  }
  catch {}
  const text = decoded.replace(/[-_+]+/g, ' ').trim()
  return text.replace(/\b\w/g, char => char.toUpperCase())
}

function getEpisodeFromText(text: string): Episode {
  for (const pattern of EPISODE_PATTERNS) {
    const match = text.match(pattern)
    if (match) {
      return {
        season: toNumber(match[1]),
        episode: toNumber(match[2]),
      }
    }
  }

  return {
    season: toNumber(text.match(/\bSeason\s*(\d{1,2})\b/i)?.[1]),
    episode: toNumber(text.match(/\bEp(?:isode)?\.?\s*(\d{1,4})\b/i)?.[1]),
  }
}

function getEpisodeFromUrl(): Episode {
  const { pathname, search } = document.location
  const params = new URLSearchParams(search)
  const fromParams: Episode = {
    season: toNumber(params.get('season') ?? params.get('ss') ?? params.get('s')),
    episode: toNumber(params.get('episode') ?? params.get('ep') ?? params.get('e')),
  }
  if (fromParams.season || fromParams.episode)
    return fromParams

  const path = pathname.toLowerCase()
  const match = path.match(/season[-_/]?(\d{1,2})[-_/]+episode[-_/]?(\d{1,4})/)
    ?? path.match(/\/s(\d{1,2})e(\d{1,4})(?:\/|$)/)
    ?? path.match(/\/(?:tv|series|shows?)\/[^/]+\/(\d{1,2})\/(\d{1,4})(?:\/|$)/)

  return match
    ? {
        season: toNumber(match[1]),
        episode: toNumber(match[2]),
      }
    : {}
}

function cleanTitle(raw: string, allowGeneric = false): { title?: string, year?: string } {
  let text = raw.replace(/\s+/g, ' ').trim()

  for (const pattern of EPISODE_PATTERNS)
    text = text.replace(pattern, ' ')
  text = text.replace(/\bSeason\s*\d{1,2}\b|\bEp(?:isode)?\.?\s*\d{1,4}\b/gi, ' ')
  // e.g. "Hershey online on PopcornFilmz" or "Watch Hershey for free at PopcornFilmz"
  text = text.replace(/(?:\s+(?:online|free|for free|in hd|hd))*\s+(?:on|at)\s+pop\s*corn\s*filmz?(?:\.com)?\b.*$/i, '')

  const parts = text
    .split(/\s+[|•·–—:-]\s+|\s*[|•·]\s*/)
    .map(part => part.trim())
    .filter(part => part && !SITE_NAME.test(part))

  let title = (parts[0] ?? '')
    .replace(/^(?:watch|stream)\s+/i, '')
    .replace(TRAILING_FILLER, '')
    .replace(/[\s,:\-–—]+$/, '')
    .trim()

  const year = title.match(/\((\d{4})\)/)?.[1]
  title = title.replace(/\s*\(\d{4}\)\s*/g, ' ').replace(TRAILING_FILLER, '').trim()

  if (!title || SITE_NAME.test(title) || (!allowGeneric && GENERIC_TITLE.test(title)) || title.length > 128)
    return { year }

  return { title, year }
}

function getTitle(onMediaPage: boolean): { title?: string, year?: string } {
  const candidates = [
    onMediaPage
      ? getText('main h1, article h1, [class*="detail"] h1, [class*="info"] h1')
      : undefined,
    document.title,
    getMeta('og:title'),
    getMeta('twitter:title'),
    onMediaPage
      ? getText('h1')
      : undefined,
  ]

  let year: string | undefined
  for (const candidate of candidates) {
    if (!candidate)
      continue
    const result = cleanTitle(candidate)
    year ??= result.year
    if (result.title)
      return { title: result.title, year }
  }

  return { year }
}

function isUsableImage(url: string | undefined): url is string {
  return !!url && /^https?:\/\//.test(url) && !/logo|favicon|icon|placeholder|default/i.test(url)
}

// Words that can surround a title in an image label or share title, e.g. "Watch Up (2009) Poster".
const LABEL_PREFIX = /^(?:watch|stream) /
const LABEL_SUFFIX = / (?:\d{4}|season \d+|episode \d+|s\d+ ?e\d+|full|movie|film|series|tv show|show|poster|cover|backdrop|banner|thumbnail|image|online|free|hd|on|at|popcorn ?filmz?|com)$/

function normalizeLabel(text: string): string {
  let label = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(LABEL_PREFIX, '')
  while (LABEL_SUFFIX.test(label))
    label = label.replace(LABEL_SUFFIX, '')
  return label
}

// True when `label` is this title, e.g. alt="Hershey (2025) poster" for "Hershey".
function namesTitle(label: unknown, title: string): boolean {
  if (typeof label !== 'string')
    return false
  const a = normalizeLabel(label)
  return !!a && a === normalizeLabel(title)
}

function toAbsolute(url: unknown, base: string = document.location.href): string | undefined {
  if (typeof url !== 'string' || !url || url.startsWith('data:'))
    return undefined
  try {
    const absolute = new URL(url, base)
    // Image optimizer links (e.g. /_next/image?url=...) wrap the real image; use that instead.
    const inner = absolute.searchParams.get('url')
    if (inner && /^https?:\/\//.test(inner))
      return inner
    return absolute.href
  }
  catch {
    return undefined
  }
}

// The address relative links in `doc` are resolved against: its <base>, else the page address.
function getBaseUrl(doc: Document, pageUrl: string): string {
  const base = doc.querySelector<HTMLBaseElement>('base[href]')?.getAttribute('href')
  return toAbsolute(base, pageUrl) ?? pageUrl
}

// Splits a srcset ("a.jpg 1x, b.jpg 2x", "a.jpg 640w,b.jpg 1280w", or just "a.jpg") into
// candidates in one pass. A candidate without a size counts as 1x; commas inside URLs are kept.
function parseSrcset(srcset: string): { url: string, size: number }[] {
  const candidates: { url: string, size: number }[] = []
  const tokens = srcset.trim().split(/\s+/)
  for (let i = 0; i < tokens.length; i++) {
    let url = (tokens[i] ?? '').replace(/^,+/, '')
    if (!url)
      continue
    if (url.endsWith(',')) {
      candidates.push({
        url: url.replace(/,+$/, ''),
        size: 1,
      })
      continue
    }
    // The size, possibly glued to the next URL by a comma ("1x,b.jpg").
    const descriptor = tokens[i + 1]?.match(/^(\d+(?:\.\d+)?)[wx](,.*)?$/)
    if (descriptor) {
      candidates.push({
        url,
        size: Number.parseFloat(descriptor[1] ?? '1'),
      })
      if (descriptor[2] && descriptor[2] !== ',')
        tokens[i + 1] = descriptor[2]
      else
        i++
    }
    else {
      url = url.replace(/,+$/, '')
      candidates.push({ url, size: 1 })
    }
  }
  return candidates
}

// Reads the image the page is asking for, not the one still on screen: when the page
// switches titles without reloading, currentSrc keeps the old picture until the new one loads.
function getImageUrl(image: HTMLImageElement, base: string = getBaseUrl(document, document.location.href)): string | undefined {
  const srcset = image.getAttribute('srcset') ?? image.getAttribute('data-srcset')
  if (srcset) {
    const url = parseSrcset(srcset)
      .sort((a, b) => b.size - a.size)
      .map(candidate => toAbsolute(candidate.url, base))
      .find(Boolean)
    if (url)
      return url
  }

  return toAbsolute(image.getAttribute('src'), base)
    ?? toAbsolute(image.getAttribute('data-src'), base)
    ?? toAbsolute(image.getAttribute('data-lazy-src'), base)
    ?? toAbsolute(image.currentSrc, base)
}

interface LabelledImage {
  label?: string
  url?: string
}

function readPageImages(doc: Document, base: string): LabelledImage[] {
  return Array.from(doc.querySelectorAll<HTMLImageElement>('img[alt]'))
    .map(image => ({
      label: image.alt,
      url: getImageUrl(image, base),
    }))
}

function readStructuredImages(doc: Document, base: string): LabelledImage[] {
  const images: LabelledImage[] = []
  for (const script of doc.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')) {
    try {
      const data: unknown = JSON.parse(script.textContent ?? '')
      for (const item of Array.isArray(data)
        ? data
        : [data]) {
        if (!item || typeof item !== 'object')
          continue
        const { name, image } = item as { name?: unknown, image?: unknown }
        const first: unknown = Array.isArray(image)
          ? image[0]
          : image
        const url = first && typeof first === 'object'
          ? (first as { url?: unknown }).url
          : first
        images.push({
          label: typeof name === 'string'
            ? name
            : undefined,
          url: toAbsolute(url, base),
        })
      }
    }
    catch {}
  }
  return images
}

function readShareImage(doc: Document, base: string): LabelledImage {
  return {
    label: getMeta('og:title', doc) ?? getMeta('twitter:title', doc),
    url: toAbsolute(getMeta('og:image', doc) ?? getMeta('twitter:image', doc), base),
  }
}

// Which title each poster image was first seen with. When the page switches titles without
// reloading, some images (share tags, reused <img> elements) still show the previous title for a
// while; an image that already belonged to another title is never used for the current one.
const imageOwners = new Map<string, string>()

// Records images whose source names this title (or the player's poster) and returns the first
// usable one that belongs to it.
function pickOwned(urls: (string | undefined)[], title: string): string | undefined {
  for (const url of urls) {
    if (url && !imageOwners.has(url))
      imageOwners.set(url, title)
  }
  return urls.find(url => isUsableImage(url) && imageOwners.get(url) === title)
}

// Labelled images from a fresh copy of a page, keyed by address. The open page keeps the
// previous title's share tags when the site switches titles without reloading; the fresh copy
// is what a refresh would show. Each address is loaded at most once.
const freshPages = new Map<string, LabelledImage[] | null>()

function getFreshPageImages(href: string): LabelledImage[] | null {
  const cached = freshPages.get(href)
  if (cached !== undefined)
    return cached

  freshPages.set(href, null)
  try {
    fetch(href, { credentials: 'include' })
      .then(response => response.ok
        ? response.text()
        : '')
      .then((html) => {
        if (!html)
          return
        const doc = new DOMParser().parseFromString(html, 'text/html')
        const base = getBaseUrl(doc, href)
        freshPages.set(href, [
          ...readPageImages(doc, base),
          ...readStructuredImages(doc, base),
          readShareImage(doc, base),
        ])
      })
      .catch(() => {})
  }
  catch {}
  return null
}

// Picks a poster for the current title from, in order: page images labelled with the title,
// the video player's own poster, structured data and share tags that name the title, and
// finally (on movie/series pages) a fresh copy of the page.
function getPoster(title: string | undefined, playerPoster?: string, onMediaPage = false): string | undefined {
  if (!title)
    return undefined

  const base = getBaseUrl(document, document.location.href)
  const matching = (images: LabelledImage[]) => images
    .filter(image => namesTitle(image.label, title))
    .map(image => image.url)

  const found = pickOwned([
    ...matching(readPageImages(document, base)),
    toAbsolute(playerPoster, base),
    ...matching(readStructuredImages(document, base)),
    ...matching([
      readShareImage(document, base),
    ]),
  ], title)
  if (found || !onMediaPage)
    return found

  const fresh = getFreshPageImages(document.location.href)
  return fresh
    ? pickOwned(matching(fresh), title)
    : undefined
}

function getSearchQuery(): string | undefined {
  const { pathname, search } = document.location
  const params = new URLSearchParams(search)
  const query = params.get('q') ?? params.get('query') ?? params.get('keyword') ?? params.get('search')
    ?? (toNumber(params.get('s')) === undefined
      ? params.get('s')
      : null)
  if (query?.trim())
    return query.trim()

  const fromPath = pathname.match(/\/search\/([^/]+)/i)?.[1]
  if (fromPath)
    return prettify(fromPath)

  if (/\/search/i.test(pathname)) {
    const input = document.querySelector<HTMLInputElement>('input[type="search"], input[name="q"], input[name="keyword"], input[placeholder*="earch"]')
    return input?.value.trim() || undefined
  }
}

presence.on('UpdateData', async () => {
  const [strings, privacy, showCover, showTimestamps, showBrowsing, showButtons] = await Promise.all([
    presence.getStrings({
      browsing: 'general.browsing',
      buttonViewEpisode: 'general.buttonViewEpisode',
      buttonViewMovie: 'general.buttonViewMovie',
      buttonViewSeries: 'general.buttonViewSeries',
      episode: 'general.episode',
      live: 'general.live',
      paused: 'general.paused',
      playing: 'general.playing',
      search: 'general.search',
      searchFor: 'general.searchFor',
      season: 'general.season',
      viewGenre: 'general.viewGenre',
      viewHome: 'general.viewHome',
      viewMovie: 'general.viewMovie',
      viewPage: 'general.viewPage',
      viewSeries: 'general.viewSeries',
      watchingMovie: 'general.watchingMovie',
      watchingSeries: 'general.watchingSeries',
    }),
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('cover'),
    presence.getSetting<boolean>('timestamps'),
    presence.getSetting<boolean>('browsing'),
    presence.getSetting<boolean>('buttons'),
  ])

  const { pathname, href } = document.location
  const path = pathname.toLowerCase().replace(/\/+$/, '') || '/'

  const isListing = LISTING_SEGMENT.test(path)
  const isSeriesPath = !isListing && /\/(?:tv|tv-?shows?|series|shows?|episodes?|watch-tv|watch-series|tv-series)\/[^/]+/.test(path)
  const isMoviePath = !isListing && /\/(?:movies?|films?|watch-movie)\/[^/]+/.test(path)
  const isWatchPath = !isListing && /\/(?:watch|play|player|stream)(?:\/|-|$)/.test(path)

  const fromUrl = getEpisodeFromUrl()
  const fromTitle = getEpisodeFromText(`${document.title} ${getText('h1') ?? ''}`)
  const season = fromUrl.season ?? fromTitle.season
  const episode = fromUrl.episode ?? fromTitle.episode
  const isSeries = isSeriesPath || season !== undefined || episode !== undefined

  const { title, year } = getTitle(isSeriesPath || isMoviePath || isWatchPath)
  const video = getVideo()
  const poster = showCover && !privacy
    ? getPoster(title, video?.poster, isSeriesPath || isMoviePath || isWatchPath)
    : undefined

  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  // Watching something
  if (video) {
    const episodeText = [
      season !== undefined
        ? `${strings.season} ${season}`
        : undefined,
      episode !== undefined
        ? `${strings.episode} ${episode}`
        : undefined,
    ].filter(Boolean).join(' · ')

    if (privacy || !title) {
      presenceData.details = isSeries ? strings.watchingSeries : strings.watchingMovie
      if (!privacy && episodeText)
        presenceData.state = episodeText
    }
    else {
      presenceData.details = title
      presenceData.statusDisplayType = StatusDisplayType.Details
      if (isSeries && episodeText)
        presenceData.state = episodeText
      else if (year)
        presenceData.state = year

      presenceData.largeImageText = year && isSeries
        ? `${title} (${year})`
        : title
      if (poster)
        presenceData.largeImageKey = poster

      if (showButtons) {
        presenceData.buttons = [
          {
            label: isSeries
              ? (episodeText ? strings.buttonViewEpisode : strings.buttonViewSeries)
              : strings.buttonViewMovie,
            url: href,
          },
        ]
      }
    }

    if (video.live) {
      presenceData.smallImageKey = Assets.Live
      presenceData.smallImageText = strings.live
      if (!showTimestamps)
        delete presenceData.startTimestamp
    }
    else {
      presenceData.smallImageKey = video.paused ? Assets.Pause : Assets.Play
      presenceData.smallImageText = video.paused ? strings.paused : strings.playing

      if (showTimestamps && !video.paused && Number.isFinite(video.duration) && video.duration > 0) {
        [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestamps(
          Math.floor(video.currentTime),
          Math.floor(video.duration),
        )
      }
      else {
        delete presenceData.startTimestamp
        delete presenceData.endTimestamp
      }
    }

    presence.setActivity(presenceData)
    return
  }

  // Browsing
  if (!showBrowsing) {
    presence.clearActivity()
    return
  }

  if (!showTimestamps)
    delete presenceData.startTimestamp

  const searchQuery = getSearchQuery()
  const genre = path.match(/\/(?:genres?|categor(?:y|ies))\/([^/]+)/)?.[1]

  if (path === '/' || path === '/home') {
    presenceData.details = strings.viewHome
  }
  else if (searchQuery !== undefined || /\/search/.test(path)) {
    presenceData.details = privacy ? strings.search : strings.searchFor
    if (!privacy && searchQuery)
      presenceData.state = searchQuery
    presenceData.smallImageKey = Assets.Search
    presenceData.smallImageText = strings.search
  }
  else if (privacy) {
    presenceData.details = strings.browsing
  }
  else if (genre) {
    presenceData.details = strings.viewGenre
    presenceData.state = prettify(genre)
  }
  else if ((isSeriesPath || isMoviePath || isWatchPath) && title) {
    presenceData.details = isSeries ? strings.viewSeries : strings.viewMovie
    presenceData.state = year && !isSeries
      ? `${title} (${year})`
      : title
    presenceData.largeImageText = title
    if (poster)
      presenceData.largeImageKey = poster
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.browsing

    if (showButtons) {
      presenceData.buttons = [
        {
          label: isSeries ? strings.buttonViewSeries : strings.buttonViewMovie,
          url: href,
        },
      ]
    }
  }
  else {
    const pageName = title
      ?? cleanTitle(getText('h1') ?? '', true).title
      ?? cleanTitle(document.title, true).title
      ?? prettify(path.split('/').filter(Boolean).pop() ?? '')
    if (pageName) {
      presenceData.details = strings.viewPage
      presenceData.state = pageName
    }
    else {
      presenceData.details = strings.browsing
    }
  }

  presence.setActivity(presenceData)
})
