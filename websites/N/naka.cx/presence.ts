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
  Logo = 'https://naka.cx/pwa-512.png',
}

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500'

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
  })
}

type Strings = Awaited<ReturnType<typeof getStrings>>

let oldLang: string | null = null
let strings: Strings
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
  if (fullUrl.length <= 512)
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
  return compactUrl.length <= 512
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

  return 'Série'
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
    presenceData.smallImageText = 'Terminé'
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
  const title = truncate(contentTitle || overlayTitle || docTitle || 'Lecture')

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
    presenceData.state = 'Film'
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
    ? 'Lecture hors ligne'
    : isReels
      ? 'Reels'
      : 'Séance'
  const title = truncate(overlayTitle || headingTitle || fallbackTitle)

  const badge = document.querySelector('.nk-ep-badge')?.textContent?.trim()
  const badgeMatch = badge?.match(/S(\d+)\s*E(\d+)/i)
  const season = normalizeNumber(badgeMatch?.[1])
  const episode = normalizeNumber(badgeMatch?.[2])

  let state = isOffline
    ? 'Lecture hors ligne'
    : isReels
      ? 'Reels'
      : 'Séance'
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

  if (settings.showButtons && pathname.startsWith('/seance/') && document.location.href.length <= 512) {
    presenceData.buttons = [
      {
        label: 'Rejoindre la séance',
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
    return { details: 'Navigue sur Naka', state: currentStrings.viewHome }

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
    const typeLabel = isSeries ? 'Série' : 'Film'
    const image = getPageImage()

    const pageActivity: PageActivity = {
      details: truncate(title || getHeadingTitle() || 'Consulte un contenu'),
      state: year
        ? `${typeLabel} · ${year}`
        : typeLabel,
      image,
      smallImageKey: Assets.Viewing,
      smallImageText: typeLabel,
    }

    if (document.location.href.length <= 512) {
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
        : 'Navigue sur Naka',
      state: 'Playlist',
      buttons: document.location.href.length <= 512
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
    return { details: 'Navigue sur Naka', state: 'Playlists' }
  if (pathname === '/watchlist')
    return { details: 'Navigue sur Naka', state: 'Watchlist' }

  if (pathname.startsWith('/collections/')) {
    const collectionName = getHeadingTitle()
    return {
      details: collectionName
        ? `Collection : ${truncate(collectionName, 80)}`
        : 'Navigue sur Naka',
      state: 'Collection',
      image: getPageImage(),
    }
  }
  if (pathname === '/collections')
    return { details: 'Navigue sur Naka', state: 'Collections' }

  if (pathname.startsWith('/membre/')) {
    const memberName = getHeadingTitle()
    return {
      details: memberName
        ? `${currentStrings.viewingProfile} ${truncate(memberName, 80)}`
        : 'Navigue sur Naka',
      state: 'Profil d’un membre',
      image: getPageImage(),
      buttons: document.location.href.length <= 512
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
        : 'Navigue sur Naka',
      state: 'Fiche d’une personne',
      image: getPageImage(),
    }
  }
  if (pathname.startsWith('/theme/')) {
    const themeName = getHeadingTitle()
    return {
      details: themeName
        ? `Thème : ${truncate(themeName, 80)}`
        : 'Navigue sur Naka',
      state: 'Thème',
    }
  }
  if (pathname.startsWith('/seance/'))
    return { details: 'Navigue sur Naka', state: 'Séance' }
  if (pathname.startsWith('/panel'))
    return { details: 'Navigue sur Naka', state: 'Panneau d’administration' }
  if (pathname.startsWith('/communaute/'))
    return { details: 'Navigue sur Naka', state: 'Communauté' }
  if (pathname.startsWith('/settings/'))
    return { details: 'Navigue sur Naka', state: 'Paramètres' }

  const genre = params.get('genre')?.trim() || params.get('category')?.trim()

  switch (pathname) {
    case '/browse':
      return {
        details: 'Navigue sur Naka',
        state: genre
          ? `Catalogue · ${truncate(genre, 60)}`
          : 'Catalogue',
      }
    case '/films':
      return {
        details: 'Navigue sur Naka',
        state: genre
          ? `Films · ${truncate(genre, 60)}`
          : 'Films',
      }
    case '/series':
      return {
        details: 'Navigue sur Naka',
        state: genre
          ? `Séries · ${truncate(genre, 60)}`
          : 'Séries',
      }
    case '/calendar':
      return { details: 'Navigue sur Naka', state: 'Calendrier' }
    case '/communaute':
      return { details: 'Navigue sur Naka', state: 'Communauté' }
    case '/orbes':
      return { details: 'Navigue sur Naka', state: 'Orbes' }
    case '/patchnotes':
      return { details: 'Navigue sur Naka', state: 'Nouveautés' }
    case '/profiles':
      return { details: 'Navigue sur Naka', state: 'Choix du profil' }
    case '/settings':
      return { details: 'Navigue sur Naka', state: 'Paramètres' }
    case '/security':
      return { details: 'Navigue sur Naka', state: 'Sécurité' }
    case '/abonnement':
      return { details: 'Navigue sur Naka', state: 'Abonnement' }
    case '/app-tv':
      return { details: 'Navigue sur Naka', state: 'Application TV' }
    case '/telechargements':
      return { details: 'Navigue sur Naka', state: 'Téléchargements' }
    case '/offline-player':
      return { details: 'Navigue sur Naka', state: 'Lecture hors ligne' }
    case '/wishboard':
      return { details: 'Navigue sur Naka', state: 'Wishboard' }
    case '/wishboard/new':
      return { details: 'Navigue sur Naka', state: 'Nouvelle demande' }
    case '/reels':
      return { details: 'Navigue sur Naka', state: 'Reels' }
    case '/login':
      return { details: 'Navigue sur Naka', state: 'Connexion' }
    case '/register':
      return { details: 'Navigue sur Naka', state: 'Inscription' }
    case '/forgot-password':
      return { details: 'Navigue sur Naka', state: 'Mot de passe oublié' }
    case '/reset-password':
      return { details: 'Navigue sur Naka', state: 'Réinitialisation du mot de passe' }
    case '/blocked':
      return { details: 'Navigue sur Naka', state: 'Accès bloqué' }
    default:
      return { details: 'Navigue sur Naka', state: 'Navigation' }
  }
}

presence.on('UpdateData', async () => {
  const [
    lang,
    privacy,
    usePresenceName,
    showBrowsing,
    showCover,
    showTimestamp,
    showButtons,
    hideWhenPaused,
  ] = await Promise.all([
    presence.getSetting<string>('lang').catch(() => 'fr'),
    presence.getSetting<boolean>('privacy').catch(() => false),
    presence.getSetting<boolean>('usePresenceName').catch(() => true),
    presence.getSetting<boolean>('showBrowsing').catch(() => true),
    presence.getSetting<boolean>('showCover').catch(() => true),
    presence.getSetting<boolean>('showTimestamp').catch(() => true),
    presence.getSetting<boolean>('showButtons').catch(() => true),
    presence.getSetting<boolean>('hideWhenPaused').catch(() => false),
  ])

  if (oldLang !== lang || !strings) {
    oldLang = lang
    strings = await getStrings()
  }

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
    const privacyBrowsing: PresenceData = {
      name: 'Naka',
      type: ActivityType.Watching,
      details: strings.browse,
      largeImageKey: ActivityAssets.Logo,
      largeImageText: 'Naka',
    }

    if (showTimestamp && browsingTimestamp)
      privacyBrowsing.startTimestamp = browsingTimestamp

    await presence.setActivity(privacyBrowsing)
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
