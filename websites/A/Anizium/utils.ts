import type { AniziumSettings, KlausAnimeData, KlausPageState, SiteLocale } from './types.js'
import { supports } from 'premid'
import { DEFAULT_WATCHING_STATE, SYSTEM_TITLES } from './constants.js'
import { ActivityAssets } from './types.js'

export function getLogo(logoType: number): ActivityAssets {
  switch (logoType) {
    case 1:
      return ActivityAssets.AnimatedLogo2
    case 2:
      return ActivityAssets.Logo
    case 3:
      return ActivityAssets.LogoNoBg
    default:
      return ActivityAssets.AnimatedLogo
  }
}

export function getLocale(klausLang?: string): SiteLocale {
  if (klausLang === 'en' || klausLang === 'tr')
    return klausLang

  try {
    const stored = localStorage.getItem('language')
    if (stored === 'en' || stored === 'tr')
      return stored
  }
  catch {}

  if (document.location.hostname.endsWith('.de'))
    return 'en'

  return navigator.language.toLowerCase().includes('tr')
    ? 'tr'
    : 'en'
}

export function truncate(text: string, max = 128): string {
  return text.length > max
    ? `${text.slice(0, max - 1)}…`
    : text
}

export function normalizeImageUrl(rawUrl?: string | null): string | null {
  const trimmed = rawUrl?.trim()
  if (
    !trimmed
    || trimmed.startsWith('data:')
    || trimmed.includes('/assets/images/loading')
    || trimmed.includes('/assets/images/transparan')
    || trimmed.includes('/assets/images/user/default')
  ) {
    return null
  }

  try {
    const parsed = new URL(trimmed, document.location.origin)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
      return null

    if (parsed.hostname.endsWith('.anizium.co'))
      parsed.hostname = parsed.hostname.replace(/\.anizium\.co$/, '.anizium.de')

    return parsed.toString()
  }
  catch {
    return null
  }
}

export function readElementImage(selector: string): string | null {
  const img = document.querySelector<HTMLImageElement>(selector)
  if (!img)
    return null

  return normalizeImageUrl(img.dataset.src || img.getAttribute('src') || img.src)
}

export function readBannerBackground(selector: string): string | null {
  const element = document.querySelector<HTMLElement>(selector)
  if (!element)
    return null

  const bg = element.style.background || element.style.backgroundImage || window.getComputedStyle(element).backgroundImage
  const match = bg.match(/url\(["']?([^"')]+)["']?\)/)
  return normalizeImageUrl(match?.[1])
}

export function isSpaLoaderActive(): boolean {
  const loader = document.querySelector<HTMLElement>('.loader.simple-loader')
  if (!loader)
    return false

  const inlineDisplay = loader.style.display
  if (inlineDisplay === 'none')
    return false

  return window.getComputedStyle(loader).display !== 'none'
}

export function parseCleanDocumentTitle(): string | null {
  const raw = document.title.trim()
  if (!raw || SYSTEM_TITLES.has(raw))
    return null

  const withoutSite = raw.replace(/\s*-\s*Anizium\s*$/i, '').trim()
  if (!withoutSite || SYSTEM_TITLES.has(withoutSite))
    return null

  const cleaned = withoutSite
    .replace(/\s+(?:(?:\d+\.\s*(?:Sezon|Season)|(?:Sezon|Season)\s+\d+)\s+)?(?:\d+\.\s*(?:Bölüm|Episode)|(?:Bölüm|Episode)\s+\d+)(?:\s+(?:İzle|Watch))?\s*$/i, '')
    .replace(/\s+S\d+\s*B\d+(?:\s+(?:İzle|Watch))?\s*$/i, '')
    .replace(/\s+(?:İzle|Watch)\s*$/i, '')
    .trim()

  return cleaned && !SYSTEM_TITLES.has(cleaned)
    ? cleaned
    : null
}

