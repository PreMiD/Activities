import {
  ActivityType,
  Assets,
  getTimestampsFromMedia,
  StatusDisplayType,
} from 'premid'

const presence = new Presence({
  clientId: '1578777347803316276',
})

enum ActivityAssets {
  Logo = 'https://i.imgur.com/tARjW9W.png',
}

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500'
const MAX_BUTTON_URL_LENGTH = 256

interface PageActivity {
  details: string
  state?: string
  image?: string
  smallImageKey?: string
  smallImageText?: string
  buttons?: PresenceData['buttons']
}

interface PlaybackSettings {
  privacy: boolean
  usePresenceName: boolean
  showCover: boolean
  showTimestamp: boolean
  showButtons: boolean
  hideWhenPaused: boolean
}

async function getStrings() {
  return presence.getStrings({
    play: 'general.playing',
    pause: 'general.paused',
    browse: 'general.browsing',
    search: 'general.search',
    searchFor: 'general.searchFor',
    searchSomething: 'general.searchSomething',
    watchingMovie: 'general.watchingMovie',
    watchingSeries: 'general.watchingSeries',
    watchingVid: 'general.watchingVid',
    watchEpisode: 'general.buttonViewEpisode',
    watchMovie: 'general.buttonWatchMovie',
    viewSeries: 'general.buttonViewSeries',
    viewMovie: 'general.buttonViewMovie',
    viewPlaylist: 'general.buttonViewPlaylist',
    viewProfile: 'general.buttonViewProfile',
    viewHome: 'general.viewHome',
    viewingPlaylist: 'general.viewPlaylist',
    viewingProfile: 'general.viewProfile',
    season: 'general.season',
    episode: 'general.episode',
    finished: 'naka.cx.finished',
    movie: 'naka.cx.movie',
    series: 'naka.cx.series',
    movies: 'naka.cx.movies',
    tvShows: 'naka.cx.tvShows',
    catalog: 'naka.cx.catalog',
    offlinePlayback: 'naka.cx.offlinePlayback',
    reels: 'naka.cx.reels',
    watchParty: 'naka.cx.watchParty',
    buttonJoinWatchParty: 'naka.cx.buttonJoinWatchParty',
    viewingTitle: 'naka.cx.viewingTitle',
    playlist: 'naka.cx.playlist',
    playlists: 'naka.cx.playlists',
    watchlist: 'naka.cx.watchlist',
    collection: 'naka.cx.collection',
    viewingCollection: 'naka.cx.viewingCollection',
    collections: 'naka.cx.collections',
    memberProfile: 'naka.cx.memberProfile',
    person: 'naka.cx.person',
    theme: 'naka.cx.theme',
    viewingTheme: 'naka.cx.viewingTheme',
    adminPanel: 'naka.cx.adminPanel',
    community: 'naka.cx.community',
    settings: 'naka.cx.settings',
    calendar: 'naka.cx.calendar',
    orbs: 'naka.cx.orbs',
    patchNotes: 'naka.cx.patchNotes',
    profileSelect: 'naka.cx.profileSelect',
    security: 'naka.cx.security',
    subscription: 'naka.cx.subscription',
    tvApp: 'naka.cx.tvApp',
    downloads: 'naka.cx.downloads',
    wishboard: 'naka.cx.wishboard',
    newRequest: 'naka.cx.newRequest',
    login: 'naka.cx.login',
    register: 'naka.cx.register',
    forgotPassword: 'naka.cx.forgotPassword',
    resetPassword: 'naka.cx.resetPassword',
    blocked: 'naka.cx.blocked',
  })
}

type Strings = Awaited<ReturnType<typeof getStrings>>

let browsingTimestamp: number | null = null
let lastBrowsingKey = ''

function truncate(value: string, length = 128): string {
  return value.length > length
    ? `${value.slice(0, length - 1)}…`
    : value
}

function normalizePathname(pathname: string): string {
  return pathname.length > 1
    ? pathname.replace(/\/+$/, '')
    : pathname
}

