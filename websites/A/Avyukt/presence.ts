import { ActivityType, Assets, getTimestamps, getTimestampsFromMedia } from 'premid'

// Discord application ID (distinct from the author's user snowflake).
const presence = new Presence({
  clientId: '1575173375473614958',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/A/Avyukt/assets/logo.png',
}

// Each surface gets its own icon instead of sharing the music app's logo.
const siteLogos: Record<string, string> = {
  'vishaljadhav.me': 'https://cdn.rcd.gg/PreMiD/websites/A/Avyukt/assets/0.png',
  'vishy.dino.icu': 'https://cdn.rcd.gg/PreMiD/websites/A/Avyukt/assets/0.png',
  'toolbox.vishaljadhav.me': 'https://cdn.rcd.gg/PreMiD/websites/A/Avyukt/assets/1.png',
  'kino.foo.ng': 'https://cdn.rcd.gg/PreMiD/websites/A/Avyukt/assets/2.png',
  'kino.vishaljadhav.me': 'https://cdn.rcd.gg/PreMiD/websites/A/Avyukt/assets/2.png',
}

function logoFor(host: string): string {
  return siteLogos[host] ?? ActivityAssets.Logo
}

// Kinoo exposes its TMDB proxy to the browser, so the presence can resolve the
// real title, poster and episode info even on player pages that render no artwork.
const TMDB_IMAGE = 'https://image.tmdb.org/t/p/w500'
const kinoCache = new Map<string, Promise<unknown>>()

// Kinoo's player posts playback events from trusted iframe providers.
const kinoPlayer = {
  key: '',
  playing: false,
  currentTime: 0,
  duration: 0,
}

function kinoPlayerKey(pathname: string): string {
  const parts = pathname.split('/')
  if (pathname.startsWith('/movie/'))
    return `movie-${parts[2] ?? ''}`
  if (pathname.startsWith('/tv/'))
    return `tv-${parts[2] ?? ''}-${parts[3] ?? ''}-${parts[4] ?? ''}`
  return ''
}

function kinoSetPlaying(playing: boolean, currentTime?: number, duration?: number): void {
  if (typeof currentTime === 'number' && Number.isFinite(currentTime))
    kinoPlayer.currentTime = currentTime
  if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0)
    kinoPlayer.duration = duration
  kinoPlayer.playing = playing
}

function kinoSetTime(currentTime: number, duration?: number): void {
  if (Number.isFinite(currentTime))
    kinoPlayer.currentTime = currentTime
  if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0)
    kinoPlayer.duration = duration
}

window.addEventListener('message', (event: MessageEvent<any>) => {
  const data = event.data
  if (!data || typeof data !== 'object')
    return

  // BingeAPI / direct-compatible player messages.
  if (data.source === 'bingeapi_player') {
    const info = typeof data.info === 'number'
      ? data.info
      : (typeof data.info === 'string' && data.info.trim()
          ? Number(data.info)
          : 0)
    const value = Number.isFinite(info)
      ? info
      : 0
    switch (data.event) {
      case 'play':
        kinoSetPlaying(true)
        break
      case 'pause':
        kinoSetPlaying(false)
        break
      case 'ended':
        kinoSetPlaying(false, kinoPlayer.duration || kinoPlayer.currentTime)
        break
      case 'time':
      case 'seek':
        kinoSetTime(value, kinoPlayer.duration)
        break
      case 'duration':
        if (value > 0)
          kinoPlayer.duration = value
        break
    }
    return
  }

  if (typeof data.type !== 'string')
    return

  // VidSync
  if (data.type.startsWith('VIDSYNC_')) {
    const currentTime = typeof data.currentTime === 'number'
      ? data.currentTime
      : undefined
    const duration = typeof data.duration === 'number'
      ? data.duration
      : undefined
    switch (data.type) {
      case 'VIDSYNC_PLAYER_PLAY':
      case 'VIDSYNC_PLAY':
        kinoSetPlaying(true, currentTime, duration)
        break
      case 'VIDSYNC_PLAYER_PAUSE':
      case 'VIDSYNC_PAUSE':
        kinoSetPlaying(false, currentTime, duration)
        break
      case 'VIDSYNC_PLAYER_TIMEUPDATE':
      case 'VIDSYNC_TIME_UPDATE':
        if (typeof currentTime === 'number')
          kinoSetTime(currentTime, duration)
        break
      case 'VIDSYNC_PLAYER_ENDED':
      case 'VIDSYNC_MEDIA_ENDED':
        kinoSetPlaying(false, duration ?? kinoPlayer.duration, duration)
        break
    }
    return
  }

  // VidBolt
  if (data.type === 'play') {
    kinoSetPlaying(true)
  }
  else if (data.type === 'pause') {
    kinoSetPlaying(false)
  }
  else if (data.type === 'timeupdate') {
    kinoSetTime(typeof data.time === 'number'
      ? data.time
      : kinoPlayer.currentTime, typeof data.duration === 'number'
      ? data.duration
      : undefined)
  }
  else if (data.type === 'durationchange') {
    if (typeof data.duration === 'number' && data.duration > 0)
      kinoPlayer.duration = data.duration
  }
  else if (data.type === 'ended') {
    kinoSetPlaying(false, kinoPlayer.duration || kinoPlayer.currentTime)
  }
})