export function buildCanonicalUrl(pathname: string, allowedParams: string[] = []): string {
  const current = new URL(document.location.href)
  const clean = new URL(pathname, current.origin)

  for (const key of allowedParams) {
    const val = current.searchParams.get(key)
    if (val)
      clean.searchParams.set(key, val)
  }

  return clean.toString()
}

export function formatTemplate(
  template: string,
  values: Record<string, string | null | undefined>,
): string {
  let output = template
  for (const [key, val] of Object.entries(values))
    output = output.replaceAll(`%${key}%`, val ?? '')

  return output
    .replace(/\s*[|•-]\s*(?=[|•-]|$)/g, '')
    .replace(/^\s*[|•-]\s*/, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function extractSlug(pathname: string, prefix: '/anime/' | '/watch/'): string {
  const raw = pathname.slice(prefix.length).replaceAll('/', '').trim()
  try {
    return decodeURIComponent(raw)
  }
  catch {
    return raw
  }
}

export function matchesAnimeSlug(anime: KlausAnimeData | undefined, slug: string): boolean {
  if (!anime || !slug)
    return false

  const target = slug.toLowerCase()
  return String(anime.ID ?? '').toLowerCase() === target
    || String(anime.sef ?? '').toLowerCase() === target
}

export function isExplicitDomVisible(): boolean {
  const adultBadge = document.querySelector<HTMLElement>('#adult_info')
  return Boolean(adultBadge && adultBadge.style.display !== 'none')
}

export function buildTooltip(title: string, anime: KlausAnimeData | null): string {
  const parts = [
    title,
    anime?.quality
      ? anime.quality.toUpperCase()
      : null,
    anime?.imdb_point
      ? `IMDb ${anime.imdb_point}`
      : null,
    anime?.release_year
      ? String(anime.release_year)
      : null,
  ].filter(Boolean)

  return truncate(parts.join(' • '))
}

export async function getSettings(presence: Presence): Promise<AniziumSettings> {
  const [
    privacy,
    showBrowsing,
    hideWhenPaused,
    usePresenceName,
    showEpisodeTitle,
    showPosters,
    logoType,
    showButtons,
    showTimestamp,
    watchingDetails,
    watchingState,
  ] = await Promise.all([
    presence.getSetting<boolean>('privacy').catch(() => true),
    presence.getSetting<boolean>('showBrowsing').catch(() => true),
    presence.getSetting<boolean>('hideWhenPaused').catch(() => false),
    presence.getSetting<boolean>('usePresenceName').catch(() => true),
    presence.getSetting<boolean>('showEpisodeTitle').catch(() => true),
    presence.getSetting<boolean>('showPosters').catch(() => true),
    presence.getSetting<number>('logoType').catch(() => 0),
    presence.getSetting<boolean>('showButtons').catch(() => true),
    presence.getSetting<boolean>('showTimestamp').catch(() => true),
    presence.getSetting<string>('watchingDetails').catch(() => '%anime_title%'),
    presence.getSetting<string>('watchingState').catch(() => DEFAULT_WATCHING_STATE),
  ])

  return {
    privacy,
    showBrowsing,
    hideWhenPaused,
    usePresenceName,
    showEpisodeTitle,
    showPosters,
    logoType,
    showButtons,
    showTimestamp,
    watchingDetails,
    watchingState,
  }
}

export async function readKlausState(presence: Presence): Promise<KlausPageState | null> {
  if (supports(presence, 'execInPage')) {
    return presence.execInPage<KlausPageState>({
      get: '_klaus',
      pick: [
        'language_value',
        'anime.ID',
        'anime.sef',
        'anime.name',
        'anime.type',
        'anime.poster',
        'anime.banner',
        'anime.details_banner',
        'anime.imdb_point',
        'anime.release_year',
        'anime.quality',
        'anime.age',
        'anime.season',
        'anime.episode',
        'episode.number',
        'episode.name',
        'episode.adult',
        'episode.ova',
        'episode.filler',
      ],
    }).catch(() => null)
  }

  return null
}
