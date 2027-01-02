import type { LocaleStrings } from '../constants.js'
import type { AniziumSettings, IframeVideoData, KlausPageState } from '../types.js'
import { Assets, getTimestamps, StatusDisplayType } from 'premid'
import { DEFAULT_WATCHING_STATE } from '../constants.js'
import {
  buildCanonicalUrl,
  buildTooltip,
  extractSlug,
  formatTemplate,
  isExplicitDomVisible,
  matchesAnimeSlug,
  normalizeImageUrl,
  parseCleanDocumentTitle,
  readBannerBackground,
  readElementImage,
  truncate,
} from '../utils.js'

export function handleWatchRoute(
  presenceData: PresenceData,
  pathname: string,
  params: URLSearchParams,
  settings: AniziumSettings,
  klausState: KlausPageState | null,
  video: IframeVideoData | null,
  t: LocaleStrings,
): boolean {
  const slug = extractSlug(pathname, '/watch/')
  const matchedAnime = matchesAnimeSlug(klausState?.anime, slug)
    ? klausState!.anime!
    : null

  const hasStaleKlausAnime = Boolean(klausState?.anime?.ID && !matchedAnime)
  const watchDomReady = Boolean(document.querySelector('#content .site-video'))

  if (!matchedAnime && (hasStaleKlausAnime || !watchDomReady))
    return false

  const seasonParam = params.get('season') || (matchedAnime?.season
    ? String(matchedAnime.season)
    : null)
  const episodeParam = params.get('episode') || (matchedAnime?.episode
    ? String(matchedAnime.episode)
    : null)

  const matchedEpisode = matchedAnime && klausState?.episode
    && (!episodeParam || String(klausState.episode.number) === episodeParam)
    ? klausState.episode
    : null

  const isExplicit = Boolean(
    (matchedAnime?.age && matchedAnime.age >= 18)
    || matchedEpisode?.adult
    || isExplicitDomVisible(),
  )

  if (isExplicit) {
    presenceData.details = 'Anizium'
    presenceData.state = t.watchingAnime
  }
  else {
    const animeTitle = matchedAnime?.name?.trim() || parseCleanDocumentTitle()
    if (!animeTitle)
      return false

    const poster = settings.showPosters
      ? (normalizeImageUrl(matchedAnime?.poster)
        || readElementImage('.details-part .col-2 .image-box img')
        || normalizeImageUrl(matchedAnime?.details_banner || matchedAnime?.banner))
      : null

    if (poster)
      presenceData.largeImageKey = poster

    presenceData.largeImageText = buildTooltip(animeTitle, matchedAnime)

    const isMovie = matchedAnime
      ? matchedAnime.type !== 'series'
      : !(seasonParam && episodeParam)

    const episodeTitle = matchedEpisode?.name?.trim() || null
    const episodeTag = matchedEpisode?.ova
      ? 'OVA'
      : matchedEpisode?.filler
        ? 'Filler'
        : null

    if (settings.usePresenceName) {
      presenceData.name = animeTitle
      presenceData.statusDisplayType = StatusDisplayType.Name

      if (isMovie) {
        presenceData.details = (settings.showEpisodeTitle && episodeTitle)
          ? episodeTitle
          : t.movie
        const movieMeta = [
          matchedAnime?.release_year
            ? String(matchedAnime.release_year)
            : null,
          matchedAnime?.imdb_point
            ? `IMDb ${matchedAnime.imdb_point}`
            : null,
        ].filter(Boolean).join(' • ')

        if (movieMeta)
          presenceData.state = movieMeta
      }
      else if (seasonParam && episodeParam) {
        const seasonEpisodeLine = [
          `${t.season} ${seasonParam}`,
          `${t.episode} ${episodeParam}`,
          episodeTag,
        ].filter(Boolean).join(' • ')

        if (settings.showEpisodeTitle && episodeTitle) {
          presenceData.details = truncate(episodeTitle)
          presenceData.state = seasonEpisodeLine
        }
        else {
          presenceData.details = `${t.season} ${seasonParam}`
          presenceData.state = [
            `${t.episode} ${episodeParam}`,
            episodeTag,
          ].filter(Boolean).join(' • ')
        }
      }
      else {
        presenceData.details = t.watchingAnime
      }
    }
    else {
      presenceData.statusDisplayType = StatusDisplayType.Details
      const placeholders = {
        anime_title: animeTitle,
        episode_title: episodeTitle,
        season: seasonParam,
        episode: episodeParam,
      }

      presenceData.details = truncate(
        formatTemplate(settings.watchingDetails || '%anime_title%', placeholders) || animeTitle,
      )

      if (isMovie) {
        presenceData.state = (settings.showEpisodeTitle && episodeTitle)
          ? truncate(`${t.movie} • ${episodeTitle}`)
          : t.movie
      }
      else {
        const defaultTemplate = (settings.showEpisodeTitle && episodeTitle)
          ? `${t.season} %season% • ${t.episode} %episode% • %episode_title%`
          : `${t.season} %season% • ${t.episode} %episode%`
        const stateTemplate = (!settings.watchingState || settings.watchingState === DEFAULT_WATCHING_STATE)
          ? defaultTemplate
          : settings.watchingState
        const formattedState = formatTemplate(stateTemplate, placeholders)
        if (formattedState)
          presenceData.state = truncate(formattedState)
      }
    }

    const animeId = matchedAnime?.ID
      ? String(matchedAnime.ID)
      : slug
    const watchUrl = buildCanonicalUrl(pathname, ['season', 'episode'])
    const animeUrl = animeId
      ? buildCanonicalUrl(`/anime/${encodeURIComponent(animeId)}`)
      : null

    if (settings.showButtons) {
      presenceData.detailsUrl = watchUrl
      presenceData.largeImageUrl = animeUrl ?? watchUrl

      const watchButton: ButtonData = {
        label: isMovie ? t.buttonWatchMovie : t.buttonWatchEpisode,
        url: watchUrl,
      }

      presenceData.buttons = animeUrl
        ? [
            { label: t.buttonViewAnime, url: animeUrl },
            watchButton,
          ]
        : [watchButton]
    }
  }

  if (video) {
    presenceData.smallImageKey = video.paused ? Assets.Pause : Assets.Play
    presenceData.smallImageText = video.paused ? t.paused : t.playing

    if (video.paused || !settings.showTimestamp) {
      delete presenceData.startTimestamp
      delete presenceData.endTimestamp
    }
    else {
      const [start, end] = getTimestamps(
        Math.floor(video.currentTime),
        Math.floor(video.duration),
      )
      presenceData.startTimestamp = start
      presenceData.endTimestamp = end
    }
  }

  return true
}

