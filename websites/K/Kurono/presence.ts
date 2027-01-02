import {
  ActivityType,
  getTimestampsFromMedia,
  StatusDisplayType,
} from 'premid'

const presence = new Presence({
  clientId: '1557183181655121960',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)
const MAX_TEXT_LENGTH = 128
// How long to wait before asking an API again after a failed request.
const LOOKUP_RETRY_MS = 30_000
// Upper bound for API lookups so page fallbacks can still be published.
const FETCH_TIMEOUT_MS = 10_000

let updateGeneration = 0

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/K/Kurono/assets/0.png',
  Noro = 'https://cdn.jsdelivr.net/gh/FreedomStrider39/Activities@kurono-assets/noro.png',
}

interface KuronoEpisode {
  num: number
  title: string
}

interface KuronoSeason {
  seasonNumber: number
  seasonFolder: string
  label: string
  title: string
  episodes: KuronoEpisode[]
}

interface KuronoManga {
  title: string
  cover?: string
  chapters?: { id: string, chapter: string }[]
}

interface ActivityStrings {
  play: string
  pause: string
  browse: string
  reading: string
  watchEpisode: string
  watchMovie: string
}

/* -------------------------------------------------------------------------- */
/* Cached API lookups                                                          */
/* -------------------------------------------------------------------------- */

const seasonsBySlug = new Map<string, KuronoSeason[]>()
const seasonsPending = new Map<string, Promise<KuronoSeason[] | null>>()
const seasonsFailedAt = new Map<string, number>()

function isKuronoEpisode(value: unknown): value is KuronoEpisode {
  if (!value || typeof value !== 'object')
    return false

  const episode = value as Partial<KuronoEpisode>
  return typeof episode.num === 'number'
    && Number.isFinite(episode.num)
    && typeof episode.title === 'string'
}

/** Keep only usable season entries so malformed API rows cannot break a later update. */
function normalizeSeasons(value: unknown): KuronoSeason[] | null {
  if (!Array.isArray(value))
    return null

  const seasons: KuronoSeason[] = []

  for (const entry of value) {
    if (!entry || typeof entry !== 'object')
      continue

    const season = entry as Partial<KuronoSeason>
    if (
      typeof season.seasonNumber !== 'number'
      || !Number.isFinite(season.seasonNumber)
      || typeof season.seasonFolder !== 'string'
      || typeof season.label !== 'string'
      || typeof season.title !== 'string'
    ) {
      continue
    }

    seasons.push({
      seasonNumber: season.seasonNumber,
      seasonFolder: season.seasonFolder,
      label: season.label,
      title: season.title,
      episodes: Array.isArray(season.episodes)
        ? season.episodes.filter(isKuronoEpisode)
        : [],
    })
  }

  return seasons.length > 0
    ? seasons
    : null
}

/**
 * Season list (labels, titles and episodes) for a series. Called once per
 * slug, then reused. Resolves to `null` when the API is unreachable; callers
 * then fall back to what the page itself shows.
 */
async function fetchSeasons(slug: string): Promise<KuronoSeason[] | null> {
  const cached = seasonsBySlug.get(slug)
  if (cached)
    return cached

  const failedAt = seasonsFailedAt.get(slug)
  if (failedAt !== undefined && Date.now() - failedAt < LOOKUP_RETRY_MS)
    return null

  let pending = seasonsPending.get(slug)
  if (!pending) {
    pending = (async () => {
      try {
        const response = await fetch(`/api/anikoto-episodes?slug=${encodeURIComponent(slug)}`, {
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        })
        if (!response.ok)
          return null

        const data = await response.json() as { seasons?: unknown }
        return normalizeSeasons(data.seasons)
      }
      catch {
        return null
      }
    })()
    seasonsPending.set(slug, pending)
  }

  const seasons = await pending
  seasonsPending.delete(slug)

  if (seasons) {
    seasonsBySlug.set(slug, seasons)
    seasonsFailedAt.delete(slug)
  }
  else {
    seasonsFailedAt.set(slug, Date.now())
  }

  return seasons
}

const mangaById = new Map<string, Promise<KuronoManga | null>>()
const mangaFailedAt = new Map<string, number>()

