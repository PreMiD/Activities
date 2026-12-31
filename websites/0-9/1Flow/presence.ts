import {
  ActivityType,
  Assets,
  getTimestamps,
  StatusDisplayType,
} from 'premid'

const presence = new Presence({
  clientId: '1585458630113759275',
})

enum ActivityAssets {
  Logo = 'https://files.catbox.moe/c5gind.png',
}

interface VideoState {
  currentTime?: number
  duration?: number
  paused?: boolean
  readyState?: number
  sampledAt?: number
  frameUrl?: string
  mediaKey?: string
  empty?: boolean
}

interface SeasonCacheEntry {
  titles: Map<number, string>
  fetchedAt: number
  ok: boolean
}

const PARENT_MESSAGE_SOURCE = 'premid-1flow'
const SITE_URL = 'https://www.1flow.st'
const VIDEO_TTL_MS = 12_000
const SEASON_RETRY_MS = 30_000
const FETCH_TIMEOUT_MS = 3_000
const MAX_TEXT_LENGTH = 128
const ALLOWED_PLAYER_ORIGIN_RE = /^https?:\/\/(?:[^/]+\.)?(?:vidy\.st|viduki\.net|vidfast\.[a-z]+|vidlink\.pro|vidrock\.to|vidzee\.wtf|xpass\.top|streamer\.st)$/i

const browsingTimestamp = Math.floor(Date.now() / 1000)
const seasonCache = new Map<string, SeasonCacheEntry>()
let iframeVideo: VideoState = {}
let messageVideo: VideoState = {}
let lastMediaKey: string | undefined
let updateGeneration = 0

function cleanText(value: string | null | undefined): string | undefined {
  const text = value?.replace(/\s+/g, ' ').trim()
  return text || undefined
}

function clip(value: string, maxLength = MAX_TEXT_LENGTH): string {
  return value.length > maxLength
    ? `${value.slice(0, maxLength - 1)}…`
    : value
}

function toFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined
}

function parsePositiveInt(value: string | null): number | undefined {
  if (!value)
    return undefined

  const parsed = Number.parseInt(value, 10)
  return Number.isInteger(parsed) && parsed > 0
    ? parsed
    : undefined
}

function getMediaKeyFromUrl(value: string | undefined): string | undefined {
  if (!value)
    return undefined

  try {
    const match = new URL(value).pathname.match(/\/(movie|tv)\/(\d+)(?:\/(\d+)\/(\d+))?/)
    if (!match)
      return undefined

    const [, type, id, season, episode] = match

    if (!type || !id)
      return undefined

    if (type === 'movie')
      return `movie:${Number.parseInt(id, 10)}`

    if (!season || !episode)
      return undefined

    return `tv:${Number.parseInt(id, 10)}:${Number.parseInt(season, 10)}:${Number.parseInt(episode, 10)}`
  }
  catch {
    return undefined
  }
}

function normalizeVideoPayload(payload: unknown): VideoState | undefined {
  if (!payload || typeof payload !== 'object')
    return undefined

  const record = payload as Record<string, unknown>
  const video = record.video && typeof record.video === 'object'
    ? record.video as Record<string, unknown>
    : record
  const frameUrl = typeof video.frameUrl === 'string'
    ? video.frameUrl
    : undefined
  const mediaKey = typeof video.mediaKey === 'string'
    ? video.mediaKey
    : getMediaKeyFromUrl(frameUrl)
  const sampledAt = toFiniteNumber(video.sampledAt) ?? Date.now()

  if (video.empty === true) {
    return {
      empty: true,
      sampledAt,
      frameUrl,
      mediaKey,
    }
  }

  const paused = typeof video.paused === 'boolean'
    ? video.paused
    : undefined
  const currentTime = toFiniteNumber(video.currentTime)

  if (paused === undefined && currentTime === undefined)
    return undefined

  return {
    currentTime,
    duration: toFiniteNumber(video.duration),
    paused,
    readyState: toFiniteNumber(video.readyState),
    sampledAt,
    frameUrl,
    mediaKey,
  }
}

function isAllowedPlayerOrigin(origin: string): boolean {
  return ALLOWED_PLAYER_ORIGIN_RE.test(origin)
}

function isPlayRoute(): boolean {
  return (document.location.pathname.replace(/\/+$/, '') || '/') === '/play'
}

