import { ActivityType, Assets, getTimestampsFromMedia } from 'premid'

const presence = new Presence({
  clientId: '1587360066900729941',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

const logo = 'https://i.imgur.com/GFRmnfM.png'

interface JsonLd {
  '@type'?: string | string[]
  'name'?: string
  'headline'?: string
  'startDate'?: string
  'endDate'?: string
  'author'?: { name?: string } | Array<{ name?: string }>
}

function getJsonLd(type: string): JsonLd | undefined {
  for (const script of document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')) {
    try {
      const data: unknown = JSON.parse(script.textContent ?? '')
      const items = Array.isArray(data)
        ? data
        : [data]
      const found = items.find(item =>
        typeof item === 'object'
        && item !== null
        && (item as JsonLd)['@type'] === type,
      )
      if (found)
        return found as JsonLd
    }
    catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return undefined
}

function getHeading(): string | undefined {
  return document.querySelector('h1')?.textContent?.trim() || undefined
}

function formatDate(iso: string | undefined): string | undefined {
  if (!iso)
    return undefined
  const date = new Date(iso)
  if (Number.isNaN(date.getTime()))
    return undefined
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

// Sets playback timestamps when a VOD is playing; clears them otherwise
function setMediaTimestamps(
  presenceData: PresenceData,
  video: HTMLVideoElement | null,
  t: { playing: string, paused: string },
): void {
  if (video && !video.paused && Number.isFinite(video.duration) && video.duration > 0) {
    [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestampsFromMedia(video)
    presenceData.smallImageKey = Assets.Play
    presenceData.smallImageText = t.playing
  }
  else {
    delete presenceData.startTimestamp
    delete presenceData.endTimestamp
    if (video) {
      presenceData.smallImageKey = Assets.Pause
      presenceData.smallImageText = t.paused
    }
  }
}

presence.on('UpdateData', async () => {
  const t = await presence.getStrings({
    browsing: 'general.browsing',
    live: 'general.live',
    playing: 'general.playing',
    paused: 'general.paused',
    readingAnArticle: 'general.readingAnArticle',
    viewPage: 'general.viewAPage',
  })

  const presenceData: PresenceData = {
    largeImageKey: logo,
    type: ActivityType.Watching,
    startTimestamp: browsingTimestamp,
  }

  const { pathname } = document.location
  const video = document.querySelector('video')
  const isLive = pathname === '/live'
    || pathname.startsWith('/live/')
    || /^\/events\/[^/]+\/live(?:\/|$)/.test(pathname)

  if (isLive) {
    // Live broadcasts have no seekable duration, so no playback timestamps
    delete presenceData.startTimestamp

    const event = getJsonLd('SportsEvent')
    presenceData.details = event?.name ?? getHeading() ?? t.browsing
    presenceData.state = t.live
  }
  else if (pathname.startsWith('/video/')) {
    const videoObject = getJsonLd('VideoObject')
    presenceData.details = videoObject?.name ?? getHeading() ?? t.browsing
    setMediaTimestamps(presenceData, video, t)
  }
  else if (pathname.startsWith('/events/')) {
    const event = getJsonLd('SportsEvent')
    presenceData.details = event?.name ?? getHeading() ?? t.browsing

    const start = formatDate(event?.startDate)
    const end = formatDate(event?.endDate)
    if (start && end && start !== end)
      presenceData.state = `${start} - ${end}`
    else
      presenceData.state = start ?? end ?? t.viewPage
  }
  else if (pathname.startsWith('/articles/')) {
    const article = getJsonLd('NewsArticle')
    presenceData.details = article?.headline ?? getHeading() ?? t.browsing

    const author = Array.isArray(article?.author)
      ? article.author[0]?.name
      : article?.author?.name
    presenceData.state = author || t.readingAnArticle
    // Articles can embed a playable video; show playback progress when one is playing
    setMediaTimestamps(presenceData, video, t)
  }
  else {
    // Home, /watch, /collections, and anything else
    presenceData.details = getHeading() ?? t.browsing
    setMediaTimestamps(presenceData, video, t)
  }

  presence.setActivity(presenceData)
})
