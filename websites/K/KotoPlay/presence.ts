import { ActivityType, Assets, getTimestamps } from 'premid'

interface VideoState {
  currentTime?: number
  duration?: number
  paused?: boolean
  sampledAt?: number
}

interface WatchInfo {
  title?: string
  episode?: string
  episodeTitle?: string
  isMovie: boolean
  poster?: string
  listing?: [string, string]
  animeUrl?: string
}

const presence = new Presence({
  clientId: '1578962498697175180',
})

enum ActivityAssets {
  Logo = 'https://i.imgur.com/v30279A.png',
}

const VIDEO_TTL_MS = 12_000
const PARENT_MESSAGE_SOURCE = 'premid-kotoplay'

const DEFAULT_STRINGS = {
  play: 'Playing',
  pause: 'Paused',
  browse: 'Browsing...',
  episode: 'Episode',
  watchingAnime: 'Watching an anime',
  watchingMovie: 'Watching a movie',
  viewHome: 'Viewing home page',
  viewAnimeLabel: 'Viewing anime:',
  viewGenre: 'Viewing genre:',
  viewCategory: 'Viewing category:',
  viewPage: 'Viewing page:',
  viewMovie: 'Viewing movie:',
  viewAnime: 'View Anime',
  watchEpisode: 'Watch Episode',
  watchMovie: 'View Movie',
  searchFor: 'Searching for:',
  readingAPost: 'Reading a post',
  azList: 'A-Z List',
  latest: 'Latest Episodes',
  schedule: 'Release Schedule',
  watch2gether: 'Watch2gether',
  community: 'Community',
  subscriptions: 'My List',
  viewOn: 'View on {0}',
}

const ALLOWED_PLAYER_ORIGIN_RE = /^https?:\/\/(?:[^/]+\.)?(?:megaplay\.buzz|megacloud\.[^/]+|vidwish\.live|vidstream\.[^/]+)$/i

async function getStrings(): Promise<{ strings: typeof DEFAULT_STRINGS, loaded: boolean }> {
  try {
    const fetched = await Promise.race([
      presence.getStrings({
        play: 'general.playing',
        pause: 'general.paused',
        browse: 'general.browsing',
        episode: 'general.episode',
        watchingAnime: 'general.watchingAnime',
        watchingMovie: 'general.watchingMovie',
        viewHome: 'general.viewHome',
        viewAnimeLabel: 'general.viewAnime',
        viewGenre: 'general.viewGenre',
        viewCategory: 'general.viewCategory',
        viewPage: 'general.viewPage',
        viewMovie: 'general.viewMovie',
        viewAnime: 'general.buttonViewAnime',
        watchEpisode: 'general.buttonViewEpisode',
        watchMovie: 'general.buttonViewMovie',
        searchFor: 'general.searchFor',
        readingAPost: 'general.readingAPost',
        azList: 'KotoPlay.azList',
        latest: 'KotoPlay.latestRelease',
        schedule: 'KotoPlay.schedule',
        watch2gether: 'KotoPlay.watch2gether',
        community: 'KotoPlay.community',
        subscriptions: 'KotoPlay.subscriptions',
        viewOn: 'KotoPlay.view',
      }),
      new Promise<null>(resolve => window.setTimeout(resolve, 400, null)),
    ])

    const merged = { ...DEFAULT_STRINGS }
    let loaded = false
    if (fetched) {
      for (const [key, value] of Object.entries(fetched)) {
        if (typeof value === 'string' && value.trim()) {
          merged[key as keyof typeof DEFAULT_STRINGS] = value
          loaded = true
        }
      }
    }
    return { strings: merged, loaded }
  }
  catch {
    return {
      strings: { ...DEFAULT_STRINGS },
      loaded: false,
    }
  }
}

const confirmedSettings: Partial<Record<string, string | number | boolean>> = {}

