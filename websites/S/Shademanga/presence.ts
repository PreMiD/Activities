import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1582508946613342450',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum Assets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/S/Shademanga/assets/logo.png',
}

const SITE_NAME = 'Shademanga'
const NON_SERIES_ROUTES = new Set(['catalogo', 'favoritos'])
const CHAPTER_ROUTES = new Set(['capitulo', 'chapter'])
const READER_ROUTES = new Set(['reader'])
const ADULT_ROUTES = new Set(['adultos', 'hentai'])
const CHAPTER_PATTERN = /\bcap[ií]tulo\s+(\d+(?:\.\d+)?)/i
const EPISODE_PATTERN = /\bepisodio\s+(\d+(?:\.\d+)?)/i

presence.on('UpdateData', async () => {
  const { pathname, href } = document.location
  const path = pathname || '/'
  const presenceData = createBasePresence()

  if (isAdultPath(path) || isAgeRestrictedPage() || hasAdultBadge()) {
    presenceData.details = `Navegando en ${SITE_NAME}`
  }
  else if (isChapterPath(path)) {
    updateChapterPresence(presenceData, path, href)
  }
  else if (isAnimeWatchPath(path)) {
    updateAnimeWatchPresence(presenceData, path, href)
  }
  else if (isAnimePath(path)) {
    updateAnimePresence(presenceData, href)
  }
  else if (isSeriesPath(path)) {
    updateSeriesPresence(presenceData, href)
  }
  else if (isAnimeCatalogPath(path)) {
    updateAnimeCatalogPresence(presenceData)
  }
  else if (isCatalogPath(path)) {
    updateCatalogPresence(presenceData)
  }
  else {
    presenceData.details = `Navegando en ${SITE_NAME}`
  }

  await presence.setActivity(presenceData)
})

function createBasePresence(): PresenceData {
  return {
    type: ActivityType.Watching,
    name: SITE_NAME,
    details: `Navegando en ${SITE_NAME}`,
    largeImageKey: Assets.Logo,
    largeImageText: SITE_NAME,
    startTimestamp: browsingTimestamp,
  }
}

function updateCatalogPresence(data: PresenceData): void {
  const searchTerm = getSearchTerm()

  if (searchTerm) {
    data.details = 'Buscando series'
    data.state = searchTerm
  }
  else {
    data.details = 'Explorando el catálogo'
  }
}

function updateSeriesPresence(data: PresenceData, href: string): void {
  data.details = getSeriesTitle()
  data.state = 'Explorando capítulos'
  data.largeImageKey = getCoverImage() ?? Assets.Logo
  addButton(data, 'Ver Serie', href)
}

function updateChapterPresence(data: PresenceData, path: string, href: string): void {
  data.details = getChapterSeriesTitle(path)
  data.state = getChapterLabel(path)
  data.largeImageKey = getCoverImage() ?? Assets.Logo
  addButton(data, 'Leer Capítulo', href)
}

function updateAnimeCatalogPresence(data: PresenceData): void {
  data.details = 'Explorando el catálogo de anime'
}

function updateAnimePresence(data: PresenceData, href: string): void {
  data.details = getAnimeTitle()
  data.state = 'Explorando episodios'
  data.largeImageKey = getCoverImage() ?? Assets.Logo
  addButton(data, 'Ver Anime', href)
}

function updateAnimeWatchPresence(data: PresenceData, path: string, href: string): void {
  data.details = getAnimeTitle()
  data.state = getEpisodeLabel(path)
  data.largeImageKey = getCoverImage() ?? Assets.Logo
  addButton(data, 'Ver Episodio', href)
}

function addButton(data: PresenceData, label: string, url: string): void {
  if (label.length <= 32 && url.startsWith('https://')) {
    data.buttons = [
      { label, url },
    ]
  }
}

function isChapterPath(path: string): boolean {
  return getPathSegments(path).some(segment =>
    CHAPTER_ROUTES.has(segment)
    || READER_ROUTES.has(segment)
    || segment.startsWith('cap-'),
  )
}