function normalizeNumber(value: string | null | undefined): string | undefined {
  if (!value)
    return undefined

  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0
    ? String(parsed)
    : undefined
}

function getCleanDocumentTitle(): string {
  return document.title.replace(/\s*\|\s*Naka\s*$/i, '').trim()
}

function getHeadingTitle(): string | undefined {
  const heading = document.querySelector('h1')?.textContent?.trim()
  if (heading)
    return heading

  const docTitle = getCleanDocumentTitle()
  if (docTitle && docTitle.toLowerCase() !== 'naka')
    return docTitle

  return undefined
}

function getPosterUrl(poster: string | null | undefined): string | undefined {
  if (!poster)
    return undefined

  if (poster.startsWith('http'))
    return poster

  return `${TMDB_IMAGE_BASE}${poster.startsWith('/')
    ? poster
    : `/${poster}`}`
}

function getPageImage(): string | undefined {
  const metaImage = document.querySelector<HTMLMetaElement>(
    'meta[property="og:image"], meta[name="twitter:image"]',
  )?.content?.trim()

  if (metaImage) {
    try {
      return new URL(metaImage, document.location.origin).href
    }
    catch {
      // Ignore malformed meta image URL
    }
  }

  return document.querySelector<HTMLImageElement>(
    'img[src*="image.tmdb.org"]',
  )?.src
}

function getVideo(): HTMLVideoElement | null {
  return document.querySelector<HTMLVideoElement>(
    '.nk-media-player video, media-player video, video',
  )
}

function getMediaImage(
  video: HTMLVideoElement | null,
  params?: URLSearchParams,
): string | undefined {
  const fromParams = getPosterUrl(params?.get('poster'))
    ?? getPosterUrl(params?.get('backdrop'))
  if (fromParams)
    return fromParams

  const fromMediaSession = navigator.mediaSession?.metadata?.artwork?.[0]?.src
  if (fromMediaSession)
    return fromMediaSession

  if (video?.poster)
    return video.poster

  return getPageImage()
}

function getPlayerButtonUrl(origin: string, params: URLSearchParams): string {
  const fullUrl = document.location.href
  if (fullUrl.length <= MAX_BUTTON_URL_LENGTH)
    return fullUrl

  const compact = new URLSearchParams()
  for (const key of [
    'id',
    'type',
    'season',
    'episode',
    'title',
  ]) {
    const value = params.get(key)
    if (value)
      compact.set(key, value)
  }

  const compactUrl = `${origin}/player?${compact.toString()}`
  return compactUrl.length <= MAX_BUTTON_URL_LENGTH
    ? compactUrl
    : `${origin}/player`
}

function formatSeriesLabel(
  season: string | undefined,
  episode: string | undefined,
  currentStrings: Strings,
): string {
  if (season && episode)
    return `${currentStrings.season} ${season} · ${currentStrings.episode} ${episode}`

  if (season)
    return `${currentStrings.season} ${season}`

  if (episode)
    return `${currentStrings.episode} ${episode}`

  return currentStrings.series
}

function applyVideoPlayback(
  presenceData: PresenceData,
  video: HTMLVideoElement | null,
  settings: PlaybackSettings,
  currentStrings: Strings,
): boolean {
  if (!video)
    return true

  if (settings.hideWhenPaused && video.paused && !video.ended)
    return false

  if (video.ended) {
    presenceData.smallImageKey = Assets.Pause
    presenceData.smallImageText = currentStrings.finished
  }
  else if (video.paused) {
    presenceData.smallImageKey = Assets.Pause
    presenceData.smallImageText = currentStrings.pause
  }
  else {
    presenceData.smallImageKey = Assets.Play
    presenceData.smallImageText = currentStrings.play
  }

  if (
    settings.showTimestamp
    && !settings.privacy
    && !video.paused
    && !video.ended
    && video.readyState > 0
    && Number.isFinite(video.duration)
    && video.duration > 0
  ) {
    const [startTimestamp, endTimestamp] = getTimestampsFromMedia(video)
    if (startTimestamp && endTimestamp) {
      presenceData.startTimestamp = startTimestamp
      presenceData.endTimestamp = endTimestamp
    }
  }

  return true
}