interface KinooMedia {
  title?: string
  name?: string
  poster_path?: string | null
  release_date?: string
  first_air_date?: string
  runtime?: number
  number_of_seasons?: number
}

interface KinooSeason {
  episodes?: Array<{
    episode_number?: number
    name?: string
  }>
}

async function kinoGet<T>(path: string): Promise<T | null> {
  let request = kinoCache.get(path)
  if (!request) {
    request = fetch(`/api/tmdb/${path}`)
      .then(async response => (response.ok
        ? (await response.json()) as T
        : null))
      .catch(() => null)
    kinoCache.set(path, request)
  }
  return (await request) as T | null
}

function kinoYear(date?: string): string | null {
  return date
    ? date.slice(0, 4)
    : null
}

function kinoTime(seconds?: number): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0)
    return null
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours)
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

const musicSections: Record<string, string> = {
  '/library': 'Library',
  '/search': 'Search',
  '/settings': 'Settings',
  '/changelog': 'Changelog',
  '/privacy': 'Privacy',
  '/room': 'Rooms',
}

function musicSection(pathname: string): string {
  if (pathname.startsWith('/player/'))
    return 'Player'
  if (pathname.startsWith('/playlist/'))
    return 'Playlist'
  if (pathname.startsWith('/collection/'))
    return 'Collection'
  return musicSections[pathname] ?? 'Home'
}