function isAdultPath(path: string): boolean {
  const [section] = getPathSegments(path)
  return section
    ? ADULT_ROUTES.has(section)
    : false
}

function hasAdultBadge(): boolean {
  const badges = document.querySelectorAll('span[class*="bg-red-"]')

  for (const badge of badges) {
    if (badge.textContent?.trim() === '+18')
      return true
  }

  return false
}

function isAgeRestrictedPage(): boolean {
  const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content ?? ''
  return robots.includes('noindex') || document.title.startsWith('Contenido para mayores de 18')
}

function isAnimeCatalogPath(path: string): boolean {
  return path === '/anime' || path === '/anime/catalogo'
}

function isAnimePath(path: string): boolean {
  const [section, id] = getPathSegments(path)
  return section === 'anime' && Boolean(id) && id !== 'catalogo'
}

function isAnimeWatchPath(path: string): boolean {
  const [section, id, episode] = getPathSegments(path)
  return section === 'anime' && Boolean(id) && Boolean(episode)
}

function isSeriesPath(path: string): boolean {
  const [section, id] = getPathSegments(path)

  if (!section || !id)
    return false
  if (section !== 'serie' && section !== 'manga')
    return false

  return !NON_SERIES_ROUTES.has(id)
}

function isCatalogPath(path: string): boolean {
  return path === '/' || path === '/manga' || path.startsWith('/manga/catalogo')
}

function getPathSegments(path: string): string[] {
  return path.split('/').filter(segment => segment.length > 0)
}

function getSearchTerm(): string | null {
  const term = new URLSearchParams(document.location.search).get('s')?.trim()
  return term || null
}

function getSeriesTitle(): string {
  const heading = cleanText(document.querySelector('h1')?.textContent)

  if (heading)
    return stripSeriesHeading(heading)

  const title = extractTitleBeforeSeparator(getOgTitle() ?? document.title)
  return title ?? SITE_NAME
}

function getChapterSeriesTitle(path: string): string {
  if (isReaderPath(path)) {
    const readerTitle = getReaderSeriesTitle()
    if (readerTitle)
      return readerTitle
  }

  const breadcrumbTitle = getSeriesFromBreadcrumbs()
  if (breadcrumbTitle)
    return breadcrumbTitle

  const heading = cleanText(document.querySelector('h1')?.textContent)
  if (heading && !CHAPTER_PATTERN.test(heading))
    return stripSeriesHeading(heading)

  const pageTitle = getOgTitle() ?? document.title
  const titleFromMeta = extractTitleBeforeSeparator(pageTitle)

  if (titleFromMeta) {
    const seriesTitle = stripChapterSuffix(titleFromMeta)
    if (seriesTitle)
      return seriesTitle
  }

  return SITE_NAME
}

function getReaderSeriesTitle(): string | null {
  const seriesButton = document.querySelector<HTMLButtonElement>(
    'button[title][class*="flex-1"][class*="truncate"][class*="text-center"]',
  )
  const label = cleanText(seriesButton?.textContent)
  const title = cleanText(seriesButton?.title)?.replace(/^ir a la ficha de\s+/i, '')
  const candidate = label ?? title

  return candidate && !CHAPTER_PATTERN.test(candidate)
    ? candidate
    : null
}

function isReaderPath(path: string): boolean {
  return getPathSegments(path).includes('reader')
}

function getSeriesFromBreadcrumbs(): string | null {
  const links = document.querySelectorAll<HTMLAnchorElement>(
    'nav[aria-label*="breadcrumb" i] a, nav[aria-label*="migas" i] a, [class*="breadcrumb" i] a',
  )
  let seriesTitle: string | null = null

  for (const link of links) {
    const isSeriesLink = link.pathname.includes('/serie/') && !isChapterPath(link.pathname)
    const text = cleanText(link.textContent)

    if (isSeriesLink && text)
      seriesTitle = text
  }

  return seriesTitle
}