function acceptVideoState(channel: 'iframe' | 'message', payload: unknown): void {
  const state = normalizeVideoPayload(payload)
  if (!state)
    return

  if (lastMediaKey !== undefined) {
    if (state.mediaKey !== lastMediaKey)
      return
  }
  else if (!isPlayRoute()) {
    return
  }

  if (state.empty) {
    if (channel === 'iframe')
      iframeVideo = {}
    else
      messageVideo = {}

    return
  }

  if (channel === 'iframe')
    iframeVideo = state
  else
    messageVideo = state
}

presence.on('iFrameData', (data: unknown) => {
  acceptVideoState('iframe', data)
})

window.addEventListener('message', (event) => {
  if (!isAllowedPlayerOrigin(event.origin))
    return

  let data: unknown = event.data
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data) as unknown
    }
    catch {
      return
    }
  }

  if (!data || typeof data !== 'object')
    return

  const message = data as Record<string, unknown>

  if (message.source !== PARENT_MESSAGE_SOURCE || message.type !== 'video-state')
    return

  acceptVideoState('message', message)
})

function getFreshVideo(state: VideoState): VideoState | undefined {
  if (!state.sampledAt || Date.now() - state.sampledAt > VIDEO_TTL_MS)
    return undefined

  return state
}

function getActiveVideo(): VideoState | undefined {
  const fromIframe = getFreshVideo(iframeVideo)
  const fromMessage = getFreshVideo(messageVideo)

  if (fromIframe && fromMessage) {
    return (fromIframe.sampledAt ?? 0) >= (fromMessage.sampledAt ?? 0)
      ? fromIframe
      : fromMessage
  }

  return fromIframe ?? fromMessage
}

function resetVideoState(): void {
  iframeVideo = {}
  messageVideo = {}
  lastMediaKey = undefined
}

function syncMediaKey(mediaKey: string): void {
  if (lastMediaKey === mediaKey)
    return

  lastMediaKey = mediaKey

  if (iframeVideo.mediaKey !== mediaKey)
    iframeVideo = {}
  if (messageVideo.mediaKey !== mediaKey)
    messageVideo = {}
}

function getLocationKey(): string {
  return `${document.location.pathname}${document.location.search}`
}

function isCurrentUpdate(generation: number, locationKey: string): boolean {
  return generation === updateGeneration && getLocationKey() === locationKey
}

function setBrowsing(
  data: PresenceData,
  details: string,
  state?: string,
  icon: string = Assets.Search,
  iconText = 'Browsing',
): void {
  data.details = clip(details)
  if (state)
    data.state = clip(state)
  else
    delete data.state

  data.smallImageKey = icon
  data.smallImageText = iconText
  data.startTimestamp = browsingTimestamp
}

function parseModal(value: string | null): { kind: 'movie' | 'tv', id: string } | undefined {
  const [, kind, id] = value?.match(/^(movie|tv):(\d+)$/) ?? []
  if (!kind || !id)
    return undefined

  return {
    kind: kind as 'movie' | 'tv',
    id,
  }
}

function getModalTitle(): string | undefined {
  const heading = Array.from(document.querySelectorAll<HTMLElement>('h3'))
    .map(element => cleanText(element.textContent))
    .find(text => text && /^About\s+/i.test(text))

  return heading?.replace(/^About\s+/i, '').trim() || undefined
}

function applyModal(
  data: PresenceData,
  modal: { kind: 'movie' | 'tv', id: string },
  href: string,
): void {
  const isMovie = modal.kind === 'movie'
  const title = getModalTitle()
  const watchParams = new URLSearchParams({
    id: modal.id,
    type: modal.kind,
  })

  if (!isMovie) {
    watchParams.set('season', '1')
    watchParams.set('episode', '1')
  }

  data.details = clip(title ?? (isMovie ? 'Viewing a movie' : 'Viewing a TV show'))
  data.state = isMovie ? 'Movie details' : 'TV show details'
  data.detailsUrl = href
  data.buttons = [
    {
      label: isMovie ? 'View Movie' : 'View TV Show',
      url: href,
    },
    {
      label: isMovie ? 'Watch Movie' : 'Watch TV Show',
      url: `${SITE_URL}/play?${watchParams.toString()}`,
    },
  ]
}