async function getSetting<T extends string | number | boolean>(
  id: string,
  fallback: T,
  useCache = true,
): Promise<T> {
  const getFallback = () => useCache
    ? ((confirmedSettings[id] as T | undefined) ?? fallback)
    : fallback

  try {
    const sentinel = Symbol('timeout')
    const result = await Promise.race([
      presence.getSetting<T>(id),
      new Promise<typeof sentinel>(resolve => window.setTimeout(resolve, 400, sentinel)),
    ])
    if (result === sentinel || result === undefined || result === null)
      return getFallback()

    if (useCache)
      confirmedSettings[id] = result
    return result
  }
  catch {
    return getFallback()
  }
}

let strings: typeof DEFAULT_STRINGS = { ...DEFAULT_STRINGS }
let oldLang: string | null = null
let browsingTimestamp = Math.floor(Date.now() / 1000)
let lastRouteKey = `${document.location.pathname}${document.location.search}`
let iframeVideo: VideoState = {}
let messageVideo: VideoState = {}
let messagePaused: boolean | undefined

function cleanText(text: string | null | undefined): string | undefined {
  return text?.replace(/\s+/g, ' ').trim() || undefined
}

function truncate(text: string | undefined, maxLength = 128): string | undefined {
  if (!text)
    return undefined
  return text.length > maxLength
    ? `${text.slice(0, Math.max(0, maxLength - 3))}...`
    : text
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function formatSlug(slug: string | undefined): string | undefined {
  if (!slug)
    return undefined

  try {
    return decodeURIComponent(slug)
      .split(/[-_]+/)
      .filter(Boolean)
      .map(part => capitalize(part))
      .join(' ')
  }
  catch {
    return slug
  }
}

function getTimestampText(time: number): string {
  const totalSeconds = Math.max(0, Math.round(time))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (n: number) => (n < 10
    ? `0${n}`
    : `${n}`)

  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${minutes}:${pad(seconds)}`
}

function getMetaContent(name: string): string | undefined {
  return cleanText(
    document.querySelector<HTMLMetaElement>(`meta[property="${name}"], meta[name="${name}"]`)?.content,
  )
}

function getFreshVideo(state: VideoState): VideoState | undefined {
  if (!state.sampledAt || Date.now() - state.sampledAt > VIDEO_TTL_MS)
    return undefined

  if (!Number.isFinite(state.currentTime) && !Number.isFinite(state.duration))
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

function getExternalListing(): [string, string] | undefined {
  const malLink = document.querySelector<HTMLAnchorElement>('.d-links a[href*="myanimelist.net"]')
  if (malLink?.href)
    return ['MAL', malLink.href]

  const anilistLink = document.querySelector<HTMLAnchorElement>('.d-links a[href*="anilist.co"]')
  if (anilistLink?.href)
    return ['AniList', anilistLink.href]

  return undefined
}

function getWatchInfo(slug: string | undefined, pathEpisode: string | undefined): WatchInfo {
  const heading = document.querySelector<HTMLElement>('h1.at-wtitle')
  let title: string | undefined
  let episodeTitle: string | undefined

  if (heading) {
    const epSpan = heading.querySelector('.ep')
    const epSpanText = cleanText(epSpan?.textContent)
    const cloned = heading.cloneNode(true) as HTMLElement
    cloned.querySelector('.ep')?.remove()
    title = cleanText(cloned.textContent)

    if (epSpanText) {
      const colonIdx = epSpanText.indexOf(':')
      if (colonIdx >= 0)
        episodeTitle = cleanText(epSpanText.slice(colonIdx + 1))
    }
  }

  if (!title) {
    const docTitle = document.title
      .replace(/^Watch\s+/i, '')
      .replace(/\s+Episode\s+\d.*$/i, '')
      .replace(/\s*\|\s*KotoPlay\s*$/i, '')
    title = cleanText(docTitle)
  }

  const params = new URLSearchParams(document.location.search)
  const activeEp = document.querySelector<HTMLElement>('#at-eppanel a.active[data-ep]')?.dataset.ep
  const episode = cleanText(activeEp ?? pathEpisode ?? params.get('ep') ?? undefined)

  const ownerMeta = cleanText(document.querySelector('.at-owner .sb')?.textContent) ?? ''
  const gridType = cleanText(document.querySelector('.d-grid a[href^="browse?type="]')?.textContent) ?? ''
  const hasMultipleEpisodes = /\b(?:[2-9]|\d{2,})\s+episodes?\b/i.test(ownerMeta)
    || (episode !== undefined && episode !== '1')
  const isMovie = (/\bMovie\b/i.test(ownerMeta) || /^Movie$/i.test(gridType)) && !hasMultipleEpisodes

  const poster = document.querySelector<HTMLImageElement>('.at-owner .av img')?.src
    || getMetaContent('og:image')

  return {
    title: truncate(title),
    episode,
    episodeTitle: truncate(episodeTitle),
    isMovie,
    poster,
    listing: getExternalListing(),
    animeUrl: slug
      ? `${document.location.origin}/anime/${slug}`
      : undefined,
  }
}

presence.on('iFrameData', (data: unknown) => {
  const payload = data as VideoState | null
  if (!payload || typeof payload !== 'object')
    return

  iframeVideo = {
    currentTime: Number.isFinite(payload.currentTime)
      ? payload.currentTime
      : undefined,
    duration: Number.isFinite(payload.duration)
      ? payload.duration
      : undefined,
    paused: typeof payload.paused === 'boolean'
      ? payload.paused
      : undefined,
    sampledAt: Date.now(),
  }
})

function getResolvedVideoPosition(video: VideoState): number | undefined {
  if (typeof video.currentTime !== 'number' || !Number.isFinite(video.currentTime))
    return undefined
  if (video.paused || !video.sampledAt)
    return video.currentTime

  const elapsed = video.currentTime + Math.max(0, (Date.now() - video.sampledAt) / 1000)
  return typeof video.duration === 'number' && Number.isFinite(video.duration) && video.duration > 0
    ? Math.min(elapsed, video.duration)
    : elapsed
}

function getPlayerIframeOrigin(playerIframe: HTMLIFrameElement): string | undefined {
  if (!playerIframe.src)
    return undefined

  try {
    return new URL(playerIframe.src, document.location.href).origin
  }
  catch {
    return undefined
  }
}

window.addEventListener('message', (event) => {
  if (!event.origin || event.origin === 'null')
    return

  const playerIframe = document.querySelector<HTMLIFrameElement>('#at-iframe, .at-w2g-player iframe')
  if (!playerIframe?.contentWindow || event.source !== playerIframe.contentWindow)
    return

  const expectedOrigin = getPlayerIframeOrigin(playerIframe)
  if (expectedOrigin
    ? event.origin !== expectedOrigin
    : !ALLOWED_PLAYER_ORIGIN_RE.test(event.origin)) {
    return
  }

  try {
    let data = event.data as unknown
    if (typeof data === 'string')
      data = JSON.parse(data) as unknown

    if (!data || typeof data !== 'object')
      return

    const msg = data as Record<string, unknown>

    if (msg.source === PARENT_MESSAGE_SOURCE && msg.type === 'video-state') {
      const paused = typeof msg.paused === 'boolean'
        ? msg.paused
        : undefined
      if (paused !== undefined)
        messagePaused = paused

      messageVideo = {
        currentTime: Number.isFinite(Number(msg.currentTime))
          ? Number(msg.currentTime)
          : undefined,
        duration: Number.isFinite(Number(msg.duration))
          ? Number(msg.duration)
          : undefined,
        paused,
        sampledAt: Date.now(),
      }
      return
    }

    // Handle native megaplay.buzz / KotoPlay player postMessage events
    if (msg.event === 'PLAY_TIMING' && msg.data && typeof msg.data === 'object') {
      const timing = msg.data as { position?: number, duration?: number }
      const pos = Number(timing.position)
      const dur = Number(timing.duration)
      const active = getActiveVideo()
      if (Number.isFinite(pos) && Number.isFinite(dur) && dur > 0) {
        messageVideo = {
          ...active,
          currentTime: pos,
          duration: dur,
          paused: active?.paused ?? messagePaused,
          sampledAt: Date.now(),
        }
      }
      return
    }

    if (msg.type === 'anitube:state' && typeof msg.paused === 'boolean') {
      messagePaused = msg.paused
      const active = getActiveVideo()
      messageVideo = active
        ? {
            ...active,
            currentTime: msg.paused
              ? (getResolvedVideoPosition(active) ?? active.currentTime)
              : active.currentTime,
            paused: msg.paused,
            sampledAt: Date.now(),
          }
        : {
            currentTime: 0,
            paused: msg.paused,
            sampledAt: Date.now(),
          }
      return
    }

    if (msg.event === 'time' || msg.type === 'watching-log') {
      const pos = Number(msg.currentTime ?? msg.time ?? msg.position)
      const dur = Number(msg.duration)
      const active = getActiveVideo()
      if (Number.isFinite(pos)) {
        messageVideo = {
          ...active,
          currentTime: pos,
          duration: Number.isFinite(dur) && dur > 0
            ? dur
            : active?.duration,
          paused: active?.paused ?? messagePaused,
          sampledAt: Date.now(),
        }
      }
      return
    }

    if (msg.event === 'PLAY_COMPLETED' || msg.event === 'complete' || msg.event === 'ended' || msg.type === 'ended') {
      messagePaused = true
      const active = getActiveVideo()
      messageVideo = active
        ? {
            ...active,
            currentTime: getResolvedVideoPosition(active) ?? active.currentTime,
            paused: true,
            sampledAt: Date.now(),
          }
        : {
            currentTime: 0,
            paused: true,
            sampledAt: Date.now(),
          }
    }
  }
  catch {
    // Ignore unrelated cross-origin postMessage events.
  }
})

function applyPlaybackState(
  presenceData: PresenceData,
  video: VideoState | undefined,
  showTimer: boolean,
): void {
  const paused = video?.paused ?? false

  presenceData.smallImageKey = video
    ? (paused ? Assets.Pause : Assets.Play)
    : Assets.Reading
  presenceData.smallImageText = video
    ? (paused ? strings.pause : strings.play)
    : strings.browse

  const resolvedTime = video
    ? getResolvedVideoPosition(video)
    : undefined
  const duration = video?.duration

  if (video && typeof resolvedTime === 'number' && Number.isFinite(resolvedTime)) {
    if (!paused && typeof duration === 'number' && Number.isFinite(duration) && duration > 0 && showTimer) {
      const [startTimestamp, endTimestamp] = getTimestamps(
        Math.floor(resolvedTime),
        Math.floor(duration),
      )
      presenceData.startTimestamp = startTimestamp
      presenceData.endTimestamp = endTimestamp
    }
    else if (paused) {
      delete presenceData.startTimestamp
      delete presenceData.endTimestamp
      presenceData.smallImageText = `${strings.pause} - ${getTimestampText(resolvedTime)}`
    }
  }
}

presence.on('UpdateData', async () => {
  const { pathname, search, href } = document.location
  const routeKey = `${pathname}${search}`

  if (routeKey !== lastRouteKey) {
    lastRouteKey = routeKey
    browsingTimestamp = Math.floor(Date.now() / 1000)
    iframeVideo = {}
    messageVideo = {}
    messagePaused = undefined
  }

  const [newLang, privacy, showButtons, showTimer] = await Promise.all([
    getSetting<string>('lang', 'en'),
    getSetting<boolean>('privacy', true, false),
    getSetting<boolean>('showButtons', true),
    getSetting<boolean>('showTimer', true),
  ])

  if (oldLang !== newLang) {
    const result = await getStrings()
    strings = result.strings
    if (result.loaded)
      oldLang = newLang
  }

  const path = pathname.split('/').filter(Boolean)
  const params = new URLSearchParams(search)

  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
  }

  if (showTimer)
    presenceData.startTimestamp = browsingTimestamp

  if (privacy) {
    const isWatching = path[0] === 'watch' || (path[0] === 'watch2gether' && !!path[1])
    presenceData.details = isWatching
      ? strings.watchingAnime
      : strings.browse
    presenceData.smallImageKey = isWatching ? Assets.Play : Assets.Reading
    presence.setActivity(presenceData)
    return
  }

  switch (path[0] ?? '') {
    case '':
    case 'home': {
      presenceData.details = strings.browse
      presenceData.state = strings.viewHome
      presenceData.smallImageKey = Assets.Reading
      presenceData.smallImageText = strings.browse
      break
    }

    case 'anime': {
      const title = cleanText(document.querySelector('.at-anime-meta h1, main h1, h1')?.textContent)
      const stats = cleanText(document.querySelector('.at-anime-stats')?.textContent) ?? ''
      const isMovie = /\bMovie\b/i.test(stats)
      const poster = document.querySelector<HTMLImageElement>('.at-anime-poster img')?.src
        || getMetaContent('og:image')

      presenceData.name = truncate(title) ?? 'KotoPlay'
      presenceData.details = isMovie
        ? strings.viewMovie
        : strings.viewAnimeLabel
      presenceData.state = 'KotoPlay'
      presenceData.largeImageKey = poster || ActivityAssets.Logo
      presenceData.smallImageKey = Assets.Reading
      presenceData.smallImageText = strings.browse

      if (showButtons) {
        presenceData.buttons = [
          {
            label: strings.viewAnime,
            url: href,
          },
        ]
      }
      break
    }

    case 'watch': {
      const info = getWatchInfo(path[1], path[2])
      const video = getActiveVideo()

      presenceData.name = info.title ?? 'KotoPlay'

      if (info.isMovie) {
        presenceData.details = strings.watchingMovie
        presenceData.state = 'KotoPlay'
      }
      else {
        const epLabel = info.episode
          ? `${strings.episode} ${info.episode}`
          : strings.watchingAnime
        presenceData.details = epLabel
        presenceData.state = info.episodeTitle ?? 'KotoPlay'
      }

      presenceData.largeImageKey = info.poster || ActivityAssets.Logo
      applyPlaybackState(presenceData, video, showTimer)

      if (showButtons) {
        const buttons: NonNullable<PresenceData['buttons']> = [
          {
            label: info.isMovie ? strings.watchMovie : strings.watchEpisode,
            url: href,
          },
        ]

        if (info.listing) {
          buttons.push({
            label: strings.viewOn.replace('{0}', info.listing[0]),
            url: info.listing[1],
          })
        }
        else if (info.animeUrl) {
          buttons.push({
            label: strings.viewAnime,
            url: info.animeUrl,
          })
        }

        presenceData.buttons = buttons.slice(0, 2) as PresenceData['buttons']
      }
      break
    }

    case 'browse': {
      const heading = cleanText(document.querySelector('main h1, h1')?.textContent)
      const genre = params.get('genre')
      const az = params.get('az')
      const list = params.get('list')
      const type = params.get('type')

      if (genre) {
        presenceData.details = strings.viewGenre
        presenceData.state = heading ?? formatSlug(genre)
      }
      else if (az) {
        presenceData.details = strings.azList
        presenceData.state = heading ?? (az === 'all'
          ? 'All'
          : az.toUpperCase())
      }
      else if (list === 'latest') {
        presenceData.details = strings.latest
        presenceData.state = heading
      }
      else {
        presenceData.details = strings.viewCategory
        presenceData.state = heading ?? formatSlug(list ?? type ?? 'browse')
      }

      presenceData.smallImageKey = Assets.Search
      presenceData.smallImageText = strings.browse
      break
    }

    case 'search': {
      const keyword = cleanText(params.get('keyword'))
        ?? cleanText(document.querySelector<HTMLInputElement>('#at-search-input')?.value)

      if (keyword) {
        presenceData.details = strings.searchFor
        presenceData.state = truncate(keyword)
      }
      else {
        presenceData.details = strings.viewCategory
        presenceData.state = cleanText(document.querySelector('main h1, h1')?.textContent) ?? 'Filter'
      }

      presenceData.smallImageKey = Assets.Search
      presenceData.smallImageText = strings.browse
      break
    }

    case 'schedule': {
      presenceData.details = strings.browse
      presenceData.state = strings.schedule
      presenceData.smallImageKey = Assets.Reading
      presenceData.smallImageText = strings.browse
      break
    }

    case 'subscriptions': {
      presenceData.details = strings.browse
      presenceData.state = strings.subscriptions
      presenceData.smallImageKey = Assets.Reading
      presenceData.smallImageText = strings.browse
      break
    }

    case 'watch2gether': {
      if (path[1]) {
        const roomName = cleanText(document.querySelector('.at-w2g-top h1, h1')?.textContent)
        const episodeInfo = cleanText(document.querySelector('.at-w2g-title')?.textContent)
        const [w2gAnime, w2gEpisode] = episodeInfo
          ? episodeInfo.split(/\s+—\s+/, 2)
          : [undefined, undefined]
        const video = getActiveVideo()

        presenceData.name = truncate(w2gAnime ?? roomName) ?? 'KotoPlay'
        presenceData.details = truncate(w2gEpisode ?? episodeInfo ?? strings.watch2gether)
        presenceData.state = roomName
          ? truncate(`${strings.watch2gether} — ${roomName}`)
          : strings.watch2gether
        applyPlaybackState(presenceData, video, showTimer)

        if (showButtons) {
          presenceData.buttons = [
            {
              label: strings.watchEpisode,
              url: href,
            },
          ]
        }
      }
      else {
        presenceData.details = strings.browse
        presenceData.state = strings.watch2gether
        presenceData.smallImageKey = Assets.Reading
        presenceData.smallImageText = strings.browse
      }
      break
    }

    case 'community': {
      if (path[1] === 'post' && path[2]) {
        const postTitle = cleanText(document.querySelector('main h1, .p-title, h1')?.textContent)
        presenceData.details = strings.community
        presenceData.state = truncate(postTitle) ?? strings.readingAPost
      }
      else {
        presenceData.details = strings.browse
        presenceData.state = strings.community
      }
      presenceData.smallImageKey = Assets.Reading
      presenceData.smallImageText = strings.browse
      break
    }

    case 'genre': {
      presenceData.details = strings.viewGenre
      presenceData.state = cleanText(document.querySelector('main h1, h1')?.textContent) ?? formatSlug(path[1])
      presenceData.smallImageKey = Assets.Search
      presenceData.smallImageText = strings.browse
      break
    }

    case 'type': {
      presenceData.details = strings.viewCategory
      presenceData.state = cleanText(document.querySelector('main h1, h1')?.textContent) ?? formatSlug(path[1])
      presenceData.smallImageKey = Assets.Search
      presenceData.smallImageText = strings.browse
      break
    }

    default: {
      presenceData.details = strings.viewPage
      presenceData.state = cleanText(document.querySelector('main h1, h1')?.textContent)
        ?? cleanText(document.body.dataset.title)
        ?? formatSlug(path[0])
      presenceData.smallImageKey = Assets.Reading
      presenceData.smallImageText = strings.browse
    }
  }

  presence.setActivity(presenceData)
})
