import type MeguAnimesStrings from './MeguAnimes.json'
import { ActivityType, Assets, getTimestamps } from 'premid'

declare global {
  interface StringKeys {
    meguanimes: keyof typeof MeguAnimesStrings
  }
}

const presence = new Presence({
  clientId: '1579971717844181026',
})

const logo = 'https://meguanime.com/favicon.png'
const browsingStarted = Math.floor(Date.now() / 1000)
const frameLifetime = 15_000

interface Playback {
  currentTime: number
  duration: number
  paused: boolean
  ended: boolean
  readyState: number
  playbackRate: number
  buffering?: boolean
}

interface FramePlayback extends Playback {
  type: 'meguanimes:video'
  url: string
  hasVideo: boolean
}

let framePlayback: { data: FramePlayback, receivedAt: number, context: string } | null = null
let bufferingVideo: HTMLVideoElement | null = null
let bufferingAt = 0
let lastPlaybackRefresh = 0
let configuration: Awaited<ReturnType<typeof loadConfiguration>> | null = null
let cachedLanguage: string | null = null
let stringsPromise: ReturnType<typeof getStrings> | null = null
let updateTask: Promise<void> | null = null
let updateQueued = false
let refreshQueued = false

function text(selector: string): string {
  return document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

function formatTime(seconds: number): string {
  const total = Math.floor(Math.max(0, seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const remaining = String(total % 60).padStart(2, '0')
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${remaining}`
    : `${minutes}:${remaining}`
}

function episodeNumber(): string {
  const active = document.querySelector<HTMLElement>('.ep-item.active, .ep-grid-item.active')
  return active?.dataset.epnum
    ?? text('#wcNowNum').match(/^\d+(?:\.\d+)?/)?.[0]
    ?? ''
}

function frameUrl(): string {
  const frame = document.querySelector<HTMLIFrameElement>('#playerFrameTV')
  return frame && frame.style.display !== 'none'
    ? frame.src
    : ''
}

function contextKey(): string {
  return `${location.pathname}|${episodeNumber()}|${frameUrl()}`
}

function sameFrame(url: string): boolean {
  const current = frameUrl()
  if (!current || current === 'about:blank')
    return false
  try {
    const expected = new URL(current)
    const received = new URL(url)
    return expected.origin === received.origin
      && expected.pathname === received.pathname
      && expected.search === received.search
  }
  catch {
    return false
  }
}

function isPlayback(value: unknown): value is FramePlayback {
  if (!value || typeof value !== 'object')
    return false
  const data = value as Partial<FramePlayback>
  return data.type === 'meguanimes:video'
    && typeof data.url === 'string'
    && typeof data.hasVideo === 'boolean'
    && typeof data.paused === 'boolean'
    && typeof data.ended === 'boolean'
    && typeof data.currentTime === 'number' && Number.isFinite(data.currentTime) && data.currentTime >= 0
    && typeof data.duration === 'number' && Number.isFinite(data.duration) && data.duration >= 0
    && typeof data.readyState === 'number' && Number.isInteger(data.readyState) && data.readyState >= 0 && data.readyState <= 4
    && typeof data.playbackRate === 'number' && Number.isFinite(data.playbackRate) && data.playbackRate > 0
    && (data.buffering === undefined || typeof data.buffering === 'boolean')
}

presence.on('iFrameData', async (data: unknown) => {
  if (isPlayback(data) && sameFrame(data.url)) {
    framePlayback = {
      data,
      receivedAt: Date.now(),
      context: contextKey(),
    }
    await requestUpdate()
  }
})

function playback(): Playback | null {
  const video = document.querySelector<HTMLVideoElement>('#meguMount.megu-player > video')
  const mount = document.querySelector<HTMLElement>('#meguMount')
  // Scope this to the main player, excluding trailers and thumbnail videos.
  if (video && mount?.style.display !== 'none') {
    return {
      currentTime: Number.isFinite(video.currentTime)
        ? Math.max(0, video.currentTime)
        : 0,
      duration: Number.isFinite(video.duration)
        ? Math.max(0, video.duration)
        : 0,
      paused: video.paused,
      ended: video.ended,
      readyState: video.readyState,
      playbackRate: video.playbackRate,
      buffering: bufferingVideo === video || video.seeking,
    }
  }
  if (framePlayback
    && framePlayback.context === contextKey()
    && sameFrame(framePlayback.data.url)
    && Date.now() - framePlayback.receivedAt < frameLifetime
    && framePlayback.data.hasVideo) {
    const age = Math.max(0, Date.now() - framePlayback.receivedAt) / 1000
    const data = framePlayback.data
    return {
      ...data,
      currentTime: !data.paused && !data.ended && !data.buffering && data.readyState >= 3
        ? Math.min(data.duration, data.currentTime + age * data.playbackRate)
        : data.currentTime,
    }
  }
  return null
}

function getStrings() {
  return presence.getStrings({
    browsing: 'general.browsing',
    playing: 'general.playing',
    paused: 'general.paused',
    episode: 'general.episode',
    watchingMovie: 'general.watchingMovie',
    viewAnime: 'general.viewAnime',
    watchEpisode: 'general.buttonViewEpisode',
    watchMovie: 'general.buttonWatchMovie',
    viewDetails: 'general.buttonViewAnime',
    home: 'meguanimes.home',
    loading: 'meguanimes.loading',
    finished: 'meguanimes.finished',
    recent: 'meguanimes.recent',
    ongoing: 'meguanimes.ongoing',
    top: 'meguanimes.top',
    schedule: 'meguanimes.schedule',
    search: 'meguanimes.search',
    genres: 'meguanimes.genres',
    discover: 'meguanimes.discover',
    watchlist: 'meguanimes.watchlist',
    history: 'meguanimes.history',
    lists: 'meguanimes.lists',
    social: 'meguanimes.social',
    profile: 'meguanimes.profile',
    settings: 'meguanimes.settings',
    notifications: 'meguanimes.notifications',
    together: 'meguanimes.together',
    themes: 'meguanimes.themes',
    page: 'meguanimes.page',
  })
}

async function loadConfiguration() {
  const language = await presence.getSetting<string>('lang').catch(() => 'en')
  if (!stringsPromise || cachedLanguage !== language) {
    cachedLanguage = language
    stringsPromise = getStrings()
  }
  return Promise.all([
    stringsPromise,
    presence.getSetting<boolean>('browsing').catch(() => true),
    presence.getSetting<boolean>('cover').catch(() => true),
    presence.getSetting<boolean>('buttons').catch(() => true),
  ])
}

async function updatePresence(refreshConfiguration: boolean) {
  const pathname = location.pathname
  const route = location.pathname.split('/').filter(Boolean)
  if (!configuration || refreshConfiguration)
    configuration = await loadConfiguration()
  const [strings, showBrowsing, showCover, showButtons] = configuration
  if (location.pathname !== pathname)
    return
  const data: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: logo,
    largeImageText: 'MeguAnimes',
  }
  const animeId = /^\d+$/.test(route[1] ?? '')
    ? route[1]
    : ''
  const watching = route[0] === 'anime' && Boolean(animeId)

  if (watching) {
    const title = text('.watch-tv-info h2')
    // The SPA briefly retains the old document title while loading another show.
    if (!title) {
      data.details = strings.loading
      await presence.setActivity(data)
      return
    }
    const episode = episodeNumber()
    const episodeTitle = text('#wcNowTitle')
    const audio = text('#audTriggerLabel')
    const movie = [
      ...document.querySelectorAll('.watch-tv-info .info-badge'),
    ]
      .some(badge => badge.textContent?.trim().toLowerCase() === 'movie')
    const media = playback()
    const status = !media || media.readyState < 2 || (!media.paused && !media.ended && (media.readyState < 3 || media.buffering))
      ? strings.loading
      : media.ended
        ? strings.finished
        : media.paused ? strings.paused : strings.playing
    data.details = title.slice(0, 128)
    const episodeLabel = movie
      ? strings.watchingMovie
      : episode
        ? `${strings.episode} ${episode}`
        : ''
    // Playing progress belongs in Discord's ticking bar; a text clock would become stale.
    const progress = media && media.duration > 0 && (media.paused || media.ended || media.buffering || media.readyState < 3)
      ? `${formatTime(Math.min(media.currentTime, media.duration))} / ${formatTime(media.duration)}`
      : ''
    data.state = [
      episodeLabel,
      audio,
      status,
      progress,
      movie ? '' : episodeTitle,
    ].filter(Boolean).join(' • ').slice(0, 128)
    data.smallImageKey = media?.ended
      ? Assets.Stop
      : media?.paused && media.readyState >= 2
        ? Assets.Pause
        : media && media.readyState >= 3 && !media.buffering
          ? Assets.Play
          : Assets.Question
    data.smallImageText = [status, progress].filter(Boolean).join(' • ')
    const cover = document.querySelector<HTMLImageElement>('.watch-tv-poster img')?.src
    if (showCover && cover)
      data.largeImageKey = cover
    if (media && !media.paused && !media.ended && !media.buffering && media.readyState >= 3
      && media.duration > media.currentTime && media.playbackRate > 0) {
      [data.startTimestamp, data.endTimestamp] = getTimestamps(
        Math.floor(media.currentTime) / media.playbackRate,
        Math.floor(media.duration) / media.playbackRate,
      )
    }
    if (showButtons) {
      const url = new URL(location.pathname, location.origin)
      if (episode)
        url.searchParams.set('ep', episode)
      data.buttons = [
        {
          label: movie ? strings.watchMovie : strings.watchEpisode,
          url: url.href,
        },
        { label: strings.viewDetails, url: `${location.origin}/details/${animeId}` },
      ]
    }
  }
  else {
    framePlayback = null
    if (!showBrowsing) {
      presence.clearActivity()
      return
    }
    data.startTimestamp = browsingStarted
    data.smallImageKey = Assets.Viewing
    data.smallImageText = strings.browsing
    if (route[0] === 'details' && animeId) {
      data.details = strings.viewAnime
      data.state = text('.dt2-title') || strings.loading
      const cover = document.querySelector<HTMLImageElement>('.dt2-poster img')?.src
      if (showCover && cover)
        data.largeImageKey = cover
      if (showButtons) {
        data.buttons = [
          { label: strings.watchEpisode, url: `${location.origin}/anime/${animeId}` },
        ]
      }
    }
    else {
      const pages: Record<string, string> = {
        'home': strings.home,
        'recent2': strings.home,
        'recent': strings.recent,
        'ongoing': strings.ongoing,
        'top': strings.top,
        'schedule': strings.schedule,
        'search': strings.search,
        'genres': strings.genres,
        'genre': strings.genres,
        'studio': strings.search,
        'filter': strings.search,
        'discover': strings.discover,
        'for-you': strings.discover,
        'watchlist': strings.watchlist,
        'history': strings.history,
        'lists': strings.lists,
        'list': strings.lists,
        'social': strings.social,
        'feed': strings.social,
        'post': strings.social,
        'friends': strings.social,
        'chat': strings.social,
        'messages': strings.social,
        'profile': strings.profile,
        'u': strings.profile,
        'settings': strings.settings,
        'notifications': strings.notifications,
        'w2g': strings.together,
        'rooms': strings.together,
        'themes': strings.themes,
      }
      // Do not expose searches, profile names, messages, room IDs, or account data.
      data.details = pages[route[0] || 'home'] ?? strings.page
    }
  }
  await presence.setActivity(data)
}

function requestUpdate(refreshConfiguration = false): Promise<void> {
  updateQueued = true
  refreshQueued ||= refreshConfiguration
  if (updateTask)
    return updateTask
  updateTask = (async () => {
    try {
      // Coalesce events while a publish is pending, then sample the newest player state.
      while (updateQueued) {
        updateQueued = false
        const refresh = refreshQueued
        refreshQueued = false
        await updatePresence(refresh)
      }
    }
    finally {
      updateTask = null
    }
  })()
  return updateTask
}

function onMediaEvent(event: Event) {
  const video = document.querySelector<HTMLVideoElement>('#meguMount.megu-player > video')
  if (!video || event.target !== video)
    return
  const wasBuffering = bufferingVideo === video
  if (event.type === 'waiting' || event.type === 'seeking') {
    bufferingVideo = video
    bufferingAt = video.currentTime
  }
  else if ([
    'playing',
    'seeked',
    'pause',
    'ended',
    'emptied',
  ].includes(event.type)) {
    bufferingVideo = null
  }
  else if (event.type === 'timeupdate' && wasBuffering && video.readyState >= 3 && !video.seeking && video.currentTime !== bufferingAt) {
    bufferingVideo = null
  }
  if (event.type === 'timeupdate' && wasBuffering === (bufferingVideo === video) && Date.now() - lastPlaybackRefresh < 5000)
    return
  lastPlaybackRefresh = Date.now()
  void requestUpdate().catch(error => console.error('[MeguAnimes]', error))
}

// Capture also catches non-bubbling events from player elements created by SPA navigation.
for (const event of [
  'play',
  'playing',
  'pause',
  'waiting',
  'seeking',
  'seeked',
  'ended',
  'ratechange',
  'loadedmetadata',
  'durationchange',
  'emptied',
  'timeupdate',
])
  document.addEventListener(event, onMediaEvent, true)

presence.on('UpdateData', () => requestUpdate(true))