presence.on('UpdateData', async () => {
  const { hostname, pathname } = document.location

  if (hostname === 'music.vishaljadhav.me') {
    // Dapple Music renders a mini player with a button labelled "Open <track>".
    // The player also publishes Media Session metadata and appends an <audio> element.
    const trackButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label^="Open "]',
    )
    const metaSpans = trackButton?.querySelectorAll<HTMLSpanElement>(
      ':scope > span > span',
    )
    const metadata = navigator.mediaSession?.metadata
    // The h1 fallback is only valid on the full-screen /player/:id page; on the
    // home screen the h1 is a section heading like "Trending in English".
    const title
      = metaSpans?.[1]?.textContent?.trim()
        || metadata?.title
        || (pathname.startsWith('/player/')
          ? document.querySelector('h1')?.textContent?.trim()
          : null)
    const artist
      = metaSpans?.[0]?.textContent?.trim()
        || metadata?.artist
        || null
    // Prefer the 500x500 Media Session artwork. The mini player uses a 150x150
    // thumbnail, which Discord may refuse to render as presence artwork.
    const artwork
      = metadata?.artwork?.[0]?.src
        || trackButton?.querySelector('img')
          ?.getAttribute('src')
          ?.replace(/-\d+x\d+(?=\.[a-z]+$)/i, '-500x500')
          || logoFor(hostname)
    const audio = document.querySelector<HTMLAudioElement>(
      'audio[data-sonora-audio]',
    )
    const playing
      = document
        .querySelector('[aria-label="Playback controls"] button')
        ?.getAttribute('aria-label') === 'Pause'

    // Listening on every page of the music app, including the home screen.
    const data: PresenceData = {
      name: 'Dapple Music',
      type: ActivityType.Listening,
      details: title
        ? title.slice(0, 128)
        : 'Browsing Dapple Music',
      state: title
        ? (artist
            ? `by ${artist}`.slice(0, 128)
            : null)
        : musicSection(pathname),
      largeImageKey: title
        ? artwork
        : logoFor(hostname),
      largeImageText: title
        ? (metadata?.album ?? 'Dapple Music')
        : 'Dapple Music',
      startTimestamp: browsingTimestamp,
    }

    if (title) {
      data.smallImageKey = playing ? Assets.Play : Assets.Pause
      data.smallImageText = playing ? 'Playing' : 'Paused'

      if (playing && audio && Number.isFinite(audio.duration) && audio.duration > 0) {
        [data.startTimestamp, data.endTimestamp]
          = getTimestampsFromMedia(audio)
      }
    }

    presence.setActivity(data)
    return
  }

  if (hostname === 'kino.foo.ng' || hostname === 'kino.vishaljadhav.me') {
    // Kinoo is a Next.js movie/TV/anime app. Player pages do not render
    // artwork, so the presence resolves TMDB details via Kinoo's own cached proxy.
    const rawTitle = document.title
      .replace(/\s*[|—-]\s*Kinoo\s*$/i, '')
      .trim()
    const title = rawTitle.replace(/^Play\s+/i, '').trim()
    const isMovie = pathname.startsWith('/movie/')
    const isSeries = pathname.startsWith('/tv/')
    const isPlayer = pathname.endsWith('/player')
    const parts = pathname.split('/')
    const mediaId = parts[2]
    const seasonNumber = parts[3]
    const episodeNumber = parts[4]
    const playerKey = kinoPlayerKey(pathname)
    if (kinoPlayer.key !== playerKey) {
      kinoPlayer.key = playerKey
      kinoPlayer.playing = false
      kinoPlayer.currentTime = 0
      kinoPlayer.duration = 0
    }

    const data: PresenceData = {
      name: 'Kinoo',
      type: ActivityType.Watching,
      largeImageKey: logoFor(hostname),
      largeImageText: 'Kinoo',
      startTimestamp: browsingTimestamp,
    }

    if ((isMovie || isSeries) && mediaId) {
      if (isMovie) {
        const movie = await kinoGet<KinooMedia>(`movie/${mediaId}`)
        const movieTitle = movie?.title ?? title
        const year = kinoYear(movie?.release_date)

        data.details = isPlayer ? 'Watching a movie' : 'Viewing a movie'
        data.state = year
          ? `${movieTitle} (${year})`.slice(0, 128)
          : (movieTitle || 'Movie').slice(0, 128)
        if (movie?.poster_path)
          data.largeImageKey = `${TMDB_IMAGE}${movie.poster_path}`
        data.largeImageText = movieTitle || 'Kinoo'
        if (isPlayer) {
          data.smallImageKey = kinoPlayer.playing ? Assets.Play : Assets.Pause
          data.smallImageText = kinoPlayer.playing ? 'Watching' : 'Paused'
          if (kinoPlayer.playing && kinoPlayer.duration > 0) {
            [data.startTimestamp, data.endTimestamp] = getTimestamps(
              Math.floor(kinoPlayer.currentTime),
              Math.floor(kinoPlayer.duration),
            )
          }
          else if (!kinoPlayer.playing && kinoPlayer.currentTime > 0 && kinoPlayer.duration > 0) {
            data.smallImageText = `Paused · ${kinoTime(kinoPlayer.currentTime)} / ${kinoTime(kinoPlayer.duration)}`
          }
        }
      }
      else {
        const [show, season] = await Promise.all([
          kinoGet<KinooMedia>(`tv/${mediaId}`),
          seasonNumber
            ? kinoGet<KinooSeason>(`tv/${mediaId}/season/${seasonNumber}`)
            : Promise.resolve(null),
        ])
        const showTitle = show?.name ?? (/- Season \d+ - /.test(title)
          ? title.split(' - Season ')[0]
          : title)
        const episode = season?.episodes?.find(entry => String(entry.episode_number) === episodeNumber)

        data.details = `Watching ${showTitle || 'a series'}`.slice(0, 128)
        if (isPlayer) {
          data.state = seasonNumber && episodeNumber && episode?.name
            ? `S${seasonNumber} E${episodeNumber} · ${episode.name}`.slice(0, 128)
            : (seasonNumber
                ? `Season ${seasonNumber}`.slice(0, 128)
                : (showTitle || 'Watching a series'))
          data.smallImageKey = kinoPlayer.playing ? Assets.Play : Assets.Pause
          data.smallImageText = kinoPlayer.playing
            ? 'Watching'
            : (kinoPlayer.currentTime > 0 && kinoPlayer.duration > 0
                ? `Paused · ${kinoTime(kinoPlayer.currentTime)} / ${kinoTime(kinoPlayer.duration)}`
                : 'Paused')
          if (kinoPlayer.playing && kinoPlayer.duration > 0) {
            [data.startTimestamp, data.endTimestamp] = getTimestamps(
              Math.floor(kinoPlayer.currentTime),
              Math.floor(kinoPlayer.duration),
            )
          }
        }
        else {
          data.details = 'Viewing a series'
          data.state = kinoYear(show?.first_air_date)
            ? `${showTitle} (${kinoYear(show?.first_air_date)})`.slice(0, 128)
            : (showTitle || 'Series').slice(0, 128)
        }

        if (show?.poster_path)
          data.largeImageKey = `${TMDB_IMAGE}${show.poster_path}`
        data.largeImageText = showTitle || 'Kinoo'
      }
    }
    else if (pathname.startsWith('/discover')) {
      data.details = 'Discovering titles'
      data.state = 'Trending · Popular · Top rated'
    }
    else if (pathname.startsWith('/search')) {
      const query = new URL(document.location.href).searchParams.get('q')?.trim()
      data.details = 'Searching Kinoo'
      data.state = query
        ? `for “${query}”`.slice(0, 128)
        : 'Looking for something to watch'
    }
    else if (pathname.startsWith('/library')) {
      data.details = 'Browsing their library'
    }
    else if (pathname.startsWith('/u/')) {
      data.details = 'Viewing a profile'
      data.state = `@${pathname.split('/')[2]}`.slice(0, 128)
    }
    else if (pathname.startsWith('/profile')) {
      data.details = 'Viewing their profile'
    }
    else if (pathname.startsWith('/auth')) {
      data.details = 'Signing in to Kinoo'
    }
    else if (pathname.startsWith('/about')) {
      data.details = 'Reading about Kinoo'
    }
    else if (pathname.startsWith('/person/')) {
      data.details = 'Viewing a person'
      data.state = title || null
    }
    else {
      data.details = 'Browsing Kinoo'
      data.state = 'Movies, anime & series'
    }

    presence.setActivity(data)
    return
  }

  // Everything else is a "Watching" activity and shows its own hostname as the name.
  const data: PresenceData = {
    name: hostname,
    type: ActivityType.Watching,
    largeImageKey: logoFor(hostname),
    largeImageText: hostname,
    startTimestamp: browsingTimestamp,
  }

  if (hostname === 'toolbox.vishaljadhav.me') {
    const tool = document.title
      .replace(/\s*[—-]\s*Toolbox\s*$/i, '')
      .trim()

    if (pathname === '/') {
      data.details = 'Browsing Toolbox'
      data.state = '38 free tools, one tab'
    }
    else {
      data.details = `Using ${tool || 'a tool'}`.slice(0, 128)
      data.state = `toolbox.vishaljadhav.me${pathname}`.slice(0, 128)
    }
  }
  else {
    // Root site and the vishy.dino.icu alias serve the same portfolio.
    const pageTitle = document.title
      .replace(/\s*[|—-]\s*Avyukt\s*$/i, '')
      .trim()
      .slice(0, 128)

    if (pathname === '/') {
      data.details = 'On Avyukt’s site'
      data.state = 'Homepage'
    }
    else if (pathname.startsWith('/blog/')) {
      data.details = 'Reading a blog post'
      data.state = pageTitle || null
    }
    else if (pathname.startsWith('/projects')) {
      data.details = 'Viewing a project'
      data.state = pageTitle || null
    }
    else {
      data.details = 'Browsing Avyukt’s site'
      data.state = pageTitle || pathname.slice(1) || null
    }
  }

  presence.setActivity(data)
})