export function handleAnimeRoute(
  presenceData: PresenceData,
  pathname: string,
  settings: AniziumSettings,
  klausState: KlausPageState | null,
  t: LocaleStrings,
): boolean {
  const slug = extractSlug(pathname, '/anime/')
  const matchedAnime = matchesAnimeSlug(klausState?.anime, slug)
    ? klausState!.anime!
    : null

  const hasStaleKlausAnime = Boolean(klausState?.anime?.ID && !matchedAnime)
  const detailsDomReady = Boolean(document.querySelector('#content .tv-show-detail'))

  if (!matchedAnime && (hasStaleKlausAnime || !detailsDomReady))
    return false

  const isExplicit = Boolean(
    (matchedAnime?.age && matchedAnime.age >= 18) || isExplicitDomVisible(),
  )

  presenceData.smallImageKey = Assets.Viewing
  presenceData.smallImageText = t.viewingAnime

  if (isExplicit) {
    presenceData.details = 'Anizium'
    presenceData.state = t.viewingAnime
    return true
  }

  const animeTitle = matchedAnime?.name?.trim() || parseCleanDocumentTitle()
  if (!animeTitle)
    return false

  const poster = settings.showPosters
    ? (normalizeImageUrl(matchedAnime?.poster)
      || readBannerBackground('.overlay-wrapper.iq-main-slider'))
    : null

  if (poster)
    presenceData.largeImageKey = poster

  presenceData.largeImageText = buildTooltip(animeTitle, matchedAnime)

  const selectedSeason = document.querySelector<HTMLSelectElement>('#animeDetails_season')?.value
  const subline = selectedSeason && matchedAnime?.type === 'series'
    ? t.viewingSeasonEpisodes(selectedSeason)
    : t.viewingAnime

  if (settings.usePresenceName) {
    presenceData.name = animeTitle
    presenceData.statusDisplayType = StatusDisplayType.Name
    presenceData.details = subline
  }
  else {
    presenceData.statusDisplayType = StatusDisplayType.Details
    presenceData.details = truncate(animeTitle)
    presenceData.state = subline
  }

  const animeId = matchedAnime?.ID
    ? String(matchedAnime.ID)
    : slug
  const animeUrl = animeId
    ? buildCanonicalUrl(`/anime/${encodeURIComponent(animeId)}`)
    : buildCanonicalUrl(pathname)

  if (settings.showButtons) {
    presenceData.detailsUrl = animeUrl
    presenceData.largeImageUrl = animeUrl
    presenceData.buttons = [
      {
        label: t.buttonViewAnime,
        url: animeUrl,
      },
    ]
  }

  return true
}
