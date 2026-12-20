export interface AnimeData {
  slug: string | null
  title: string
  season?: number
  episode?: number
  movie?: number
}

interface KitsuAnimeResponse {
  data?: {
    attributes?: {
      posterImage?: {
        small?: string
        medium?: string
        large?: string
        original?: string
      } | null
    }
  }[]
}

const KITSU_ANIME_API = 'https://kitsu.io/api/edge/anime'

function getAnimeTitle(): string {
  //* Episode pages put "Title · Staffel 1 · Episode 1" into the heading.
  const context = document.querySelector('.episode-title__context')?.textContent
  if (context)
    return context.split('·')[0]!.trim() || 'AniWorld'

  return document.querySelector('.series-hero__title')?.textContent?.trim()
    || document.title.replace(/\s*\|\s*AniWorld\s*$/i, '').replace(/\s+(?:S\d+E\d+|Staffel \d+|Season \d+)$/i, '').trim()
    || 'AniWorld'
}

export function getAnimeData(): AnimeData {
  const path = document.location.pathname.toLowerCase()
  const season = path.match(/\/staffel-(\d+)/)?.[1]
  const episode = Number(path.match(/\/episode-(\d+)/)?.[1]) || undefined

  //* Movies live under "staffel-0" since the redesign, /filme/film-N is the old scheme.
  const movie = season === '0'
    ? episode
    : Number(path.match(/\/filme\/film-(\d+)/)?.[1]) || undefined

  return {
    slug: path.match(/^\/anime\/(?:stream\/)?([^/]+)/)?.[1] ?? null,
    title: getAnimeTitle(),
    season: movie === undefined && season !== undefined
      ? Number(season)
      : undefined,
    episode: movie === undefined
      ? episode
      : undefined,
    movie,
  }
}

export async function fetchCover(title: string): Promise<string | undefined> {
  const url = new URL(KITSU_ANIME_API)
  url.searchParams.set('filter[text]', title)
  url.searchParams.set('page[limit]', '1')
  url.searchParams.set('fields[anime]', 'posterImage')

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/vnd.api+json' },
    })
    if (!response.ok)
      return undefined

    const { data }: KitsuAnimeResponse = await response.json()
    const poster = data?.[0]?.attributes?.posterImage

    //* Discord renders the large image at roughly 300px, so `small` is enough.
    return poster?.small ?? poster?.medium ?? poster?.original ?? undefined
  }
  catch {
    return undefined
  }
}