function parseWatchTitle(value: string | undefined): { title?: string, year?: string } {
  const text = cleanText(value)
  if (!text)
    return {}

  let rest = text.replace(/^Watch\s+/i, '')
  const suffixIndex = rest.toLowerCase().indexOf(' online free')

  if (suffixIndex > 0)
    rest = rest.slice(0, suffixIndex)

  rest = rest.trim()
  if (!rest)
    return {}

  const yearIndex = rest.lastIndexOf(' (')

  if (yearIndex > 0 && rest.endsWith(')')) {
    const year = rest.slice(yearIndex + 2, -1)

    if (/^\d{4}$/.test(year)) {
      return {
        title: rest.slice(0, yearIndex).trim() || undefined,
        year,
      }
    }
  }

  return { title: rest }
}

function parseWatchHeading(): { title?: string, year?: string } {
  const fromHeading = parseWatchTitle(document.querySelector('h1')?.textContent)

  if (fromHeading.title)
    return fromHeading

  const documentTitle = cleanText(document.title)

  if (documentTitle && /^Watch\s/i.test(documentTitle))
    return parseWatchTitle(documentTitle)

  return {}
}

function getEpisodeTitleFromDom(episode: number): string | undefined {
  const card = document.querySelector<HTMLElement>(`[data-episode="${episode}"]`)
  if (!card)
    return undefined

  const alt = cleanText(card.querySelector('img')?.alt)
  if (alt && !/^episode\s*\d+$/i.test(alt))
    return alt

  const heading = cleanText(card.querySelector('h4')?.textContent)
  if (!heading)
    return undefined

  const stripped = heading.replace(new RegExp(`^${episode}\\.\\s*`), '').trim()
  return stripped || undefined
}

