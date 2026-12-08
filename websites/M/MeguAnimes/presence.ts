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
}

interface FramePlayback extends Playback {
  type: 'meguanimes:video'
  url: string
  hasVideo: boolean
}

let framePlayback: { data: FramePlayback, receivedAt: number, context: string } | null = null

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
  return frame && frame.style.display !== 'none' ? frame.src : ''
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
}

presence.on('iFrameData', (data: unknown) => {
  if (isPlayback(data) && sameFrame(data.url)) {
    framePlayback = {
      data,
      receivedAt: Date.now(),
      context: contextKey(),
    }
  }
})

function playback(): Playback | null {
  const video = document.querySelector<HTMLVideoElement>('#meguMount.megu-player > video')
  const mount = document.querySelector<HTMLElement>('#meguMount')
  // Scope this to the main player, excluding trailers and thumbnail videos.
  if (video && mount?.style.display !== 'none') {
    return {
      currentTime: Number.isFinite(video.currentTime) ? Math.max(0, video.currentTime) : 0,
      duration: Number.isFinite(video.duration) ? Math.max(0, video.duration) : 0,
      paused: video.paused,
      ended: video.ended,
      readyState: video.readyState,
      playbackRate: video.playbackRate,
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
      currentTime: !data.paused && !data.ended && data.readyState >= 3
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

presence.on('UpdateData', async () => {
  const pathname = location.pathname
  const route = location.pathname.split('/').filter(Boolean)
  const [strings, showBrowsing, showCover, showButtons] = await Promise.all([
    getStrings(),
    presence.getSetting<boolean>('browsing').catch(() => true),
    presence.getSetting<boolean>('cover').catch(() => true),
    presence.getSetting<boolean>('buttons').catch(() => true),
  ])
  if (location.pathname !== pathname)
    return
  const data: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: logo,
    largeImageText: 'MeguAnimes',
  }
  const animeId = /^\d+$/.test(route[1] ?? '') ? route[1] : ''
  const watching = route[0] === 'anime' && Boolean(animeId)

  if (watching) {
    const title = text('.watch-tv-info h2')
    if (!title) {
      data.details = strings.loading
      presence.setActivity(data)
      return
    }
    const episode = episodeNumber()
    const episodeTitle = text('#wcNowTitle')
    const audio = text('#audTriggerLabel')
    const movie = [...document.querySelectorAll('.watch-tv-info .info-badge')]
      .some(badge => badge.textContent?.trim().toLowerCase() === 'movie')
    const media = playback()
    const status = !media || media.readyState < 2 || (!media.paused && !media.ended && media.readyState < 3)
      ? strings.loading
      : media.ended
        ? strings.finished
        : media.paused ? strings.paused : strings.playing
    data.details = title.slice(0, 128)
    const episodeLabel = movie ? strings.watchingMovie : episode ? `${strings.episode} ${episode}` : ''
    // Discord timestamps cannot freeze. Keep the actual position visible when paused.
    const progress = media && media.duration > 0
      ? `${formatTime(Math.min(media.currentTime, media.duration))} / ${formatTime(media.duration)}`
      : ''
    data.state = [episodeLabel, audio, status, progress, movie ? '' : episodeTitle].filter(Boolean).join(' • ').slice(0, 128)
    data.smallImageKey = media?.ended ? Assets.Stop : media?.paused && media.readyState >= 2 ? Assets.Pause : media && media.readyState >= 3 ? Assets.Play : Assets.Question
    data.smallImageText = [status, progress].filter(Boolean).join(' • ')
    const cover = document.querySelector<HTMLImageElement>('.watch-tv-poster img')?.src
    if (showCover && cover)
      data.largeImageKey = cover
    if (media && !media.paused && !media.ended && media.readyState >= 3
      && media.duration > media.currentTime && media.playbackRate > 0) {
      [data.startTimestamp, data.endTimestamp] = getTimestamps(
        media.currentTime / media.playbackRate,
        media.duration / media.playbackRate,
      )
    }
    if (showButtons) {
      const url = new URL(location.pathname, location.origin)
      if (episode)
        url.searchParams.set('ep', episode)
      data.buttons = [
        { label: movie ? strings.watchMovie : strings.watchEpisode, url: url.href },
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
      if (showButtons)
        data.buttons = [{ label: strings.watchEpisode, url: `${location.origin}/anime/${animeId}` }]
    }
    else {
      const pages: Record<string, string> = {
        home: strings.home,
        recent2: strings.home,
        recent: strings.recent,
        ongoing: strings.ongoing,
        top: strings.top,
        schedule: strings.schedule,
        search: strings.search,
        genres: strings.genres,
        genre: strings.genres,
        studio: strings.search,
        filter: strings.search,
        discover: strings.discover,
        'for-you': strings.discover,
        watchlist: strings.watchlist,
        history: strings.history,
        lists: strings.lists,
        list: strings.lists,
        social: strings.social,
        feed: strings.social,
        post: strings.social,
        friends: strings.social,
        chat: strings.social,
        messages: strings.social,
        profile: strings.profile,
        u: strings.profile,
        settings: strings.settings,
        notifications: strings.notifications,
        w2g: strings.together,
        rooms: strings.together,
        themes: strings.themes,
      }
      // Do not expose searches, profile names, messages, room IDs, or account data.
      data.details = pages[route[0] || 'home'] ?? strings.page
    }
  }
  presence.setActivity(data)
})
