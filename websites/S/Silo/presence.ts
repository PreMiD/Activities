import { ActivityType, Assets } from 'premid'

const SILO_URL = 'siloserver.org'
const WATCH_PATH = /^\/watch\/([^/?#]+)/
const ITEM_PATH = /^\/item\/([^/?#]+)/
// Discord draws the large image on a 600 px square and doubles it on hi-dpi
// screens. Ask the server for a big render so the card stays sharp.
const POSTER_WIDTH = 2000
const STORAGE_KEY = 'PMD_Silo_media'
const SERVER_KEY_PREFIX = 'PMD_Silo_server_'
const MAX_ENTRIES = 40
const ENTRY_TTL = 12 * 60 * 60 * 1000
const SETTINGS_TTL = 5000
const POSTER_RANK_PORTRAIT = 2
const POSTER_RANK_UNKNOWN = 1
const POSTER_RANK_WIDE = 0

const presence = new Presence({
  clientId: '1581696496112500958',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.imgur.com/ENJg90Q.png',
}

interface Messages {
  home: string
  search: string
  movies: string
  series: string
  library: string
  requests: string
  calendar: string
  collections: string
  season: string
  episode: string
  seriesLabel: string
  movieLabel: string
  browsing: string
  titlePage: string
}

const MESSAGES_EN: Messages = {
  home: 'Home',
  search: 'Searching',
  movies: 'Movies',
  series: 'Series',
  library: 'Library',
  requests: 'Requests',
  calendar: 'Calendar',
  collections: 'Collections',
  season: 'Season',
  episode: 'Episode',
  seriesLabel: 'Series',
  movieLabel: 'Movie',
  browsing: 'Browsing Silo',
  titlePage: 'Viewing a title',
}

const MESSAGES_FR: Messages = {
  home: 'Page d\'accueil',
  search: 'Recherche',
  movies: 'Films',
  series: 'Séries',
  library: 'Bibliothèque',
  requests: 'Demandes',
  calendar: 'Calendrier',
  collections: 'Collections',
  season: 'Saison',
  episode: 'Épisode',
  seriesLabel: 'Série',
  movieLabel: 'Film',
  browsing: 'Navigue sur Silo',
  titlePage: 'Regarde une fiche',
}

function isOfficialSite(): boolean {
  return document.location.host.toLowerCase() === SILO_URL
}

function detectLanguage(): string {
  // Silo puts the interface language on <html lang>, which is what the user sees.
  const htmlLanguage = document.documentElement.lang.slice(0, 2).toLowerCase()
  if (htmlLanguage === 'fr') {
    return 'fr'
  }
  if (htmlLanguage) {
    return 'en'
  }

  const browserLanguage = (navigator.language || 'en').slice(0, 2).toLowerCase()
  return browserLanguage === 'fr'
    ? 'fr'
    : 'en'
}

function messagesFor(lang: string | undefined): Messages {
  return lang === 'fr'
    ? MESSAGES_FR
    : MESSAGES_EN
}

async function getStrings() {
  return presence.getStrings({
    play: 'general.playing',
    pause: 'general.paused',
    browsing: 'general.browsing',
    search: 'general.search',
    watchingMovie: 'general.watchingMovie',
    watchingSeries: 'general.watchingSeries',
  })
}

let resolvedStrings: Awaited<ReturnType<typeof getStrings>>

async function getResolvedStrings() {
  if (!resolvedStrings) {
    resolvedStrings = await getStrings()
  }
  return resolvedStrings
}

interface Settings {
  lang: string
  privacy: boolean
  showCover: boolean
  showBrowsingStatus: boolean
  showSmallImages: boolean
  showMediaTimestamps: boolean
  showTimestamps: boolean
}

let settingsCache: Settings | null = null
let settingsFetchedAt = 0

async function getSettings(): Promise<Settings> {
  const now = Date.now()
  if (settingsCache && now - settingsFetchedAt < SETTINGS_TTL) {
    return settingsCache
  }

  const [
    lang,
    privacy,
    showCover,
    showBrowsingStatus,
    showSmallImages,
    showMediaTimestamps,
    showTimestamps,
  ] = await Promise.all([
    presence.getSetting<string>('lang').catch(() => detectLanguage()),
    // A failed read must not turn Privacy Mode off: keep the last value, or
    // stay private until a read succeeds. An explicit false still turns it off.
    presence.getSetting<boolean>('privacy').catch(() => settingsCache?.privacy ?? true),
    presence.getSetting<boolean>('showCover').catch(() => true),
    presence.getSetting<boolean>('showBrowsingStatus').catch(() => true),
    presence.getSetting<boolean>('showSmallImages').catch(() => true),
    presence.getSetting<boolean>('showMediaTimestamps').catch(() => true),
    presence.getSetting<boolean>('showTimestamps').catch(() => true),
  ])

  const normalizedLang = (lang ?? '').slice(0, 2).toLowerCase()

  settingsCache = {
    lang: normalizedLang === 'fr' || normalizedLang === 'en'
      ? normalizedLang
      : detectLanguage(),
    // A setting the extension does not know yet resolves to null, not to the
    // default. Treat null as the default value of the metadata.
    privacy: privacy ?? false,
    showCover: showCover ?? true,
    showBrowsingStatus: showBrowsingStatus ?? true,
    showSmallImages: showSmallImages ?? true,
    showMediaTimestamps: showMediaTimestamps ?? true,
    showTimestamps: showTimestamps ?? true,
  }
  settingsFetchedAt = now

  return settingsCache
}

/* -------------------------------------------------------------------------- */
/* What the presence knows about each title, learned while the user browses     */
/* -------------------------------------------------------------------------- */

interface MediaInfo {
  title?: string
  seriesTitle?: string
  season?: number
  episode?: number
  poster?: string
  posterRank: number
  kind?: 'movie' | 'episode' | 'audiobook' | 'ebook'
  updatedAt: number
}

let mediaStore: Record<string, MediaInfo> | null = null
let storeDirty = false

function loadStore(): Record<string, MediaInfo> {
  if (mediaStore) {
    return mediaStore
  }

  try {
    mediaStore = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, MediaInfo>
  }
  catch {
    mediaStore = {}
  }

  return mediaStore
}

function saveStore() {
  if (!storeDirty || !mediaStore) {
    return
  }

  try {
    const entries = Object.entries(mediaStore)
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .slice(0, MAX_ENTRIES)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)))
    storeDirty = false
  }
  catch {
    // Storage full or unavailable.
  }
}

/**
 * The server name is the part after the separator in the tab title, or the
 * whole tab title when the page label is empty. It is never a title.
 */
let cachedServerName: string | null | undefined

function serverName(): string | null {
  if (cachedServerName !== undefined) {
    return cachedServerName
  }

  const key = `${SERVER_KEY_PREFIX}${document.location.host}`
  const raw = document.title.trim()
  const separator = raw.lastIndexOf(' · ')
  let name = separator > 0
    ? normalizeText(raw.slice(separator + 3))
    : normalizeText(raw)

  if (name) {
    try {
      localStorage.setItem(key, name)
    }
    catch {
      // Storage full or unavailable.
    }
  }
  else {
    try {
      name = normalizeText(localStorage.getItem(key))
    }
    catch {
      name = null
    }
  }

  cachedServerName = name
  return name
}

function isServerName(value: string | undefined): boolean {
  if (!value) {
    return false
  }

  return value.toLowerCase() === serverName()?.toLowerCase()
}

function mediaInfoFor(contentId: string | null): MediaInfo | null {
  if (!contentId) {
    return null
  }

  const info = loadStore()[contentId]
  if (!info) {
    return null
  }

  if (Date.now() - info.updatedAt > ENTRY_TTL) {
    delete loadStore()[contentId]
    storeDirty = true
    return null
  }

  return info
}

function rememberMedia(contentId: string | null, patch: Partial<MediaInfo>) {
  if (!contentId) {
    return
  }

  const store = loadStore()
  const current = store[contentId] ?? { posterRank: -1, updatedAt: 0 }

  // A poster beats a wide still or a backdrop, never the opposite. The URL and
  // its rank move together, so a rejected candidate cannot replace the image.
  const { poster: candidate, posterRank: candidateRank, ...rest } = patch
  const rank = candidateRank ?? -1
  const keepCandidate = candidate != null && rank >= current.posterRank

  store[contentId] = {
    ...current,
    ...rest,
    ...(rest.title && isServerName(rest.title)
      ? { title: undefined }
      : {}),
    ...(rest.seriesTitle && isServerName(rest.seriesTitle)
      ? { seriesTitle: undefined }
      : {}),
    ...(keepCandidate && candidate
      ? { poster: candidate, posterRank: rank }
      : {}),
    updatedAt: Date.now(),
  }
  storeDirty = true
}

/* -------------------------------------------------------------------------- */
/* Reading the page                                                            */
/* -------------------------------------------------------------------------- */

function safeDecode(value: string | undefined): string | null {
  if (!value) {
    return null
  }

  try {
    return decodeURIComponent(value)
  }
  catch {
    return value
  }
}

function contentIdFromPath(pattern: RegExp): string | null {
  return safeDecode(pattern.exec(document.location.pathname)?.[1])
}

function idFromHref(href: string | null): string | null {
  if (!href) {
    return null
  }

  return safeDecode(/^\/(?:item|watch)\/([^/?#]+)/.exec(href)?.[1])
}

function normalizeText(value: string | null | undefined): string | null {
  const text = value?.replace(/\s+/g, ' ').trim()
  if (!text || text.length > 140) {
    return null
  }
  return text
}

/**
 * Server image URLs carry the render width in the query. A page thumbnail
 * keeps a small one, so lift every width it knows.
 */
function upscaleImage(url: string | null): string | null {
  if (!url || !url.includes('/api/')) {
    return url
  }

  try {
    const parsed = new URL(url, document.location.href)
    let touched = false

    for (const key of [
      'poster_width',
      'width',
      'w',
      'size',
      'max_width',
    ]) {
      const value = parsed.searchParams.get(key)
      if (value && /^\d+$/.test(value) && Number(value) < POSTER_WIDTH) {
        parsed.searchParams.set(key, String(POSTER_WIDTH))
        touched = true
      }
    }

    return touched ? parsed.href : url
  }
  catch {
    return url
  }
}

function absoluteUrl(src: string | null | undefined): string | null {
  if (!src) {
    return null
  }

  try {
    const url = new URL(src, document.location.href)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null
    }
    return url.href
  }
  catch {
    return null
  }
}

const DECORATIVE_IMAGE = /backdrop|fanart|avatar|logo|icon|brand|poster-placeholder/i
const ACTION_LABEL = /^(?:play|watch|lecture|regarder|voir|lire|read|continue|reprendre|ajouter|add|ouvrir|open)$/i
const SEASON_EPISODE = /\bS(\d{1,2})\s*(?:[.·:-]\s*)?E(\d{1,3})\b/i
const SEASON_WORD_EPISODE = /\b(?:Saison|Season)\s*(\d{1,2})\b\D{0,12}\b(?:Épisode|Episode)\s*(\d{1,3})\b/i

function isDecorativeImage(img: HTMLImageElement, src: string): boolean {
  return DECORATIVE_IMAGE.test(`${src} ${img.className} ${img.alt}`)
}

function imageRank(img: HTMLImageElement): number {
  const rect = img.getBoundingClientRect()
  const width = rect.width || img.naturalWidth
  const height = rect.height || img.naturalHeight
  if (!width || !height) {
    return POSTER_RANK_UNKNOWN
  }
  return height / width > 1.1
    ? POSTER_RANK_PORTRAIT
    : POSTER_RANK_WIDE
}

function isChromeImage(img: HTMLImageElement): boolean {
  return !!img.closest('header, nav, aside, [role="banner"], [role="navigation"]')
}

function artworkInside(element: ParentNode): { url: string, rank: number } | null {
  for (const img of element.querySelectorAll<HTMLImageElement>('img')) {
    const raw = img.currentSrc || img.src
    const url = absoluteUrl(raw)
    if (!url || /\.svg(?:$|\?)/i.test(raw) || isDecorativeImage(img, raw)) {
      continue
    }
    if (isChromeImage(img) || isServerName(img.alt)) {
      continue
    }
    if (img.naturalWidth > 0 && img.naturalWidth < 80) {
      continue
    }
    return {
      url,
      rank: imageRank(img),
    }
  }

  for (const node of element.querySelectorAll<HTMLElement>('[style]')) {
    const match = node.style.backgroundImage?.match(/url\(["']?([^"')]+)["']?\)/)
    const url = absoluteUrl(match?.[1])
    if (url) {
      return { url, rank: POSTER_RANK_UNKNOWN }
    }
  }

  return null
}

/** "Demon Slayer S01E03 Le sabre" -> series, season and episode. */
function parseEpisodeTitle(title: string): { seriesTitle?: string, season?: number, episode?: number } {
  const match = SEASON_EPISODE.exec(title) ?? SEASON_WORD_EPISODE.exec(title)
  if (!match) {
    return {}
  }

  const seriesTitle = normalizeText(title.slice(0, match.index).replace(/[-–·:]\s*$/, ''))

  return {
    ...(seriesTitle
      ? { seriesTitle }
      : {}),
    season: Number(match[1]),
    episode: Number(match[2]),
  }
}

/** The page tab title is "Item Title · Server Name". */
function pageTitle(): string | null {
  const raw = document.title.trim()
  const serverSep = raw.lastIndexOf(' · ')
  if (serverSep <= 0) {
    return null
  }

  return normalizeText(raw.slice(0, serverSep))
}

const playbackSamples = new Map<string, { time: number, at: number }>()
const pauseTimes = new WeakMap<HTMLMediaElement, number>()

/** Remember when this element paused, so old progress cannot undo it. */
function notePause(element: HTMLMediaElement) {
  if (element.dataset.siloPresencePause) {
    return
  }

  element.dataset.siloPresencePause = '1'
  element.addEventListener('pause', () => pauseTimes.set(element, Date.now()))
  element.addEventListener('play', () => pauseTimes.delete(element))
}

/**
 * Some players report a pause while the picture still advances: a segment
 * change, a background handoff or a seek. Real progress wins over the flag.
 */
function playbackIsPaused(element: HTMLMediaElement, key: string | null): boolean {
  notePause(element)

  if (!element.paused) {
    if (key) {
      playbackSamples.set(key, {
        time: element.currentTime,
        at: Date.now(),
      })
    }
    return false
  }

  if (!key) {
    return true
  }

  const now = Date.now()
  const previous = playbackSamples.get(key)
  playbackSamples.set(key, { time: element.currentTime, at: now })

  // Progress only counts when it happened after the pause: a sample taken
  // before the pause must not keep the timer running.
  const pausedAt = pauseTimes.get(element)
  const advanced = previous
    && element.currentTime > previous.time + 0.3
    && now - previous.at < 5 * 60 * 1000
    && (!pausedAt || previous.at > pausedAt)

  return !advanced
}

function mediaArea(element: HTMLMediaElement): number {
  const rect = element.getBoundingClientRect()
  return Math.max(0, rect.width) * Math.max(0, rect.height)
}

/** The player can live in the page or in a frame of the same site. */
function mediaElements(): HTMLMediaElement[] {
  const elements = [
    ...document.querySelectorAll<HTMLMediaElement>('video, audio'),
  ]

  for (const frame of document.querySelectorAll<HTMLIFrameElement>('iframe')) {
    try {
      elements.push(
        ...(frame.contentDocument?.querySelectorAll<HTMLMediaElement>('video, audio')
          ?? []),
      )
    }
    catch {
      // Another origin: the frame is not readable.
    }
  }

  return elements
}

function currentMediaElement(): HTMLMediaElement | null {
  const elements = mediaElements()
  if (elements.length === 0) {
    return null
  }
  if (elements.length === 1) {
    return elements[0] ?? null
  }

  // Silo can mount more than one element: a hidden preview, a background
  // handoff, or the main player. The one that plays is what the user watches,
  // so a paused element must never win over a running one.
  const playing = elements.filter(
    element => !element.paused && !element.ended && element.readyState >= 2,
  )
  const pool = playing.length > 0
    ? playing
    : elements

  // The biggest element is the player the user looks at. A small preview that
  // is also playing must not win: it sits at 0 while the film runs.
  const score = (element: HTMLMediaElement) =>
    mediaArea(element) * 100
    + (Number.isFinite(element.currentTime)
      ? element.currentTime
      : 0)

  return pool.reduce((best, element) =>
    score(element) > score(best)
      ? element
      : best,
  )
}

/* -------------------------------------------------------------------------- */
/* Harvesting                                                                  */
/* -------------------------------------------------------------------------- */

/** Cards on Home, libraries, search and the title page. */
function harvestCards() {
  const anchors = document.querySelectorAll<HTMLAnchorElement>(
    'a[href*="/item/"], a[href*="/watch/"]',
  )

  for (const anchor of anchors) {
    const contentId = idFromHref(anchor.getAttribute('href'))
    if (!contentId) {
      continue
    }

    const label = normalizeText(anchor.getAttribute('aria-label'))
      ?? normalizeText(anchor.textContent)

    if (label && !ACTION_LABEL.test(label)) {
      rememberMedia(contentId, {
        title: label,
        ...parseEpisodeTitle(label),
      })
    }
  }
}

/** The title page shows the poster and the name of the title in its hero. */
function harvestTitlePage() {
  const contentId = contentIdFromPath(ITEM_PATH)
  if (!contentId) {
    return
  }

  const hero = document.querySelector<HTMLElement>('.item-detail-hero')
  if (!hero) {
    return
  }

  const posterImg = hero.querySelector<HTMLImageElement>('img.media-card-image')
    ?? [
      ...hero.querySelectorAll<HTMLImageElement>('img'),
    ]
      .find(img => imageRank(img) === POSTER_RANK_PORTRAIT)
  const poster = posterImg
    ? absoluteUrl(posterImg.currentSrc || posterImg.src)
    : null
  const rank = posterImg
    ? imageRank(posterImg)
    : POSTER_RANK_WIDE
  const heading = normalizeText(hero.querySelector('h1')?.textContent)

  rememberMedia(contentId, {
    ...(heading
      ? { title: heading }
      : {}),
    ...(poster
      ? { poster, posterRank: rank }
      : {}),
  })

  // An episode page names its series in the breadcrumb, which the tab title
  // and the episode title never do. Without it, no series poster is possible.
  const ancestors = document.querySelectorAll<HTMLAnchorElement>('nav a[href^="/item/"]')
  for (const anchor of ancestors) {
    const label = normalizeText(anchor.textContent)
    if (!label || /^(?:saison|season|s)\s*\d+$/i.test(label)) {
      continue
    }

    rememberMedia(contentId, { seriesTitle: label, kind: 'episode' })
    break
  }

  // A series page lists its episodes as wide stills. Those episodes take the
  // series poster and the series name, not a cropped still or a cast photo.
  if (!poster || rank !== POSTER_RANK_PORTRAIT || !heading) {
    return
  }

  for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a[href*="/item/"]')) {
    const episodeId = idFromHref(anchor.getAttribute('href'))
    if (!episodeId || episodeId === contentId) {
      continue
    }

    // Only a real portrait poster means a different title. A lazy still has
    // no measurable size yet, so it counts as an episode of this series.
    if (artworkInside(anchor)?.rank === POSTER_RANK_PORTRAIT) {
      continue
    }

    rememberMedia(episodeId, {
      seriesTitle: heading,
      poster,
      posterRank: POSTER_RANK_UNKNOWN,
      kind: 'episode',
    })
  }
}

/** While a title loads, the player draws its backdrop behind a spinner. */
function harvestPlayerArtwork() {
  const contentId = contentIdFromPath(WATCH_PATH)
  if (!contentId) {
    return
  }

  const img = document.querySelector<HTMLImageElement>('img.hud-loading-backdrop')
  const poster = absoluteUrl(img?.currentSrc || img?.src)
  if (poster) {
    rememberMedia(contentId, { poster, posterRank: POSTER_RANK_WIDE })
  }

  const title = pageTitle()
  if (title) {
    rememberMedia(contentId, {
      title,
      ...parseEpisodeTitle(title),
    })
  }
}

function harvest() {
  harvestCards()
  harvestTitlePage()
  harvestPlayerArtwork()
  saveStore()
}

/**
 * Last resort on the player page: the largest image that looks like artwork.
 */
function findFallbackPoster(): string | null {
  let best: string | null = null
  let bestRank = POSTER_RANK_UNKNOWN

  for (const img of document.querySelectorAll<HTMLImageElement>('img')) {
    const raw = img.currentSrc || img.src
    const url = absoluteUrl(raw)
    if (!url || raw.includes('data:') || isDecorativeImage(img, raw)) {
      continue
    }
    if (isChromeImage(img) || isServerName(img.alt)) {
      continue
    }

    const rank = imageRank(img)
    if (rank > bestRank) {
      bestRank = rank
      best = url
    }
  }

  return best
}

/* -------------------------------------------------------------------------- */
/* Silo API: the only place that knows the series, the season and the poster   */
/* -------------------------------------------------------------------------- */

interface ApiWatchInfo {
  title?: string
  seriesTitle?: string
  seriesId?: string
  season?: number
  episode?: number
  duration?: number
  poster?: string
  kind?: 'movie' | 'episode' | 'audiobook' | 'ebook'
}

const REFRESH_TOKEN_KEY = 'refresh_token'
const PROFILE_TOKEN_KEY = 'profile_token'
const PROFILE_ID_KEY = 'profile_id'
const TAB_PROFILE_PREFIX = 'silo-tab-profile:'
const API_TTL = 5 * 60 * 1000

const API_FAILURE_TTL = 10 * 60 * 1000

let apiAccessToken: string | null = null
let apiTokenExpiry = 0
let apiRefresh: Promise<string | null> | null = null
let apiFailedAt = 0
const apiCache = new Map<string, { info: ApiWatchInfo | null, at: number }>()
const seriesPosterCache = new Map<string, { url: string | null, at: number }>()

function readStorage(area: Storage | undefined, key: string): string | null {
  try {
    return area?.getItem(key) ?? null
  }
  catch {
    return null
  }
}

/** The app stores the profile in the tab when the browser asks who is watching. */
function profileValue(key: string): string | null {
  return readStorage(sessionStorage, `${TAB_PROFILE_PREFIX}${key}`)
    ?? readStorage(sessionStorage, key)
    ?? readStorage(localStorage, key)
}

/**
 * Exchange the session the app already saved for a short-lived access token.
 * Silo keeps its access token in memory only, so this is the one way to read
 * the title, the series and the poster of what is playing.
 */
async function siloAccessToken(): Promise<string | null> {
  if (apiAccessToken && Date.now() < apiTokenExpiry) {
    return apiAccessToken
  }

  if (apiRefresh) {
    return apiRefresh
  }

  if (Date.now() - apiFailedAt < API_FAILURE_TTL) {
    return null
  }

  // Read the token before taking the slot: a missing token must not leave a
  // resolved promise behind for the rest of the session.
  const refreshToken = readStorage(localStorage, REFRESH_TOKEN_KEY)
  if (!refreshToken) {
    apiFailedAt = Date.now()
    return null
  }

  apiRefresh = (async () => {
    try {
      const response = await fetch('/api/v2/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      })

      if (!response.ok) {
        apiFailedAt = Date.now()
        return null
      }

      const data = await response.json() as {
        access_token?: string
        refresh_token?: string
        expires_in?: number
      }

      if (!data.access_token) {
        apiFailedAt = Date.now()
        return null
      }

      apiAccessToken = data.access_token
      apiTokenExpiry = Date.now() + Math.max(60, (data.expires_in ?? 3600) - 120) * 1000

      // The server rotates the token pair. Keep the stored one usable by the app.
      if (data.refresh_token) {
        try {
          localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token)
        }
        catch {
          // Storage full or unavailable.
        }
      }

      return apiAccessToken
    }
    catch {
      apiFailedAt = Date.now()
      return null
    }
    finally {
      apiRefresh = null
    }
  })()

  return apiRefresh
}

function apiInfoFromJson(json: Record<string, unknown>): ApiWatchInfo {
  const poster = typeof json.poster_url === 'string'
    ? upscaleImage(absoluteUrl(json.poster_url))
    : null
  const type = typeof json.type === 'string'
    ? json.type
    : ''

  return {
    ...(typeof json.title === 'string'
      ? { title: json.title }
      : {}),
    ...(typeof json.series_title === 'string'
      ? { seriesTitle: json.series_title }
      : {}),
    ...(typeof json.series_id === 'string'
      ? { seriesId: json.series_id }
      : {}),
    ...(typeof json.season_number === 'number'
      ? { season: json.season_number }
      : {}),
    ...(typeof json.episode_number === 'number'
      ? { episode: json.episode_number }
      : {}),
    ...(typeof json.duration_seconds === 'number' && json.duration_seconds > 0
      ? { duration: json.duration_seconds }
      : typeof json.duration === 'number' && json.duration > 0
        ? { duration: json.duration }
        : {}),
    ...(poster
      ? { poster }
      : {}),
    ...(type === 'movie' || type === 'episode' || type === 'audiobook' || type === 'ebook'
      ? { kind: type }
      : {}),
  }
}

async function apiHeaders(): Promise<Record<string, string> | null> {
  const token = await siloAccessToken()
  if (!token) {
    return null
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
  const profileId = profileValue(PROFILE_ID_KEY)
  const profileToken = profileValue(PROFILE_TOKEN_KEY)
  if (profileId) {
    headers['X-Profile-Id'] = profileId
  }
  if (profileToken) {
    headers['X-Profile-Token'] = profileToken
  }

  return headers
}

/** A series is not playable, so its poster comes from the catalog entry. */
async function fetchSeriesPoster(seriesId: string): Promise<string | null> {
  const cached = seriesPosterCache.get(seriesId)
  if (cached && Date.now() - cached.at < API_TTL) {
    return cached.url
  }

  const headers = await apiHeaders()
  if (!headers) {
    return null
  }

  try {
    const response = await fetch(
      `/api/v2/catalog/items/${encodeURIComponent(seriesId)}?poster_width=${POSTER_WIDTH}`,
      { headers, credentials: 'same-origin' },
    )

    const url = response.ok
      ? upscaleImage(
          absoluteUrl((await response.json() as { poster_url?: string }).poster_url),
        )
      : null

    seriesPosterCache.set(seriesId, {
      url,
      at: Date.now(),
    })
    return url
  }
  catch {
    seriesPosterCache.set(seriesId, {
      url: null,
      at: Date.now(),
    })
    return null
  }
}

async function fetchWatchInfo(contentId: string): Promise<ApiWatchInfo | null> {
  const cached = apiCache.get(contentId)
  if (cached && Date.now() - cached.at < API_TTL) {
    return cached.info
  }

  const headers = await apiHeaders()
  if (!headers) {
    return null
  }

  try {
    const response = await fetch(
      `/api/v2/watch/${encodeURIComponent(contentId)}?poster_width=${POSTER_WIDTH}`,
      { headers, credentials: 'same-origin' },
    )

    if (!response.ok) {
      // An authorization failure is not a missing title: do not cache it, so a
      // new token can recover on the next update.
      if (response.status === 401 || response.status === 403) {
        apiAccessToken = null
        return null
      }
      if (apiCache.size > 20) {
        apiCache.clear()
      }
      apiCache.set(contentId, {
        info: null,
        at: Date.now(),
      })
      return null
    }

    const info = apiInfoFromJson(await response.json() as Record<string, unknown>)

    // The watch entry gives an episode's still. The poster of the series is
    // what a card in Discord should show.
    if (info.kind === 'episode' && info.seriesId) {
      const seriesPoster = await fetchSeriesPoster(info.seriesId)
      if (seriesPoster) {
        info.poster = seriesPoster
      }
    }

    if (apiCache.size > 20) {
      apiCache.clear()
    }
    apiCache.set(contentId, {
      info,
      at: Date.now(),
    })

    return info
  }
  catch {
    return null
  }
}

/* -------------------------------------------------------------------------- */
/* Presence data                                                               */
/* -------------------------------------------------------------------------- */

function posterFor(
  contentId: string | null,
  settings: Settings,
  watchInfo: ApiWatchInfo | null,
): string {
  if (!settings.showCover || settings.privacy) {
    return ActivityAssets.Logo
  }

  return upscaleImage(
    watchInfo?.poster
    ?? mediaInfoFor(contentId)?.poster
    ?? findFallbackPoster(),
  )
  ?? ActivityAssets.Logo
}

function titleFor(contentId: string | null): string | null {
  const info = mediaInfoFor(contentId)

  return pageTitle()
    ?? (isServerName(info?.title)
      ? null
      : info?.title)
    ?? (isServerName(info?.seriesTitle)
      ? null
      : info?.seriesTitle)
    ?? null
}

/** A duration seen once stays known, even when the server stops sending it. */
const durationCache = new Map<string, number>()

function toSeconds(text: string): number {
  const parts = text.split(':').map(Number)
  if (parts.some(part => !Number.isFinite(part))) {
    return Number.NaN
  }

  return parts.reduce((total, part) => total * 60 + part, 0)
}

/**
 * The player prints its own clock, like "1:05:09 / 2:00:02". That text is the
 * truth on screen, even when the media element reports position 0.
 */
function readPlayerTimes(): { current: number, duration: number } | null {
  const pair = /(\d{1,3}(?::\d{2}){1,2})\s*\/\s*(\d{1,3}(?::\d{2}){1,2})/

  const fromText = (text: string | null | undefined) => {
    if (!text) {
      return null
    }

    const trimmed = text.trim()
    if (trimmed.length > 200) {
      return null
    }

    const match = pair.exec(trimmed)
    if (!match) {
      return null
    }

    const current = toSeconds(match[1]!)
    const duration = toSeconds(match[2]!)
    if (!Number.isFinite(current) || !Number.isFinite(duration)) {
      return null
    }
    if (duration <= 0 || current < 0 || current > duration) {
      return null
    }

    return { current, duration }
  }

  for (const node of document.querySelectorAll('span, div, time, p')) {
    const found = fromText(node.textContent)
    if (found) {
      return found
    }
  }

  // The player can draw the whole bar in one container.
  return fromText(document.body?.textContent?.slice(0, 6000))
}

let playerTimes: {
  current: number
  duration: number
  at: number
  key: string | null
} | null = null

/** Position in seconds: the player clock first, then the media element. */
function playbackPosition(
  mediaElement: HTMLMediaElement,
  paused: boolean,
  contentId: string | null,
): number {
  const found = readPlayerTimes()
  if (found) {
    playerTimes = {
      ...found,
      at: Date.now(),
      key: contentId,
    }
  }

  // The clock belongs to one title: another title must not reuse it.
  const known = playerTimes?.key === contentId
    ? playerTimes
    : null
  if (known) {
    const drift = paused
      ? 0
      : (Date.now() - known.at) / 1000
    const position = known.current + drift
    if (position >= 0 && position < known.duration) {
      return position
    }
  }

  const raw = mediaElement.currentTime
  return Number.isFinite(raw)
    ? Math.max(0, raw)
    : 0
}

/**
 * The player also shows the wall-clock end, like "Fin à 22:05". It is a last
 * resort, so it must stay close to the current position to be believable.
 */
function durationFromEndClock(currentTime: number): number | null {
  const text = document.body?.textContent ?? ''
  const match = /fin\s*(?:à|a)\s*(\d{1,2}):(\d{2})/i.exec(text.slice(0, 6000))
  if (!match || currentTime <= 0) {
    return null
  }

  const now = new Date()
  const end = new Date(now)
  end.setHours(Number(match[1]), Number(match[2]), 0, 0)

  const remaining = (end.getTime() - now.getTime()) / 1000
  if (!Number.isFinite(remaining) || remaining < 30 || remaining > 5 * 3600) {
    return null
  }

  return currentTime + remaining
}

/**
 * A transcoded stream often reports no duration, and Discord drops the progress
 * bar when the end date is missing. Try every source before giving up.
 */
function resolveDuration(
  mediaElement: HTMLMediaElement,
  contentId: string | null,
  watchInfo: ApiWatchInfo | null,
): number | null {
  const cached = contentId
    ? durationCache.get(contentId)
    : undefined
  const candidates = [
    mediaElement.duration,
    watchInfo?.duration,
    cached,
    ...mediaElements()
      .filter(element => element !== mediaElement)
      .map(element => element.duration),
  ]

  for (const value of candidates) {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      if (contentId) {
        durationCache.set(contentId, value)
      }
      return value
    }
  }

  const fromText = readPlayerTimes()?.duration
    ?? (playerTimes?.key === contentId
      ? playerTimes.duration
      : null)
    ?? null
  if (fromText) {
    if (contentId) {
      durationCache.set(contentId, fromText)
    }
    return fromText
  }

  const fromEndClock = durationFromEndClock(mediaElement.currentTime)
  if (fromEndClock) {
    if (contentId) {
      durationCache.set(contentId, fromEndClock)
    }
    return fromEndClock
  }

  return null
}

function applyPlaybackIcons(
  presenceData: MediaPresenceData,
  mediaElement: HTMLMediaElement,
  settings: Settings,
  paused: boolean,
  contentId: string | null,
  watchInfo: ApiWatchInfo | null,
) {
  if (settings.showSmallImages) {
    presenceData.smallImageKey = paused ? Assets.Pause : Assets.Play
    presenceData.smallImageText = paused
      ? resolvedStrings.pause
      : resolvedStrings.play
  }

  // Privacy Mode hides the title, so it hides the position too.
  if (!settings.showMediaTimestamps || paused || settings.privacy) {
    return
  }

  const now = Math.floor(Date.now() / 1000)
  const currentTime = playbackPosition(mediaElement, paused, contentId)
  presenceData.startTimestamp = now - Math.floor(currentTime)

  const duration = resolveDuration(mediaElement, contentId, watchInfo)

  // Discord hides the bar when the end is already past, so keep it future.
  if (duration && duration > currentTime + 1) {
    presenceData.endTimestamp = presenceData.startTimestamp + Math.floor(duration)
  }
}

async function buildPlaybackPresence(
  mediaElement: HTMLMediaElement,
  contentId: string | null,
  settings: Settings,
  messages: Messages,
  watchInfo: ApiWatchInfo | null,
): Promise<MediaPresenceData> {
  const paused = playbackIsPaused(mediaElement, contentId)
  const info = mediaInfoFor(contentId)
  const title = watchInfo?.title ?? titleFor(contentId)
  const parsed = title
    ? parseEpisodeTitle(title)
    : {}
  const seriesTitle = watchInfo?.seriesTitle ?? info?.seriesTitle ?? parsed.seriesTitle
  const season = watchInfo?.season ?? info?.season ?? parsed.season
  const episode = watchInfo?.episode ?? info?.episode ?? parsed.episode
  const isEpisode = seriesTitle != null || season != null

  const poster = posterFor(contentId, settings, watchInfo)
  const presenceData: MediaPresenceData = {
    type: ActivityType.Watching,
    largeImageKey: poster,
  }

  if (settings.privacy) {
    presenceData.details = paused
      ? resolvedStrings.pause
      : isEpisode ? resolvedStrings.watchingSeries : resolvedStrings.watchingMovie
    applyPlaybackIcons(presenceData, mediaElement, settings, paused, contentId, watchInfo)
    return presenceData
  }

  if (title) {
    presenceData.largeImageText = title
    presenceData.details = title
  }
  else {
    presenceData.details = paused
      ? resolvedStrings.pause
      : isEpisode ? resolvedStrings.watchingSeries : resolvedStrings.watchingMovie
  }

  if (paused) {
    presenceData.state = resolvedStrings.pause
  }
  else if (seriesTitle && season != null && episode != null) {
    presenceData.state = `${seriesTitle} • ${messages.season} ${season} • ${messages.episode} ${episode}`
  }
  else if (seriesTitle) {
    presenceData.state = seriesTitle
  }

  applyPlaybackIcons(presenceData, mediaElement, settings, paused, contentId, watchInfo)

  return presenceData
}

function browsingSection(path: string, messages: Messages): string {
  if (path === '/' || path === '') {
    return messages.home
  }
  if (path.includes('search')) {
    return messages.search
  }
  if (path.startsWith('/movies') || path.includes('movies')) {
    return messages.movies
  }
  if (path.startsWith('/series') || path.includes('series')) {
    return messages.series
  }
  if (path.startsWith('/requests')) {
    return messages.requests
  }
  if (path.startsWith('/calendar')) {
    return messages.calendar
  }
  if (path.startsWith('/collections')) {
    return messages.collections
  }
  return messages.library
}

async function buildBrowsingPresence(
  settings: Settings,
  messages: Messages,
): Promise<PresenceData | null> {
  if (!settings.showBrowsingStatus) {
    return null
  }

  const path = document.location.pathname.toLowerCase()
  const isSearch = path.includes('search')
  const itemTitle = contentIdFromPath(ITEM_PATH)
    ? mediaInfoFor(contentIdFromPath(ITEM_PATH))?.title
    : null
  const heading = itemTitle ? messages.titlePage : messages.browsing

  const presenceData: PresenceData = {
    details: settings.privacy ? resolvedStrings.browsing : heading,
    largeImageKey: ActivityAssets.Logo,
  }

  if (settings.showTimestamps) {
    presenceData.startTimestamp = browsingTimestamp
  }

  if (!settings.privacy) {
    presenceData.state = browsingSection(path, messages)
  }

  if (isSearch && settings.showSmallImages) {
    presenceData.smallImageKey = Assets.Search
    presenceData.smallImageText = resolvedStrings.search
  }

  return presenceData
}

/* -------------------------------------------------------------------------- */
/* Updates                                                                     */
/* -------------------------------------------------------------------------- */

let lastSignature = ''
let updateRun = 0

/**
 * PreMiD asks for new data on navigation only. A play or a pause inside the
 * page would never reach Discord, so the card keeps the old state and the
 * timer runs on. Each playback change re-sends the card instead.
 */
function watchPlaybackEvents() {
  for (const element of mediaElements()) {
    if (element.dataset.siloPresenceEvents) {
      continue
    }

    element.dataset.siloPresenceEvents = '1'
    for (const event of [
      'play',
      'pause',
      'playing',
      'seeked',
      'ended',
    ]) {
      element.addEventListener(event, () => {
        lastSignature = ''
        void updatePresence()
      })
    }
  }
}

function signatureOf(data: PresenceData): string {
  const round = (value?: number | Date | null) => {
    if (typeof value === 'number') {
      return Math.round(value / 30)
    }
    return value
      ? String(value)
      : 0
  }

  return [
    data.details,
    data.state,
    data.largeImageKey,
    data.smallImageKey,
    round(data.startTimestamp),
    round(data.endTimestamp),
  ].join('|')
}

/** Do not let a slow request hold the card back. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => {
      setTimeout(resolve, ms, null)
    }),
  ])
}

async function updatePresence() {
  // A slow update must not overwrite a newer one: keep only the latest run.
  const run = ++updateRun
  await getResolvedStrings()
  const settings = await getSettings()
  const messages = messagesFor(settings.lang)
  if (run !== updateRun) {
    return
  }

  harvest()
  watchPlaybackEvents()

  // The official siloserver.org site is only marketing and docs.
  if (isOfficialSite()) {
    lastSignature = ''
    presence.clearActivity()
    return
  }

  const href = document.location.href
  const contentId = contentIdFromPath(WATCH_PATH)
  const mediaElement = currentMediaElement()
  // A slow request must not hold the card back: fall back to the page data.
  const watchInfo = contentId
    ? await withTimeout(fetchWatchInfo(contentId), 5000)
    : null
  if (run !== updateRun) {
    return
  }
  // The page can change during the request: start over for the new page.
  if (document.location.href !== href) {
    void updatePresence()
    return
  }

  let presenceData: PresenceData | null = null
  let isWatching = false

  if (mediaElement && WATCH_PATH.test(document.location.pathname)) {
    presenceData = await buildPlaybackPresence(mediaElement, contentId, settings, messages, watchInfo)
    isWatching = true
  }

  if (!presenceData) {
    presenceData = await buildBrowsingPresence(settings, messages)
  }

  if (run !== updateRun) {
    return
  }
  if (document.location.href !== href) {
    void updatePresence()
    return
  }

  if (!presenceData) {
    lastSignature = ''
    presence.clearActivity()
    return
  }

  // Only a browsing card gets the browsing clock. A watching card must not
  // show time spent on the page.
  if (
    !isWatching
    && settings.showTimestamps
    && !presenceData.startTimestamp
    && !presenceData.endTimestamp
  ) {
    presenceData.startTimestamp = browsingTimestamp
  }

  const signature = signatureOf(presenceData)
  if (signature === lastSignature) {
    return
  }
  lastSignature = signature

  presence.setActivity(presenceData)
}

presence.on('UpdateData', updatePresence)
// A late player mount or a missed event still gets a fresh card.
setInterval(() => {
  watchPlaybackEvents()
  void updatePresence()
}, 10000)

// The library can paint after the first update, and the user can move between
// pages without a reload, so keep collecting what the page shows.
setInterval(harvest, 5000)

// Rebuild marker: keeps metadata.json copied to dist after a settings change.
