import { ActivityType, Assets } from 'premid'

const presence = new Presence({
  clientId: '1536762595854385244',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/E/Enma/assets/logo.png',
}

/**
 * The site plays the video in one of these third-party iframes.
 * The site reads the playback time from them with window messages,
 * so the activity listens to the same messages to build a progress bar.
 */
const playerOrigins = new Set([
  'https://megaplay.buzz',
  'https://tryembed.us.cc',
  'https://novuscloud.buzz',
])

let currentTime = 0
let duration = 0
let progressUpdatedAt = 0

window.addEventListener('message', (event: MessageEvent) => {
  if (!playerOrigins.has(event.origin))
    return

  let data = event.data

  if (typeof data === 'string') {
    try {
      data = JSON.parse(data)
    }
    catch {
      return
    }
  }

  if (!data || typeof data !== 'object')
    return

  let time: unknown
  let total: unknown

  if (data.channel === 'megacloud' && data.event === 'time') {
    time = data.time
    total = data.duration
  }
  else if (data.type === 'TIME_UPDATE') {
    time = data.currentTime
    total = data.duration
  }
  else if (data.type === 'PLAYER_EVENT' && data.data) {
    time = data.data.currentTime
    total = data.data.duration
  }

  if (typeof time === 'number' && typeof total === 'number' && total > 0) {
    currentTime = time
    duration = total
    progressUpdatedAt = Date.now()
  }
})

/** Build the anime name from a watch URL like /watch/jujutsu-kaisen-113415 */
function animeFromSlug(pathname: string): string | undefined {
  const slug = pathname.split('/watch/')[1]?.split('/')[0]?.split('?')[0]
  if (!slug)
    return

  return slug
    .replace(/-\d+$/, '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
}

/** The anime cover, used as the activity image */
function animePoster(): string | undefined {
  return (
    document.querySelector<HTMLImageElement>('.screen-glow img')?.src
    ?? document.querySelector<HTMLImageElement>('.detail-poster img')?.src
    ?? document.querySelector('meta[property="og:image"]')?.getAttribute('content')
    ?? undefined
  )
}

presence.on('UpdateData', async () => {
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
    type: ActivityType.Watching,
  }
  const { pathname, search } = document.location
  switch (true) {
    case pathname === '/':
    case pathname === '/home':
      presenceData.details = 'Viewing Homepage'
      break
    case pathname === '/search':
      presenceData.details = `Searching...`
      presenceData.state = `Query : ${decodeURIComponent(new URLSearchParams(search).get('keyword') || '').replace(/\b\w/g, c => c.toUpperCase())}`
      presenceData.smallImageKey = Assets.Search
      break
    case pathname.includes('/genre/'):
      presenceData.details = `Browsing Genre`
      presenceData.state = `${pathname.split('/')[2]}`
      break
    case pathname.includes('/watch/'): {
      // The watch page heading reads "Episode 3 · Anime Name"
      const heading = document.querySelector('h1.w-title')?.textContent?.trim()
      const [episodePart, ...titleParts] = heading?.split('·').map(part => part.trim()) ?? []

      presenceData.details = titleParts.join(' · ') || animeFromSlug(pathname) || 'Watching Anime'

      const episodeNumber = episodePart?.match(/\d+/)?.[0] ?? new URLSearchParams(search).get('ep')
      if (episodeNumber)
        presenceData.state = `Episode ${episodeNumber}`

      const poster = animePoster()
      if (poster)
        presenceData.largeImageKey = poster

      /*
       * Discord shows a progress bar when both timestamps are set.
       * They are only used when the player sent its time in the last minute,
       * so an old value never shows a wrong progress.
       */
      if (duration > 0 && Date.now() - progressUpdatedAt < 60_000) {
        // Anchor to the moment the player sent the time, so a reused sample
        // never moves the end of the episode forward.
        const anchor = Math.floor(progressUpdatedAt / 1000)
        presenceData.startTimestamp = anchor - Math.floor(currentTime)
        presenceData.endTimestamp = anchor + Math.ceil(duration - currentTime)
        presenceData.smallImageKey = Assets.Play
      }
      break
    }
    case pathname.includes('/az-list'):
      presenceData.details = `Viewing AZ List: ${pathname.split('/')[2]}`
      presenceData.smallImageKey = Assets.Viewing
      break
    case pathname === '/movie':
      presenceData.details = 'Browsing movies...'
      presenceData.smallImageKey = Assets.Viewing
      break
    case pathname === '/tv':
      presenceData.details = 'Browsing TV series...'
      presenceData.smallImageKey = Assets.Viewing
      break
    case pathname === '/ova':
      presenceData.details = 'Browsing OVAs...'
      presenceData.smallImageKey = Assets.Viewing
      break
    case pathname === '/ona':
      presenceData.details = 'Browsing ONAs...'
      presenceData.smallImageKey = Assets.Viewing
      break
    case pathname === '/special':
      presenceData.details = 'Browsing specials...'
      presenceData.smallImageKey = Assets.Viewing
      break
    case pathname === '/recently-updated':
      presenceData.details = 'Browsing recently updated anime...'
      presenceData.smallImageKey = Assets.Viewing
      break
    case pathname === '/recently-added':
      presenceData.details = 'Browsing recently added anime...'
      presenceData.smallImageKey = Assets.Viewing
      break
    default:
      presenceData.details = 'Browsing Enma...'
      break
  }
  presence.setActivity(presenceData)
})