function handlePlayerActivity(
  settings: PlaybackSettings,
  currentStrings: Strings,
): PresenceData | null {
  const params = new URLSearchParams(document.location.search)
  const isSeries = params.get('type') === 'tv'
  const video = getVideo()

  if (settings.privacy) {
    const privacyData: PresenceData = {
      name: 'Naka',
      type: ActivityType.Watching,
      details: isSeries
        ? currentStrings.watchingSeries
        : currentStrings.watchingMovie,
      largeImageKey: ActivityAssets.Logo,
      largeImageText: 'Naka',
    }

    if (!applyVideoPlayback(privacyData, video, settings, currentStrings))
      return null

    return privacyData
  }

  const contentTitle = params.get('title')?.trim()
  const overlayTitle = document.querySelector('.nk-title')?.textContent?.trim()
  const docTitle = getCleanDocumentTitle()
  const title = truncate(contentTitle || overlayTitle || docTitle || currentStrings.play)

  const badge = document.querySelector('.nk-ep-badge')?.textContent?.trim()
  const badgeMatch = badge?.match(/S(\d+)\s*E(\d+)/i)
  const season = normalizeNumber(params.get('season') ?? badgeMatch?.[1])
  const episode = normalizeNumber(params.get('episode') ?? badgeMatch?.[2])
  const overlayEpisodeTitle = isSeries && overlayTitle && overlayTitle !== title
    ? overlayTitle
    : ''
  const episodeTitle = truncate(
    params.get('episodeTitle')?.trim() || overlayEpisodeTitle,
  ) || undefined

  const coverImage = settings.showCover
    ? getMediaImage(video, params) ?? ActivityAssets.Logo
    : ActivityAssets.Logo

  const presenceData: PresenceData = {
    name: 'Naka',
    type: ActivityType.Watching,
    statusDisplayType: settings.usePresenceName
      ? StatusDisplayType.Details
      : StatusDisplayType.Name,
    details: title,
    largeImageKey: coverImage,
    largeImageText: title,
  }

  if (isSeries) {
    const label = formatSeriesLabel(season, episode, currentStrings)
    presenceData.state = truncate(
      episodeTitle
        ? `${label} · ${episodeTitle}`
        : label,
    )
  }
  else {
    presenceData.state = currentStrings.movie
  }

  if (settings.showButtons) {
    const id = params.get('id')
    const watchButton = {
      label: truncate(isSeries ? currentStrings.watchEpisode : currentStrings.watchMovie, 32),
      url: getPlayerButtonUrl(document.location.origin, params),
    }

    presenceData.buttons = id
      ? [
          watchButton,
          {
            label: truncate(isSeries ? currentStrings.viewSeries : currentStrings.viewMovie, 32),
            url: `${document.location.origin}/content/${isSeries ? 'tv' : 'movie'}/${id}`,
          },
        ]
      : [watchButton]
  }

  if (!applyVideoPlayback(presenceData, video, settings, currentStrings))
    return null

  return presenceData
}