/** Title, cover and chapter list for a manga, shared by its detail and reader pages. */
function fetchManga(mangaId: string): Promise<KuronoManga | null> {
  const failedAt = mangaFailedAt.get(mangaId)
  if (failedAt !== undefined && Date.now() - failedAt < LOOKUP_RETRY_MS)
    return Promise.resolve(null)

  let pending = mangaById.get(mangaId)
  if (!pending) {
    pending = (async () => {
      try {
        const response = await fetch(`/api/mangadex/${encodeURIComponent(mangaId)}`, {
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        })
        if (!response.ok)
          return null

        const data = await response.json() as { manga?: KuronoManga }
        return data.manga?.title ? data.manga : null
      }
      catch {
        return null
      }
    })().then((manga) => {
      if (manga) {
        mangaFailedAt.delete(mangaId)
      }
      else {
        // Failed lookups are retried after the retry window, not on every tick.
        mangaById.delete(mangaId)
        mangaFailedAt.set(mangaId, Date.now())
      }
      return manga
    })
    mangaById.set(mangaId, pending)
  }
  return pending
}

/* -------------------------------------------------------------------------- */
/* Small helpers                                                               */
/* -------------------------------------------------------------------------- */

function clean(text?: string | null): string {
  return text?.replace(/\s+/g, ' ').trim() ?? ''
}

/** Discord fields are capped at 128 characters. */
function clip(text: string): string {
  return text.length > MAX_TEXT_LENGTH
    ? `${text.slice(0, MAX_TEXT_LENGTH - 1).trimEnd()}…`
    : text
}

function getRouteKey(
  pathname = document.location.pathname,
  search = document.location.search,
): string {
  return `${pathname}${search}`
}

function isCurrentUpdate(generation: number, routeKey: string): boolean {
  return generation === updateGeneration && getRouteKey() === routeKey
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  }
  catch {
    return value
  }
}

function posterUrl(slug: string): string {
  return `https://kurono.nl/api/poster?slug=${encodeURIComponent(slug)}`
}

/** Manga covers live on an external host; the site proxies them through its own image endpoint. */
function mangaCoverUrl(cover?: string): string {
  if (!cover)
    return ActivityAssets.Logo
  return cover.startsWith('https://kurono.nl/')
    ? cover
    : `https://kurono.nl/api/manga-img?url=${encodeURIComponent(cover)}`
}

/** Mirrors the play/pause badge and progress bar of the site's <video> player. */
function applyPlayback(data: PresenceData, strings: ActivityStrings): void {
  const video = document.querySelector<HTMLVideoElement>('video')
  const hasPlayableVideo = video
    && video.readyState > 0
    && Number.isFinite(video.duration)
    && video.duration > 0

  data.smallImageKey = ActivityAssets.Noro

  if (!video || !hasPlayableVideo)
    return

  if (video.paused) {
    data.smallImageText = strings.pause
    return
  }

  [data.startTimestamp, data.endTimestamp] = getTimestampsFromMedia(video)
  data.smallImageText = strings.play
}

/* -------------------------------------------------------------------------- */
/* Watch pages                                                                 */
/* -------------------------------------------------------------------------- */

const EPISODE_LABEL = /^(?:S\d+|Specials)\s*·\s*EP\s*\d+/i

interface PlayerLabel {
  season?: string
  episodeTitle?: string
}

/**
 * Reads the current episode's label. It appears twice on the page: in the
 * player overlay ("<series>" above "S01 · EP 15 · <episode title>") and in the
 * info block below the player ("S01 · EP 15" above an <h1> with the title).
 * The overlay is only mounted once a stream is ready, so every value here is
 * best-effort and has a fallback elsewhere.
 */
function readPlayerLabel(): PlayerLabel {
  const labels = [
    ...document.querySelectorAll('p'),
  ]
    .map(label => clean(label.textContent))
    .filter(text => EPISODE_LABEL.test(text))

  for (const text of labels) {
    const title = text.match(/·\s*EP\s*\d+\s*·\s*(\S.*)$/i)?.[1]
    if (title) {
      return {
        season: text.match(/^(S\d+|Specials)\s*·/i)?.[1],
        episodeTitle: clean(title),
      }
    }
  }

  return { season: labels[0]?.match(/^(S\d+|Specials)\s*·/i)?.[1] }
}

/**
 * Series name as shown on the watch page. In order of preference:
 * 1. the "Back to <series>" link above the player,
 * 2. the series name the player overlay prints above the episode label,
 * 3. the page title, which is "<series> Episode <n> — Kurono".
 */