function getChapterLabel(path: string): string {
  const textSources = [
    document.querySelector('h1')?.textContent,
    document.querySelector('h2')?.textContent,
    getOgTitle(),
    document.title,
  ]

  for (const source of textSources) {
    const match = cleanText(source)?.match(CHAPTER_PATTERN)
    const number = match?.[1]

    if (number)
      return `Capítulo ${number}`
  }

  const number = getChapterNumberFromPath(path)
  return number
    ? `Capítulo ${number}`
    : 'Leyendo capítulo'
}

function getChapterNumberFromPath(path: string): string | null {
  const segments = getPathSegments(path)
  const index = segments.findIndex(segment =>
    CHAPTER_ROUTES.has(segment) || segment.startsWith('cap-'),
  )

  if (index === -1)
    return null

  const current = segments[index]
  if (!current)
    return null

  if (current.startsWith('cap-')) {
    const suffix = current.slice('cap-'.length)
    return isNumericValue(suffix)
      ? suffix
      : null
  }

  const next = segments[index + 1]
  return next && isNumericValue(next)
    ? next
    : null
}

function isNumericValue(value: string): boolean {
  return /^\d+(?:\.\d+)?$/.test(value)
}

function getAnimeTitle(): string {
  const heading = cleanText(document.querySelector('h1')?.textContent)

  if (heading && !EPISODE_PATTERN.test(heading))
    return heading

  const title = extractTitleBeforeSeparator(getOgTitle() ?? document.title)
  if (title)
    return stripAnimeTitle(title)

  return heading ?? SITE_NAME
}

function getEpisodeLabel(path: string): string {
  const segments = getPathSegments(path)
  const last = segments[segments.length - 1]

  if (last && isNumericValue(last))
    return `Episodio ${last}`

  const textSources = [
    document.querySelector('h1')?.textContent,
    getOgTitle(),
    document.title,
  ]

  for (const source of textSources) {
    const match = cleanText(source)?.match(EPISODE_PATTERN)
    const number = match?.[1]

    if (number)
      return `Episodio ${number}`
  }

  return 'Viendo episodio'
}

function getCoverImage(): string | null {
  const candidates = [
    document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content,
    document.querySelector<HTMLImageElement>('img[class*="portada" i]')?.src,
    document.querySelector<HTMLImageElement>('img[src*="portada" i]')?.src,
  ]

  for (const candidate of candidates) {
    const url = candidate?.trim()
    if (url?.startsWith('https://'))
      return url
  }

  return null
}

function getOgTitle(): string | null {
  return cleanText(document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content)
}

function extractTitleBeforeSeparator(title: string | null | undefined): string | null {
  const [firstPart] = cleanText(title)?.split(/\s+[—–|-]\s+/) ?? []
  const cleaned = cleanSeoTitle(firstPart)

  return cleaned && cleaned !== SITE_NAME
    ? cleaned
    : null
}

function cleanSeoTitle(value: string | null | undefined): string | null {
  const cleaned = cleanText(value)
    ?.replace(/:\s*leer\s+manga\s+online.*/i, '')
    .replace(/\s*[-|–]\s*shademanga.*/i, '')
    .trim()

  return cleaned || null
}

function stripSeriesHeading(heading: string): string {
  const stripped = heading
    .replace(/^leer\s+/i, '')
    .replace(/\s+(?:online|manga)$/i, '')
    .trim()

  return stripped || heading
}

function stripChapterSuffix(title: string): string | null {
  const stripped = title
    .replace(/\s+(?:cap[ií]tulo|chapter|cap)\s+\S.*$/i, '')
    .trim()

  return stripped || null
}

function stripAnimeTitle(title: string): string {
  const stripped = title
    .replace(/^ver\s+/i, '')
    .replace(/\s+episodio\s+\d.*$/i, '')
    .replace(/\s+(?:online\s+)?(?:gratis\s+)?sub\s+español(?:\s+gratis)?$/i, '')
    .replace(/\s+online$/i, '')
    .trim()

  return stripped || title
}

function cleanText(value: string | null | undefined): string | null {
  const trimmed = value?.replace(/\s+/g, ' ').trim()
  return trimmed || null
}