function handleSpecialPlaybackRoute(
  pathname: string,
  settings: PlaybackSettings,
  currentStrings: Strings,
): PresenceData | null | undefined {
  if (pathname !== '/offline-player' && pathname !== '/reels' && !pathname.startsWith('/seance/'))
    return undefined

  const video = getVideo()
  if (!video)
    return undefined

  const isOffline = pathname === '/offline-player'
  const isReels = pathname === '/reels'

  if (settings.privacy) {
    const privacyData: PresenceData = {
      name: 'Naka',
      type: ActivityType.Watching,
      details: currentStrings.watchingVid,
      largeImageKey: ActivityAssets.Logo,
      largeImageText: 'Naka',
    }

    if (!applyVideoPlayback(privacyData, video, settings, currentStrings))
      return null

    return privacyData
  }

  const overlayTitle = document.querySelector('.nk-title')?.textContent?.trim()
  const headingTitle = getHeadingTitle()
  const fallbackTitle = isOffline
    ? currentStrings.offlinePlayback
    : isReels
      ? currentStrings.reels
      : currentStrings.watchParty
  const title = truncate(overlayTitle || headingTitle || fallbackTitle)

  const badge = document.querySelector('.nk-ep-badge')?.textContent?.trim()
  const badgeMatch = badge?.match(/S(\d+)\s*E(\d+)/i)
  const season = normalizeNumber(badgeMatch?.[1])
  const episode = normalizeNumber(badgeMatch?.[2])

  let state: string = fallbackTitle
  if (season || episode)
    state = formatSeriesLabel(season, episode, currentStrings)

  const presenceData: PresenceData = {
    name: 'Naka',
    type: ActivityType.Watching,
    statusDisplayType: settings.usePresenceName && video
      ? StatusDisplayType.Details
      : StatusDisplayType.Name,
    details: title,
    state: truncate(state),
    largeImageKey: settings.showCover
      ? getMediaImage(video) ?? ActivityAssets.Logo
      : ActivityAssets.Logo,
    largeImageText: title,
  }

  if (settings.showButtons && pathname.startsWith('/seance/') && document.location.href.length <= MAX_BUTTON_URL_LENGTH) {
    presenceData.buttons = [
      {
        label: truncate(currentStrings.buttonJoinWatchParty, 32),
        url: document.location.href,
      },
    ]
  }

  if (!applyVideoPlayback(presenceData, video, settings, currentStrings))
    return null

  return presenceData
}

