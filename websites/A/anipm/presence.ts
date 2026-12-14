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

let iframeMedia: (MediaState & { receivedAt: number }) | undefined

presence.on('iFrameData', (data: unknown) => {
  const media = (data as { media?: MediaState } | undefined)?.media

  iframeMedia = media
    ? {
        ...media,
        receivedAt: Date.now(),
      }
    : undefined
})

function getMedia(): MediaState | undefined {
  if (iframeMedia && Date.now() - iframeMedia.receivedAt < 10_000)
    return iframeMedia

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

function getTitle(): string | undefined {
  const slug = document.location.pathname.match(
    /^\/anime\/(.+)-\d+-[a-z0-9]+\/?$/i,
  )?.[1]

  if (slug) {
    return slug
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

  const ogTitle = document.querySelector<HTMLMetaElement>(
    'meta[property="og:title"]',
  )?.content

  if (ogTitle) {
    return ogTitle
      .replace(/\s*[·|–—-]\s*ani\.?pm.*$/i, '')
      .trim()
  }

  return undefined
}

function getEpisode(): string | undefined {
  const heading = document.querySelector('h1')?.textContent ?? ''

  const fromHeading = heading.match(
    /^\s*(\d+)\s*[.．:：\-–—]\s*/,
  )?.[1]

  if (fromHeading)
    return fromHeading

  return document.location.pathname.match(
    /\/episode-(\d+)/i,
  )?.[1]
}

function getAudio(): string | undefined {
  return document.title.match(/English (Sub|Dub)/i)?.[1]
}

function getCover(): string | undefined {
  const ogImage = document.querySelector<HTMLMetaElement>(
    'meta[property="og:image"]',
  )?.content

  const twitterImage = document.querySelector<HTMLMetaElement>(
    'meta[name="twitter:image"]',
  )?.content

  return ogImage || twitterImage || undefined
}

presence.on('UpdateData', async () => {
  const { pathname, href, origin } = document.location

  const title = getTitle()
  const episode = getEpisode()
  const audio = getAudio()

  const onAnimePage = pathname.startsWith('/anime/')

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
      {
        label: 'View Series',
        url: `${origin}${pathname}`,
      },
    ]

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
        Number.isFinite(media.duration)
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
    presenceData.state = SITE_NAME
    presenceData.startTimestamp = browsingTimestamp
  }

  presence.setActivity(presenceData)
})