async function fetchSeasonTitles(tvId: string, season: number): Promise<Map<number, string> | null> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

  try {
    const response = await fetch(`https://db.1flow.st/tv/${encodeURIComponent(tvId)}/season/${season}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })

    if (!response.ok)
      return null

    const payload = await response.json() as {
      episodes?: { episode_number?: number, name?: string }[]
    }

    if (!Array.isArray(payload.episodes))
      return null

    const titles = new Map<number, string>()

    for (const episode of payload.episodes) {
      const title = cleanText(episode.name)
      if (typeof episode.episode_number === 'number' && title)
        titles.set(episode.episode_number, title)
    }

    return titles
  }
  catch {
    return null
  }
  finally {
    window.clearTimeout(timer)
  }
}

async function getEpisodeTitle(tvId: string, season: number, episode: number): Promise<string | undefined> {
  const cacheKey = `${tvId}:${season}`
  let entry = seasonCache.get(cacheKey)

  if (!entry || (!entry.ok && Date.now() - entry.fetchedAt > SEASON_RETRY_MS)) {
    const titles = await fetchSeasonTitles(tvId, season)
    entry = {
      titles: titles ?? new Map(),
      fetchedAt: Date.now(),
      ok: titles !== null,
    }
    seasonCache.set(cacheKey, entry)
  }

  return entry.titles.get(episode) ?? getEpisodeTitleFromDom(episode)
}

function applyPlaybackState(data: PresenceData, video: VideoState | undefined): void {
  if (!video || video.paused === undefined)
    return

  const isPaused = video.paused
  data.smallImageKey = isPaused ? Assets.Pause : Assets.Play
  data.smallImageText = isPaused ? 'Paused' : 'Playing'

  if (isPaused || video.currentTime === undefined || video.duration === undefined || video.duration <= 0)
    return

  const elapsed = video.sampledAt
    ? Math.max(0, (Date.now() - video.sampledAt) / 1000)
    : 0
  const currentTime = Math.min(video.currentTime + elapsed, video.duration)
  const [startTimestamp, endTimestamp] = getTimestamps(
    Math.floor(currentTime),
    Math.floor(video.duration),
  )

  data.startTimestamp = startTimestamp
  data.endTimestamp = endTimestamp
}

async function applyPlay(
  data: PresenceData,
  params: URLSearchParams,
  generation: number,
  locationKey: string,
): Promise<boolean> {
  const id = cleanText(params.get('id'))
  const type = params.get('type')?.toLowerCase()

  delete data.startTimestamp

  if (!id || (type !== 'movie' && type !== 'tv')) {
    syncMediaKey('invalid')
    const bodyText = cleanText(document.body?.textContent) ?? ''

    data.details = 'Watching on 1Flow'
    data.state = /Invalid parameters|Failed to load/i.test(bodyText)
      ? 'Video unavailable'
      : 'Loading video...'
    return true
  }

  const { title, year } = parseWatchHeading()
  const playParams = new URLSearchParams({
    id,
    type,
  })

  if (type === 'movie') {
    syncMediaKey(`movie:${id}`)
    data.details = clip(title ?? 'Watching a movie')
    data.state = year
      ? `Movie · ${year}`
      : 'Movie'
  }
  else {
    const season = parsePositiveInt(params.get('season')) ?? 1
    const episode = parsePositiveInt(params.get('episode')) ?? 1

    syncMediaKey(`tv:${id}:${season}:${episode}`)

    const episodeTitle = await getEpisodeTitle(id, season, episode)
    if (!isCurrentUpdate(generation, locationKey))
      return false

    playParams.set('season', String(season))
    playParams.set('episode', String(episode))
    data.details = clip(title ?? 'Watching a TV show')
    data.state = clip(`S${season}:E${episode}${episodeTitle
      ? ` · ${episodeTitle}`
      : ''}`)
  }

  const cleanUrl = `${SITE_URL}/play?${playParams.toString()}`

  data.detailsUrl = cleanUrl
  data.statusDisplayType = StatusDisplayType.Details
  data.buttons = [
    {
      label: type === 'movie'
        ? 'Watch Movie'
        : 'Watch Episode',
      url: cleanUrl,
    },
  ]
  applyPlaybackState(data, getActiveVideo())
  return true
}

function getLiveTvInfo(): { channel?: string, country?: string } {
  let channel: string | undefined

  const status = Array.from(document.querySelectorAll<HTMLElement>('p'))
    .find(element => /^Now playing live television$/i.test(cleanText(element.textContent) ?? ''))

  if (status) {
    const card = status.closest<HTMLElement>('div.bg-zinc-800') ?? status.parentElement?.parentElement
    channel = cleanText(card?.querySelector('h3')?.textContent)
  }

  let country: string | undefined

  const label = Array.from(document.querySelectorAll<HTMLElement>('label'))
    .find(element => cleanText(element.textContent) === 'Country')
  const button = label?.parentElement?.querySelector('button')

  if (button) {
    const countryText = cleanText(button.querySelector('span')?.textContent)
      ?? cleanText(button.textContent)

    if (countryText && !/^(?:choose|select)\b/i.test(countryText))
      country = countryText
  }

  return { channel, country }
}

function applyLiveTv(data: PresenceData, href: string): void {
  const { channel, country } = getLiveTvInfo()

  if (channel) {
    delete data.startTimestamp
    data.details = clip(channel)
    data.state = country
      ? `Live TV · ${country}`
      : 'Live TV'
    data.smallImageKey = Assets.Live
    data.smallImageText = 'Live'
    data.detailsUrl = href
    data.buttons = [
      {
        label: 'Watch Live TV',
        url: href,
      },
    ]
    return
  }

  setBrowsing(
    data,
    'Live TV',
    country
      ? `Browsing channels in ${country}`
      : 'Stream live TV channels from around the world',
    Assets.Live,
    'Live',
  )
}

function getSportsOverlay(): { title: string, category?: string } | undefined {
  const frame = document.querySelector<HTMLIFrameElement>('iframe[src*="streamer.st"]')
  if (!frame)
    return undefined

  const overlay = frame.closest<HTMLElement>('div.fixed.inset-0')
    ?? frame.closest<HTMLElement>('div.fixed')
  if (!overlay)
    return undefined

  const title = cleanText(overlay.querySelector('h2')?.textContent)
  if (!title)
    return undefined

  const headerSection = overlay.querySelector<HTMLElement>('section')
  const category = headerSection
    ? Array.from(headerSection.querySelectorAll<HTMLElement>('span'))
        .map(span => cleanText(span.textContent))
        .find(text => text && !/^live$/i.test(text) && !/\bwatching$/i.test(text) && !text.startsWith('●'))
    : undefined

  return { title, category }
}

function applySports(data: PresenceData, href: string): void {
  const overlay = getSportsOverlay()

  if (overlay) {
    delete data.startTimestamp
    data.details = clip(overlay.title)
    data.state = clip(overlay.category
      ? `Live Sports · ${overlay.category}`
      : 'Live Sports')
    data.smallImageKey = Assets.Live
    data.smallImageText = 'Live'
    data.detailsUrl = href
    data.buttons = [
      {
        label: 'Watch Stream',
        url: href,
      },
    ]
    return
  }

  const liveCount = document.querySelectorAll('button.match-card').length
  const countLabel = liveCount > 0
    ? `Browsing ${liveCount} live stream${liveCount === 1
      ? ''
      : 's'}`
    : 'Browsing live sports streams'

  setBrowsing(data, 'Live Sports', countLabel, Assets.Live, 'Live')
}

function getGameOverlayTitle(play: string): string | undefined {
  const frame = document.querySelector<HTMLIFrameElement>('iframe[src*="selenite.cc"]')
  if (!frame)
    return undefined

  const overlay = frame.closest<HTMLElement>('div.fixed[aria-label], div.fixed')
  return cleanText(overlay?.getAttribute('aria-label'))
    ?? cleanText(overlay?.querySelector('p')?.textContent)
    ?? play
}

function applyGames(data: PresenceData, params: URLSearchParams, href: string): void {
  data.type = ActivityType.Playing
  const play = cleanText(params.get('play'))

  if (play) {
    const title = getGameOverlayTitle(play)

    if (title) {
      delete data.startTimestamp
      data.details = clip(title)
      data.state = 'Playing a game on 1Flow'
      data.smallImageKey = Assets.Play
      data.smallImageText = 'Playing'
      data.detailsUrl = href
      data.buttons = [
        {
          label: 'Play Game',
          url: href,
        },
      ]
      return
    }
  }

  setBrowsing(data, 'Free Online Games', 'Browsing games on 1Flow', Assets.Viewing, 'Browsing')
}

function applySearch(data: PresenceData, params: URLSearchParams): void {
  const query = cleanText(params.get('q'))

  setBrowsing(
    data,
    'Searching 1Flow',
    query
      ? `Results for "${query}"`
      : 'Movies & TV shows',
    Assets.Search,
    'Searching',
  )
}

function applyTorrent(data: PresenceData, params: URLSearchParams): void {
  const query = cleanText(params.get('q'))

  if (!query) {
    setBrowsing(data, 'Torrent Search', 'Searching torrents on 1Flow', Assets.Search, 'Searching')
    return
  }

  const resultsHeading = Array.from(document.querySelectorAll<HTMLElement>('h2'))
    .map(element => cleanText(element.textContent))
    .find(text => text && /^Search Results/i.test(text))
  const count = resultsHeading?.match(/\((\d+)\s+found\)/i)?.[1]
  const state = count !== undefined
    ? `${count} result${count === '1'
      ? ''
      : 's'} for "${query}"`
    : `Searching for "${query}"`

  setBrowsing(data, 'Torrent Search', state, Assets.Search, 'Searching')
}

function applyMyList(data: PresenceData): void {
  const bodyText = cleanText(document.body?.textContent) ?? ''
  const signedOut = /Authentication is Required/i.test(bodyText)

  setBrowsing(
    data,
    'My List',
    signedOut ? 'Sign in to view your saved titles' : 'Viewing saved movies & TV shows',
    Assets.Viewing,
    'Browsing',
  )
}

presence.on('UpdateData', async () => {
  const generation = ++updateGeneration
  const locationKey = getLocationKey()
  const { pathname, href, search } = document.location
  const path = pathname.replace(/\/+$/, '') || '/'
  const params = new URLSearchParams(search)
  const data: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  const modal = parseModal(params.get('m'))

  if (modal) {
    resetVideoState()
    applyModal(data, modal, href)
  }
  else if (path === '/play') {
    if (!(await applyPlay(data, params, generation, locationKey)))
      return
  }
  else {
    resetVideoState()

    switch (path) {
      case '/':
        setBrowsing(data, 'Browsing 1Flow', 'Movies, TV shows, live TV & sports', Assets.Viewing, 'Browsing')
        break
      case '/movies':
        setBrowsing(data, 'Browsing Movies', 'Popular & new films on 1Flow', Assets.Search, 'Browsing')
        break
      case '/tv-shows':
        setBrowsing(data, 'Browsing TV Shows', 'Popular & new series on 1Flow', Assets.Search, 'Browsing')
        break
      case '/search':
        applySearch(data, params)
        break
      case '/torrent':
        applyTorrent(data, params)
        break
      case '/games':
        applyGames(data, params, href)
        break
      case '/live-tv':
        applyLiveTv(data, href)
        break
      case '/sports':
        applySports(data, href)
        break
      case '/browse-by-languages':
        setBrowsing(data, 'Browse by Language', 'Discover movies & TV shows by language', Assets.Search, 'Browsing')
        break
      case '/my-list':
        applyMyList(data)
        break
      default:
        setBrowsing(data, 'Browsing 1Flow', undefined, Assets.Search, 'Browsing')
    }
  }

  presence.setActivity(data)
})
