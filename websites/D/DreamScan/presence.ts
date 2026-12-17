import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1581339560539848989',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/D/DreamScan/assets/logo.png',
}

interface DreamScanPresencePayload {
  service?: string
  enabled?: boolean
  view?: string
  title?: string
  slug?: string
  chapterSlug?: string
  chapterLabel?: string
  format?: string
  page?: number
  totalPages?: number
  chaptersCount?: number
  cover?: string
  url?: string
  mangaUrl?: string
  isNsfw?: boolean
  privacy?: boolean
  startedAt?: number
}

function readDomPresenceState(): DreamScanPresencePayload | null {
  try {
    const el = document.getElementById('dreamscan-presence-state')
    if (!el || !el.textContent)
      return null
    return JSON.parse(el.textContent) as DreamScanPresencePayload
  }
  catch {
    return null
  }
}

function resolveHttpsImage(url?: string): string {
  if (!url)
    return ActivityAssets.Logo
  if (url.startsWith('https://'))
    return url
  if (url.startsWith('/'))
    return `https://dreamscan.cc${url}`
  return ActivityAssets.Logo
}

function getFallbackFromUrl(): DreamScanPresencePayload {
  const path = document.location.pathname || '/'
  const titleClean = (document.title || 'DreamScan')
    .replace(/\s*-\s*DreamScan.*$/i, '')
    .trim()

  if (path.startsWith('/read/'))
    return { view: 'reader', title: titleClean || 'Lecture en cours' }
  if (path.startsWith('/manga/'))
    return { view: 'manga', title: titleClean || 'Fiche Manga' }
  if (path.startsWith('/webtoons'))
    return { view: 'webtoons' }
  if (path.startsWith('/comics'))
    return { view: 'comics' }
  if (path.startsWith('/catalog'))
    return { view: 'catalog' }
  if (path.startsWith('/categories') || path.startsWith('/category/'))
    return { view: 'categories' }
  if (path.startsWith('/planning') || path.startsWith('/sorties'))
    return { view: 'planning' }
  if (path.startsWith('/anime-to-scan') || path.startsWith('/passerelle'))
    return { view: 'passerelle' }
  if (path.startsWith('/wrapped') || path.startsWith('/top9'))
    return { view: 'wrapped' }
  if (path.startsWith('/partenaires') || path.startsWith('/partenaire/'))
    return { view: 'partners' }
  if (path.startsWith('/compte') || path.startsWith('/account') || path.startsWith('/history'))
    return { view: 'account' }
  return { view: 'home' }
}

const DEFAULT_VIEW_LABEL = { details: 'Parcourt DreamScan', state: 'À la une & dernières sorties' }

const VIEW_LABELS: Record<string, { details: string, state: string }> = {
  home: DEFAULT_VIEW_LABEL,
  catalog: { details: 'Explore le catalogue', state: 'Mangas, Webtoons & Comics VF' },
  webtoons: { details: 'Explore les Webtoons', state: 'Manhwa & Manhua en HD' },
  comics: { details: 'Explore les Comics & BD', state: 'Éditions US & Franco-Belge' },
  categories: { details: 'Filtre par genres', state: 'Shōnen, Seinen, Shōjo & plus' },
  planning: { details: 'Consulte le planning', state: 'Calendrier des sorties hebdo' },
  upcoming: { details: 'Suit les sorties à venir', state: 'Comptes à rebours & spoils' },
  passerelle: { details: 'Anime vers Scan', state: 'Cherche où reprendre après l\'anime' },
  partners: { details: 'Découvre les équipes', state: 'Scantrads & partenaires VF' },
  wrapped: { details: 'Prépare son Top 9 Wrapped', state: 'Sélection personnelle DreamScan' },
  account: { details: 'Consulte son espace lecteur', state: 'Favoris, historique & statistiques' },
  random: { details: 'Tente une découverte aléatoire', state: 'Tirage d\'une nouvelle série' },
  api: { details: 'Consulte l\'API publique', state: 'Documentation développeurs' },
  mihon: { details: 'Configure l\'extension Mihon', state: 'Source officielle DreamScan' },
  extension: { details: 'Découvre l\'extension navigateur', state: 'Chrome, Firefox & Edge' },
  favorites: { details: 'Consulte ses coups de cœur', state: 'Sélection éditoriale DreamScan' },
  legal: { details: 'Consulte les mentions légales', state: 'DMCA / Confidentialité' },
}