function readSeriesFromPage(slug: string): string | undefined {
  const backLink = [
    ...document.querySelectorAll<HTMLAnchorElement>('a[href^="/series/"]'),
  ]
    .find(link => safeDecode(link.pathname) === `/series/${slug}`)
  const fromLink = clean(backLink?.textContent).replace(/^back to\s+/i, '')
  if (fromLink)
    return fromLink

  const overlayLabel = [
    ...document.querySelectorAll('p'),
  ]
    .find(label => EPISODE_LABEL.test(clean(label.textContent)))
  const fromOverlay = clean(overlayLabel?.previousElementSibling?.textContent)
  if (fromOverlay)
    return fromOverlay

  const pageTitle = clean(document.title)
  const marker = pageTitle.search(/\sEpisode\s+\d+\b/i)
  return marker > 0
    ? clean(pageTitle.slice(0, marker))
    : undefined
}

/** Episode placeholders such as "Episode 1" or "Episode not found" carry no information. */
function isPlaceholderTitle(title?: string): boolean {
  return !title || /^Ep(?:isode)?\.?\s*\d+$/i.test(title) || /^episode not found$/i.test(title)
}

/** "Season 04" / "S4" -> "Season 4"; "Specials" stays "Specials". */
function humanizeSeason(value?: string): string | undefined {
  const text = clean(value)
  if (!text)
    return undefined
  if (/^specials$/i.test(text))
    return 'Specials'

  const numbered = text.match(/^(?:Season\s*|S)(\d+)$/i)
  return numbered
    ? `Season ${Number(numbered[1])}`
    : text
}

/**
 * Matches the URL's `?season=` value (or the label prefix when the query
 * string is missing) to the season entries returned by the API.
 */
function resolveSeason(
  seasons: KuronoSeason[] | null,
  seasonFolder?: string,
  seasonLabel?: string,
): KuronoSeason | undefined {
  if (!seasons?.length)
    return undefined

  const folder = clean(seasonFolder).toLowerCase()
  if (folder) {
    const byFolder = seasons.find(season => season.seasonFolder.toLowerCase() === folder)
    if (byFolder)
      return byFolder
  }

  const label = clean(seasonLabel).toLowerCase()
  if (label) {
    const byFolder = seasons.find(season => season.seasonFolder.toLowerCase() === label)
    if (byFolder)
      return byFolder

    const number = label.match(/^(?:season\s*|s)(\d+)$/i)?.[1]
    const byNumber = number
      ? seasons.find(season => season.seasonNumber === Number(number))
      : undefined
    if (byNumber)
      return byNumber
  }

  if (folder || label)
    return undefined

  return seasons.find(season => season.seasonNumber === 1) ?? seasons[0]
}

/**
 * "<season> · Episode <n>" normally. Single-entry seasons with a custom label (a recap called
 * "Episode 6.5", an OVA called "OVA: Episode 13", a "Movie" season) already name the entry, so
 * the label is shown on its own instead of reading "Episode 6.5 · Episode 1".
 */
function formatEpisodeState(
  season: KuronoSeason | undefined,
  seasonName: string | undefined,
  episode: number,
): string {
  if (!seasonName)
    return `Episode ${episode}`

  const customSingleEntry = season?.episodes.length === 1
    && !/^(?:Season \d+|Specials)$/i.test(seasonName)
  return customSingleEntry
    ? seasonName
    : `${seasonName} · Episode ${episode}`
}

async function setWatchActivity(
  data: PresenceData,
  strings: ActivityStrings,
  slug: string,
  episode: number,
  seasonFolder: string | undefined,
  href: string,
  generation: number,
  routeKey: string,
): Promise<boolean> {
  const seasons = await fetchSeasons(slug)
  if (!isCurrentUpdate(generation, routeKey))
    return false

  const label = readPlayerLabel()
  const season = resolveSeason(seasons, seasonFolder, label.season)

  // The API's season 1 title is the series title; the watch overlay does not
  // exist until a stream is ready, which is why the page/DOM fallbacks matter.
  const series = readSeriesFromPage(slug)
    ?? seasons?.find(entry => entry.seasonNumber === 1)?.title
    ?? seasons?.[0]?.title

  const seasonName = season?.label
    ?? humanizeSeason(seasonFolder)
    ?? humanizeSeason(label.season)

  const heading = clean(document.querySelector('h1')?.textContent)
  const apiEpisodeTitle = season?.episodes.find(entry => entry.num === episode)?.title
  const headingIsSeries = !!heading && !!series
    && heading.toLowerCase() === series.toLowerCase()
  const episodeTitle = [
    label.episodeTitle,
    apiEpisodeTitle,
    headingIsSeries ? undefined : heading,
  ]
    .map(title => clean(title))
    .find(title => !isPlaceholderTitle(title))

  const episodeState = formatEpisodeState(season, seasonName, episode)

  // Browsing time only makes sense while nothing is playing.
  delete data.startTimestamp

  if (series) {
    data.details = clip(series)
    data.state = clip(episodeState)
    data.largeImageKey = posterUrl(slug)
    data.largeImageText = clip(episodeTitle ?? series)
    data.detailsUrl = `https://kurono.nl/series/${encodeURIComponent(slug)}`
    data.statusDisplayType = StatusDisplayType.Details
    data.buttons = [
      { label: strings.watchEpisode, url: href },
    ]
  }
  else {
    data.details = 'Watching an anime'
    data.state = clip(episodeState)
  }

  applyPlayback(data, strings)
  return true
}