function getPageActivity(
  pathname: string,
  currentStrings: Strings,
): PageActivity {
  const params = new URLSearchParams(document.location.search)

  if (pathname === '/')
    return { details: currentStrings.browse, state: currentStrings.viewHome }

  if (pathname.startsWith('/content/')) {
    const [, , type] = pathname.split('/')
    const isSeries = type === 'tv'
    const documentTitle = getCleanDocumentTitle()
    const yearIndex = documentTitle.search(/\(\d{4}\)$/)
    const year = yearIndex >= 0
      ? documentTitle.slice(yearIndex + 1, yearIndex + 5)
      : undefined
    const title = (yearIndex >= 0
      ? documentTitle.slice(0, yearIndex)
      : documentTitle).trim()
    const typeLabel = isSeries ? currentStrings.series : currentStrings.movie
    const image = getPageImage()

    const pageActivity: PageActivity = {
      details: truncate(title || getHeadingTitle() || currentStrings.viewingTitle),
      state: year
        ? `${typeLabel} · ${year}`
        : typeLabel,
      image,
      smallImageKey: Assets.Viewing,
      smallImageText: typeLabel,
    }

    if (document.location.href.length <= MAX_BUTTON_URL_LENGTH) {
      pageActivity.buttons = [
        {
          label: truncate(isSeries ? currentStrings.viewSeries : currentStrings.viewMovie, 32),
          url: document.location.href,
        },
      ]
    }

    return pageActivity
  }

  if (pathname === '/search') {
    const inputQuery = document.querySelector<HTMLInputElement>(
      'input[type="search"], input[name="q"], input[placeholder*="recherch" i]',
    )?.value?.trim()
    const query = params.get('q')?.trim() || inputQuery

    return {
      details: query
        ? `${currentStrings.searchFor} ${truncate(query, 80)}`
        : currentStrings.searchSomething,
      state: currentStrings.search,
      smallImageKey: Assets.Search,
      smallImageText: currentStrings.search,
    }
  }

  if (pathname.startsWith('/watchlist/playlists/')) {
    const playlistName = getHeadingTitle()
    return {
      details: playlistName
        ? `${currentStrings.viewingPlaylist} ${truncate(playlistName, 80)}`
        : currentStrings.browse,
      state: currentStrings.playlist,
      buttons: document.location.href.length <= MAX_BUTTON_URL_LENGTH
        ? [
            {
              label: truncate(currentStrings.viewPlaylist, 32),
              url: document.location.href,
            },
          ]
        : undefined,
    }
  }
  if (pathname === '/watchlist/playlists')
    return { details: currentStrings.browse, state: currentStrings.playlists }
  if (pathname === '/watchlist')
    return { details: currentStrings.browse, state: currentStrings.watchlist }

  if (pathname.startsWith('/collections/')) {
    const collectionName = getHeadingTitle()
    return {
      details: collectionName
        ? `${currentStrings.viewingCollection} ${truncate(collectionName, 80)}`
        : currentStrings.browse,
      state: currentStrings.collection,
      image: getPageImage(),
    }
  }
  if (pathname === '/collections')
    return { details: currentStrings.browse, state: currentStrings.collections }

  if (pathname.startsWith('/membre/')) {
    const memberName = getHeadingTitle()
    return {
      details: memberName
        ? `${currentStrings.viewingProfile} ${truncate(memberName, 80)}`
        : currentStrings.browse,
      state: currentStrings.memberProfile,
      image: getPageImage(),
      buttons: document.location.href.length <= MAX_BUTTON_URL_LENGTH
        ? [
            {
              label: truncate(currentStrings.viewProfile, 32),
              url: document.location.href,
            },
          ]
        : undefined,
    }
  }
  if (pathname.startsWith('/person/')) {
    const personName = getHeadingTitle()
    return {
      details: personName
        ? truncate(personName)
        : currentStrings.browse,
      state: currentStrings.person,
      image: getPageImage(),
    }
  }
  if (pathname.startsWith('/theme/')) {
    const themeName = getHeadingTitle()
    return {
      details: themeName
        ? `${currentStrings.viewingTheme} ${truncate(themeName, 80)}`
        : currentStrings.browse,
      state: currentStrings.theme,
    }
  }
  if (pathname.startsWith('/seance/'))
    return { details: currentStrings.browse, state: currentStrings.watchParty }
  if (pathname.startsWith('/panel'))
    return { details: currentStrings.browse, state: currentStrings.adminPanel }
  if (pathname.startsWith('/communaute/'))
    return { details: currentStrings.browse, state: currentStrings.community }
  if (pathname.startsWith('/settings/'))
    return { details: currentStrings.browse, state: currentStrings.settings }

  const genre = params.get('genre')?.trim() || params.get('category')?.trim()

  switch (pathname) {
    case '/browse':
      return {
        details: currentStrings.browse,
        state: genre
          ? `${currentStrings.catalog} · ${truncate(genre, 60)}`
          : currentStrings.catalog,
      }
    case '/films':
      return {
        details: currentStrings.browse,
        state: genre
          ? `${currentStrings.movies} · ${truncate(genre, 60)}`
          : currentStrings.movies,
      }
    case '/series':
      return {
        details: currentStrings.browse,
        state: genre
          ? `${currentStrings.tvShows} · ${truncate(genre, 60)}`
          : currentStrings.tvShows,
      }
    case '/calendar':
      return { details: currentStrings.browse, state: currentStrings.calendar }
    case '/communaute':
      return { details: currentStrings.browse, state: currentStrings.community }
    case '/orbes':
      return { details: currentStrings.browse, state: currentStrings.orbs }
    case '/patchnotes':
      return { details: currentStrings.browse, state: currentStrings.patchNotes }
    case '/profiles':
      return { details: currentStrings.browse, state: currentStrings.profileSelect }
    case '/settings':
      return { details: currentStrings.browse, state: currentStrings.settings }
    case '/security':
      return { details: currentStrings.browse, state: currentStrings.security }
    case '/abonnement':
      return { details: currentStrings.browse, state: currentStrings.subscription }
    case '/app-tv':
      return { details: currentStrings.browse, state: currentStrings.tvApp }
    case '/telechargements':
      return { details: currentStrings.browse, state: currentStrings.downloads }
    case '/offline-player':
      return { details: currentStrings.browse, state: currentStrings.offlinePlayback }
    case '/wishboard':
      return { details: currentStrings.browse, state: currentStrings.wishboard }
    case '/wishboard/new':
      return { details: currentStrings.browse, state: currentStrings.newRequest }
    case '/reels':
      return { details: currentStrings.browse, state: currentStrings.reels }
    case '/login':
      return { details: currentStrings.browse, state: currentStrings.login }
    case '/register':
      return { details: currentStrings.browse, state: currentStrings.register }
    case '/forgot-password':
      return { details: currentStrings.browse, state: currentStrings.forgotPassword }
    case '/reset-password':
      return { details: currentStrings.browse, state: currentStrings.resetPassword }
    case '/blocked':
      return { details: currentStrings.browse, state: currentStrings.blocked }
    default:
      return { details: currentStrings.browse }
  }
}