presence.on('UpdateData', async () => {
  const domState = readDomPresenceState() || getFallbackFromUrl()
  if (domState.enabled === false) {
    presence.clearActivity()
    return
  }

  const [privacySetting, showCover, showPageProgress, showButtons] = await Promise.all([
    presence.getSetting<boolean>('privacy').catch(() => false),
    presence.getSetting<boolean>('showCover').catch(() => true),
    presence.getSetting<boolean>('showPageProgress').catch(() => true),
    presence.getSetting<boolean>('showButtons').catch(() => true),
  ])

  const isDiscreet = Boolean(privacySetting || domState.privacy || domState.isNsfw)
  const view = domState.view || 'home'
  const coverUrl = (!isDiscreet && showCover)
    ? resolveHttpsImage(domState.cover)
    : ActivityAssets.Logo
  const currentUrl = (!isDiscreet && domState.url && domState.url.startsWith('https://'))
    ? domState.url
    : document.location.href

  const presenceData: MediaPresenceData = {
    type: ActivityType.Watching,
    largeImageKey: coverUrl,
    largeImageText: 'DreamScan · Scans VF HD sans pub',
    startTimestamp: domState.startedAt || browsingTimestamp,
  }

  if (coverUrl !== ActivityAssets.Logo) {
    presenceData.smallImageKey = ActivityAssets.Logo
    presenceData.smallImageText = 'DreamScan HD'
  }

  if (isDiscreet) {
    if (view === 'reader')
      presenceData.details = 'Lit un scan en ligne'
    else
      presenceData.details = 'Navigue sur DreamScan'
    presenceData.state = 'Lecture haute définition'
    presence.setActivity(presenceData)
    return
  }

  if (view === 'reader') {
    const title = domState.title || 'Manga'
    const chapter = domState.chapterLabel || 'Chapitre en cours'
    const hasPages = Boolean(showPageProgress && domState.page && domState.totalPages)
    presenceData.details = `Lit ${title}`
    if (hasPages)
      presenceData.state = `${chapter} · Page ${domState.page}/${domState.totalPages}`
    else
      presenceData.state = chapter
    presenceData.largeImageText = `${title} · ${domState.format || 'Scan HD'}`

    if (showButtons) {
      let readerUrl = ''
      if (currentUrl.includes('/read/'))
        readerUrl = currentUrl
      let mangaUrl = ''
      if (domState.mangaUrl && domState.mangaUrl.includes('/manga/'))
        mangaUrl = domState.mangaUrl

      if (readerUrl && mangaUrl && mangaUrl !== readerUrl) {
        presenceData.buttons = [
          { label: 'Lire ce chapitre', url: readerUrl },
          { label: 'Voir la fiche', url: mangaUrl },
        ]
      }
      else if (readerUrl) {
        presenceData.buttons = [
          { label: 'Lire ce chapitre', url: readerUrl },
        ]
      }
      else if (mangaUrl) {
        presenceData.buttons = [
          { label: 'Voir la fiche', url: mangaUrl },
        ]
      }
    }
  }
  else if (view === 'manga') {
    const title = domState.title || 'Œuvre DreamScan'
    let chTxt = ''
    if (domState.chaptersCount)
      chTxt = ` · ${domState.chaptersCount} chapitres`
    presenceData.details = title
    presenceData.state = `${domState.format || 'Manga'}${chTxt}`
    presenceData.largeImageText = `Fiche ${title} sur DreamScan`

    if (showButtons) {
      let mangaUrl = ''
      if (domState.mangaUrl && domState.mangaUrl.includes('/manga/'))
        mangaUrl = domState.mangaUrl
      else if (currentUrl.includes('/manga/'))
        mangaUrl = currentUrl

      if (mangaUrl) {
        presenceData.buttons = [
          { label: 'Voir la fiche', url: mangaUrl },
        ]
      }
    }
  }
  else {
    const mapped = VIEW_LABELS[view] ?? DEFAULT_VIEW_LABEL
    presenceData.details = mapped.details
    presenceData.state = mapped.state
  }

  presence.setActivity(presenceData)
})
