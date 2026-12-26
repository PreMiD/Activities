import { ActivityType, Assets, getTimestamps } from 'premid'

const presence = new Presence({
  clientId: '1484694222131953759',
})

const SITE_NAME = 'AniPM'
const LOGO = 'https://i.imgur.com/Izo1EpV.png'

const browsingTimestamp = Math.floor(Date.now() / 1000)

interface MediaState {
  currentTime: number
  duration: number
  paused: boolean
}

let iframeMedia: (MediaState & {
  receivedAt: number
  episodeKey: string
}) | undefined

function getEpisodeKey(): string {
  const { pathname, search } = document.location
  const episodeParam = new URLSearchParams(search).get('ep')

  return `${pathname.replace(/\/+$/, '')}|${episodeParam ?? ''}`
}

presence.on('iFrameData', (data: unknown) => {
  const media = (data as { media?: MediaState } | undefined)?.media

  if (media) {
    iframeMedia = {
      ...media,
      receivedAt: Date.now(),
      episodeKey: getEpisodeKey(),
    }
  }
  else {
    iframeMedia = undefined
  }
})

function getMedia(): MediaState | undefined {
  if (iframeMedia) {
    if (iframeMedia.episodeKey !== getEpisodeKey()) {
      iframeMedia = undefined
    }
    else if (Date.now() - iframeMedia.receivedAt < 10_000) {
      return iframeMedia
    }
    else {
      iframeMedia = undefined
    }
  }

  const video = document.querySelector<HTMLVideoElement>('video')

  if (video && video.readyState > 0) {
    return {
      currentTime: video.currentTime,
      duration: video.duration,
      paused: video.paused,
    }
  }

  return undefined
}

function getEpisode(): string | undefined {
  const headingEpisode = document
    .querySelector('.ytw-title__n')
    ?.textContent
    ?.match(/^\s*(\d+)\s*\.?/)?.[1]

  if (headingEpisode)
    return headingEpisode

  const { pathname, search } = document.location
  const fromPath = pathname.match(/\/episode-(\d+)/i)?.[1]

  if (fromPath)
    return fromPath

  return new URLSearchParams(search).get('ep')?.match(/^e(\d+)\./i)?.[1]
}

function cleanTitle(raw: string | null | undefined): string {
  const cleaned = (raw ?? '')
    .replace(/\s+/g, ' ')
    .replace(/^\s*watch\s+/i, '')
    .replace(/\s*[·|–—-]\s*ani\.?pm.*$/i, '')
    .replace(/[\s,:–—-]+(?:episode|ep)\.?\s*\d.*$/i, '')
    .replace(/\s+english\s+(?:sub|dub)\b.*$/i, '')
    .replace(/\s+online\s+free\b.*$/i, '')
    .trim()

  if (/^(?:episode|ep)\b/i.test(cleaned))
    return ''

  return cleaned
}

function getSeriesLink(): HTMLAnchorElement | undefined {
  const currentPath = document.location.pathname
    .replace(/\/episode-\d+\/?$/i, '')
    .replace(/\/$/, '')

  return Array.from(
    document.querySelectorAll<HTMLAnchorElement>('a[href]'),
  )
    .filter((link) => {
      try {
        const url = new URL(link.href, document.location.origin)
        const text = link.textContent?.trim() ?? ''

        return url.origin === document.location.origin
          && url.pathname.replace(/\/$/, '') === currentPath
          && text.length > 0
          && !/^skip to content$/i.test(text)
      }
      catch {
        return false
      }
    })
    .sort((a, b) => {
      const aLength = a.textContent?.trim().length ?? Infinity
      const bLength = b.textContent?.trim().length ?? Infinity

      return aLength - bLength
    })[0]
}

function getTitle(): string | undefined {
  const seriesLink = getSeriesLink()

  if (seriesLink) {
    const title = cleanTitle(seriesLink.textContent)

    if (title)
      return title
  }

  const candidates = [
    document.querySelector<HTMLMetaElement>(
      'meta[property="og:title"]',
    )?.content,
    document.title,
  ]

  for (const candidate of candidates) {
    const title = cleanTitle(candidate)

    if (title)
      return title
  }

  return undefined
}

function getAudio(): string | undefined {
  return document.title.match(/English (Sub|Dub)/i)?.[1]
}

function getCover(): string | undefined {
  const cover = Array.from(
    document.querySelectorAll<HTMLImageElement>('img[src*="/api/anime/cover"]'),
  ).find((img) => {
    try {
      const url = new URL(img.currentSrc || img.src, document.location.origin)

      return url.searchParams.get('w') === '430'
        && img.complete
        && img.naturalWidth > 0
    }
    catch {
      return false
    }
  })

  return cover?.currentSrc || cover?.src || undefined
}

function getSeriesUrl(): string | undefined {
  const seriesLink = getSeriesLink()

  if (!seriesLink)
    return undefined

  const url = new URL(seriesLink.href, document.location.origin)

  return `${url.origin}${url.pathname}`
}

presence.on('UpdateData', async () => {
  const { pathname, href } = document.location

  const title = getTitle()
  const episode = getEpisode()
  const audio = getAudio()

  const onAnimePage = /^\/(?:anime|ani)\//i.test(pathname)

  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: getCover() ?? LOGO,
    largeImageText: audio
      ? `${SITE_NAME} · ${audio}`
      : SITE_NAME,
  }

  if (onAnimePage && title && episode) {
    presenceData.details = title
    presenceData.state = `Episode ${episode}`

    presenceData.buttons = [
      {
        label: 'Watch Episode',
        url: href,
      },
    ]

    const seriesUrl = getSeriesUrl()

    if (seriesUrl) {
      presenceData.buttons.push({
        label: 'View Series',
        url: seriesUrl,
      })
    }

    const media = getMedia()

    if (media) {
      if (media.paused) {
        presenceData.smallImageKey = Assets.Pause
        presenceData.smallImageText = 'Paused'
      }
      else {
        presenceData.smallImageKey = Assets.Play
        presenceData.smallImageText = 'Playing'
      }

      if (
        !media.paused
        && Number.isFinite(media.duration)
        && media.duration > 0
      ) {
        const [start, end] = getTimestamps(
          media.currentTime,
          media.duration,
        )

        presenceData.startTimestamp = start
        presenceData.endTimestamp = end
      }
    }
  }
  else {
    presenceData.details = 'Browsing'

    presenceData.state = onAnimePage && title
      ? title
      : SITE_NAME

    presenceData.startTimestamp = browsingTimestamp
  }

  presence.setActivity(presenceData)
})
