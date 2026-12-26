import { ActivityType, Assets } from 'premid'

const presence = new Presence({
  clientId: '1534742028368347156',
})

const TMDB_KEY = '8476a7ab80ad76f0936744df0430e67c'
const TMDB_API = 'https://api.themoviedb.org/3'
const TMDB_IMAGE = 'https://image.tmdb.org/t/p/w500'
const LOGO = 'https://cdn.rcd.gg/PreMiD/websites/C/Cinejoy/assets/logo.png'
const browsingTimestamp = Math.floor(Date.now() / 1000)
const strings = presence.getStrings({
  play: 'general.playing',
  pause: 'general.paused',
})

interface Playback {
  currentTime: number
  duration: number
  paused: boolean
}

interface Media {
  type: 'movie' | 'tv'
  id: string
  season?: string
  episode?: string
}

interface MediaInfo {
  title: string
  subtitle: string
  poster: string
}

interface EpisodeName {
  key: string
  name?: string
}

let episodeName: EpisodeName | undefined
// Wait before repeating a failed request, as updates run often
const RETRY_DELAY_MS = 30000

let cached: { key: string, info: Promise<MediaInfo> } | undefined

function parseMedia(pathname: string): Media | undefined {
  const parts = pathname.split('/').filter(Boolean)
  const index = parts.findIndex(part => part === 'movie' || part === 'tv')
  const id = parts[index + 1]?.match(/^\d+/)?.[0]

  if (index === -1 || !id)
    return undefined

  return {
    type: parts[index] === 'tv'
      ? 'tv'
      : 'movie',
    id,
    season: parts[index + 2]?.match(/\d+/)?.[0],
    episode: parts[index + 3]?.match(/\d+/)?.[0],
  }
}

function getStaticPageInfo(): { details: string, state?: string } {
  const parts = document.location.pathname.split('/').filter(Boolean)

  if (parts.length === 0)
    return { details: 'Browsing Cinejoy', state: 'On the home page' }

  switch (parts[0]) {
    case 'movies':
      return { details: 'Browsing Cinejoy', state: 'Browsing Movies' }
    case 'series':
      return { details: 'Browsing Cinejoy', state: 'Browsing TV Shows' }
    case 'lists':
      return { details: 'Browsing Cinejoy', state: 'Viewing My List' }
    case 'continue-watching':
      return { details: 'Browsing Cinejoy', state: 'Viewing Continue Watching' }
    case 'shorts':
      return { details: 'Browsing Cinejoy', state: 'Watching Shorts' }
    case 'settings':
      return { details: 'Browsing Cinejoy', state: 'In Settings' }
    case 'search':
      return { details: 'Browsing Cinejoy', state: 'Searching' }
    default:
      return { details: 'Browsing Cinejoy' }
  }
}

async function fetchTmdb<T>(path: string): Promise<T> {
  const response = await fetch(`${TMDB_API}/${path}?api_key=${TMDB_KEY}&language=en-US`, {
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok)
    throw new Error(`TMDB request failed: ${response.status}`)
  return response.json()
}

async function loadInfo({ type, id, season, episode }: Media): Promise<MediaInfo> {
  const data = await fetchTmdb<{
    title?: string
    name?: string
    poster_path?: string | null
    release_date?: string
  }>(`${type}/${id}`)

  let subtitle = [
    data.title,
    data.release_date?.slice(0, 4),
  ].filter(Boolean).join(' · ')

  if (type === 'tv') {
    subtitle = 'TV series'

    if (season && episode) {
      subtitle = `Season ${season}, Episode ${episode}`
    }
  }

  return {
    title: data.title ?? data.name ?? 'Cinejoy',
    subtitle,
    poster: data.poster_path
      ? `${TMDB_IMAGE}${data.poster_path}`
      : LOGO,
  }
}

function getInfo(media: Media): Promise<MediaInfo> {
  const key = [
    media.type,
    media.id,
    media.season,
    media.episode,
  ].join('-')

  if (cached?.key !== key) {
    const entry = {
      key,
      info: loadInfo(media),
    }
    cached = entry
    // Forget failures after the delay so a later update retries
    entry.info.catch(() => setTimeout(() => {
      if (cached === entry)
        cached = undefined
    }, RETRY_DELAY_MS))
  }

  return cached.info
}

// Never awaited, so the card shows the numbers until the name arrives
function getEpisodeName({ type, id, season, episode }: Media): string | undefined {
  if (type !== 'tv' || !season || !episode)
    return undefined

  const key = [id, season, episode].join('-')

  if (episodeName?.key !== key) {
    const entry: EpisodeName = { key }
    episodeName = entry
    fetchTmdb<{ name?: string }>(`tv/${id}/season/${season}/episode/${episode}`)
      .then(data => (entry.name = data.name))
      .catch(() => setTimeout(() => {
        if (episodeName === entry)
          episodeName = undefined
      }, RETRY_DELAY_MS))
  }

  return episodeName?.name
}

function getPlayback(): Playback | undefined {
  const video = document.querySelector('video')
  return video && video.readyState > 0
    ? video
    : undefined
}

presence.on('UpdateData', async () => {
  const { pathname } = document.location
  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: LOGO,
    details: 'Browsing Cinejoy',
    startTimestamp: browsingTimestamp,
  }
  const media = parseMedia(pathname)

  if (media) {
    const info = await getInfo(media).catch(() => undefined)

    if (info) {
      const name = getEpisodeName(media)
      // "name" is the header, so this reads "Watching <title>"
      presenceData.name = info.title
      presenceData.details = name
        ? `S${media.season} E${media.episode} · ${name}`
        : info.subtitle || info.title
      presenceData.largeImageKey = info.poster
      presenceData.largeImageText = info.title
      delete presenceData.startTimestamp
    }
    else {
      presenceData.details = 'Watching Cinejoy'
    }
  }
  else {
    const page = getStaticPageInfo()
    presenceData.details = page.details
    if (page.state)
      presenceData.state = page.state
  }

  const playback = getPlayback()

  if (playback)
    delete presenceData.startTimestamp

  if (playback?.paused) {
    const { pause } = await strings
    presenceData.state = pause
    presenceData.smallImageKey = Assets.Pause
    presenceData.smallImageText = pause
  }
  else if (playback) {
    const start = Math.floor(Date.now() / 1000 - playback.currentTime)
    presenceData.startTimestamp = start
    presenceData.smallImageKey = Assets.Play
    presenceData.smallImageText = (await strings).play

    // An end time makes Discord draw a progress bar
    if (await presence.getSetting<boolean>('progressBar') && Number.isFinite(playback.duration))
      presenceData.endTimestamp = start + Math.floor(playback.duration)
  }

  // The page may have changed while waiting, so drop the stale update
  if (document.location.pathname !== pathname)
    return

  presence.setActivity(presenceData)
})