presence.on('UpdateData', async () => {
  const [
    privacy,
    usePresenceName,
    showBrowsing,
    showCover,
    showTimestamp,
    showButtons,
    hideWhenPaused,
  ] = await Promise.all([
    presence.getSetting<boolean>('privacy').catch(() => false),
    presence.getSetting<boolean>('usePresenceName').catch(() => true),
    presence.getSetting<boolean>('showBrowsing').catch(() => true),
    presence.getSetting<boolean>('showCover').catch(() => true),
    presence.getSetting<boolean>('showTimestamp').catch(() => true),
    presence.getSetting<boolean>('showButtons').catch(() => true),
    presence.getSetting<boolean>('hideWhenPaused').catch(() => false),
  ])

  const strings = await getStrings()

  const settings: PlaybackSettings = {
    privacy,
    usePresenceName,
    showCover,
    showTimestamp,
    showButtons,
    hideWhenPaused,
  }

  const pathname = normalizePathname(document.location.pathname)

  if (pathname === '/player') {
    browsingTimestamp = null
    lastBrowsingKey = ''

    const playerData = handlePlayerActivity(settings, strings)
    if (!playerData) {
      presence.clearActivity()
      return
    }

    await presence.setActivity(playerData)
    return
  }

  const specialPlaybackData = handleSpecialPlaybackRoute(pathname, settings, strings)
  if (specialPlaybackData !== undefined) {
    browsingTimestamp = null
    lastBrowsingKey = ''

    if (!specialPlaybackData) {
      presence.clearActivity()
      return
    }

    await presence.setActivity(specialPlaybackData)
    return
  }

  if (!showBrowsing) {
    browsingTimestamp = null
    lastBrowsingKey = ''
    presence.clearActivity()
    return
  }

  const browsingKey = `${pathname}${document.location.search}`
  if (!browsingTimestamp || lastBrowsingKey !== browsingKey) {
    lastBrowsingKey = browsingKey
    browsingTimestamp = Math.floor(Date.now() / 1000)
  }

  if (privacy) {
    await presence.setActivity({
      name: 'Naka',
      type: ActivityType.Watching,
      details: strings.browse,
      largeImageKey: ActivityAssets.Logo,
      largeImageText: 'Naka',
    })
    return
  }

  const pageActivity = getPageActivity(pathname, strings)
  const browsingData: PresenceData = {
    name: 'Naka',
    type: ActivityType.Watching,
    details: pageActivity.details,
    largeImageKey: showCover
      ? pageActivity.image ?? ActivityAssets.Logo
      : ActivityAssets.Logo,
    largeImageText: 'Naka',
  }

  if (pageActivity.state)
    browsingData.state = pageActivity.state

  if (pageActivity.smallImageKey) {
    browsingData.smallImageKey = pageActivity.smallImageKey
    if (pageActivity.smallImageText)
      browsingData.smallImageText = pageActivity.smallImageText
  }

  if (showButtons && pageActivity.buttons)
    browsingData.buttons = pageActivity.buttons

  if (showTimestamp && browsingTimestamp)
    browsingData.startTimestamp = browsingTimestamp

  await presence.setActivity(browsingData)
})