/* -------------------------------------------------------------------------- */
/* Movies                                                                      */
/* -------------------------------------------------------------------------- */

/** Movie pages put the title in the <h1>, the player overlay and the <title>. */
function readMovieTitle(): string | undefined {
  const heading = clean(document.querySelector('h1')?.textContent)
  if (heading)
    return heading

  const pageTitle = clean(document.title)
  const year = pageTitle.match(/\(\d{4}\)/)
  if (pageTitle.startsWith('Watch ') && year?.index !== undefined) {
    const fromTitle = clean(pageTitle.slice('Watch '.length, year.index))
    if (fromTitle)
      return fromTitle
  }

  return clean(document.querySelector('[data-kurono-player] p')?.textContent) || undefined
}

/* -------------------------------------------------------------------------- */
/* Update loop                                                                 */
/* -------------------------------------------------------------------------- */

presence.on('UpdateData', async () => {
  const generation = ++updateGeneration
  const { pathname, href, search } = document.location
  const routeKey = getRouteKey(pathname, search)
  const strings = await presence.getStrings({
    play: 'general.playing',
    pause: 'general.paused',
    browse: 'general.browsing',
    reading: 'general.reading',
    watchEpisode: 'general.buttonViewEpisode',
    watchMovie: 'general.buttonWatchMovie',
  })

  if (!isCurrentUpdate(generation, routeKey))
    return

  const segments = pathname.split('/').filter(Boolean)
  const section = segments[0] ?? ''

  const data: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  if (section === 'watch' && segments[1]) {
    // Number() keeps fractional episodes (e.g. 5.5) intact; anything invalid means episode 1.
    const episode = Number(segments[2] ?? '1')
    const current = await setWatchActivity(
      data,
      strings,
      safeDecode(segments[1]),
      Number.isFinite(episode) && episode > 0
        ? episode
        : 1,
      new URLSearchParams(search).get('season') ?? undefined,
      href,
      generation,
      routeKey,
    )

    if (!current)
      return
  }
  else if (section === 'series' && segments[1]) {
    const slug = safeDecode(segments[1])
    const title = clean(document.querySelector('h1')?.textContent)

    data.details = 'Viewing anime details'
    if (title) {
      data.state = clip(title)
      data.largeImageKey = posterUrl(slug)
      data.largeImageText = clip(title)
    }
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'movies' && segments[1] && segments[2] === 'watch') {
    const slug = safeDecode(segments[1])
    const title = readMovieTitle()

    delete data.startTimestamp
    if (title) {
      data.details = clip(title)
      data.state = 'Movie'
      data.largeImageKey = posterUrl(slug)
      data.largeImageText = clip(title)
      data.detailsUrl = `https://kurono.nl/movies/${encodeURIComponent(slug)}`
      data.statusDisplayType = StatusDisplayType.Details
      data.buttons = [
        { label: strings.watchMovie, url: href },
      ]
    }
    else {
      data.details = 'Watching a movie'
    }

    applyPlayback(data, strings)
  }
  else if (section === 'movies' && segments[1]) {
    const slug = safeDecode(segments[1])
    const title = readMovieTitle()

    data.details = 'Viewing a movie'
    if (title) {
      data.state = clip(title)
      data.largeImageKey = posterUrl(slug)
      data.largeImageText = clip(title)
    }
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'movies') {
    data.details = 'Browsing movies'
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'read-online' && segments[1]) {
    // Reader header: <a href="/manga/online/<id>"><span>One Piece</span></a> … <span>Ch. 1</span>
    const [mangaId, chapterId] = [segments[1], segments[2]]
    const manga = await fetchManga(mangaId)
    if (!isCurrentUpdate(generation, routeKey))
      return

    const headerLink = document.querySelector<HTMLAnchorElement>('a[href^="/manga/online/"]')
    const header = headerLink?.parentElement
    // While the chapter is still loading (or failed to load) the header link reads "Back" instead of the title.
    const headerTitle = clean(headerLink?.querySelector('span')?.textContent)
    const title = (headerTitle && !/^back$/i.test(headerTitle)
      ? headerTitle
      : undefined) ?? manga?.title

    const headerTexts = [
      ...(header?.querySelectorAll('span') ?? []),
    ].map(span => clean(span.textContent))
    const chapterText = headerTexts.find(text => /^(?:Ch\.|Chapter|Vol\.)\s*[\d.]+/i.test(text))?.replace(/^Ch\.\s*/i, 'Chapter ')
      ?? manga?.chapters?.find(chapter => chapter.id === chapterId)?.chapter
    const chapterLabel = chapterText
      ? (/^(?:Chapter|Vol\.)/i.test(chapterText)
          ? chapterText
          : `Chapter ${chapterText}`)
      : undefined

    data.details = title
      ? clip(title)
      : 'Reading manga'
    if (title) {
      data.statusDisplayType = StatusDisplayType.Details
      data.largeImageKey = mangaCoverUrl(manga?.cover)
      data.largeImageText = clip(title)
    }
    if (chapterLabel)
      data.state = clip(chapterLabel)
    data.detailsUrl = `https://kurono.nl/manga/online/${mangaId}`
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.reading
  }
  else if (section === 'manga' && segments[1] === 'online' && segments[2]) {
    const mangaId = segments[2]
    const manga = await fetchManga(mangaId)
    if (!isCurrentUpdate(generation, routeKey))
      return

    const title = clean(document.querySelector('h1')?.textContent) || manga?.title

    data.details = 'Viewing manga'
    if (title) {
      data.state = clip(title)
      data.largeImageKey = mangaCoverUrl(manga?.cover)
      data.largeImageText = clip(title)
    }
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'manga') {
    data.details = 'Browsing manga'
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'novel' && segments[1] && segments[2]) {
    // Reader: /novel/<slug>/<chapter>; the novel title itself is not rendered here.
    const chapterTitle = clean(document.querySelector('h1')?.textContent)

    data.details = 'Reading a light novel'
    if (chapterTitle)
      data.state = clip(chapterTitle)
    data.detailsUrl = `https://kurono.nl/novel/${encodeURIComponent(safeDecode(segments[1]))}`
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.reading
  }
  else if (section === 'novel' && segments[1]) {
    const title = clean(document.querySelector('h1')?.textContent)
    const cover = document.querySelector<HTMLImageElement>('img[src*="/api/poster"]')?.src

    data.details = 'Viewing a light novel'
    if (title) {
      data.state = clip(title)
      data.largeImageText = clip(title)
    }
    data.largeImageKey = cover ?? ActivityAssets.Logo
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'novels') {
    data.details = 'Browsing light novels'
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'genre' && segments[1]) {
    data.details = 'Viewing genre'
    data.state = clip(clean(document.querySelector('h1')?.textContent) || safeDecode(segments[1]).replace(/-/g, ' '))
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'search') {
    const query = clean(new URLSearchParams(search).get('q'))

    data.details = query ? 'Searching for' : 'Browsing anime'
    if (query)
      data.state = clip(query)
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'browse') {
    data.details = 'Browsing anime'
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'latest') {
    data.details = 'Browsing latest episodes'
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'simulcasts') {
    data.details = 'Browsing simulcasts'
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'watchlist') {
    data.details = 'Browsing watchlist'
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'watch-parties') {
    data.details = 'Browsing watch parties'
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else if (section === 'news' && segments[1]) {
    const headline = clean(document.querySelector('h1')?.textContent)

    data.details = 'Reading anime news'
    if (headline)
      data.state = clip(headline)
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.reading
  }
  else if (section === 'news') {
    data.details = 'Browsing anime news'
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }
  else {
    data.details = 'Browsing Kurono'
    data.smallImageKey = ActivityAssets.Noro
    data.smallImageText = strings.browse
  }

  presence.setActivity(data)
})
