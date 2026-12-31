import { ActivityType, Assets } from 'premid'

const presence = new Presence({
  clientId: '1571304511597973604',
})

enum Images {
  Logo = 'https://i.imgur.com/CiJchAl.png',
}

interface NowPlaying {
  kind: 'song' | 'other'
  artist: string
  title: string
  cover_url: string | null
  started_at: string
  duration_sec: number
  next?: { artist: string, title: string }
  server_time?: number
}

// Request at most every 8 seconds, drop data older than a minute
const REFRESH_MS = 8000
const STALE_MS = 60000
const ENDED_GRACE_MS = 2 * REFRESH_MS

let cached: NowPlaying | null = null
let cachedAt = 0
let requestedAt = 0
// Server time minus local time, for computers with a wrong clock
let clockOffset = 0

async function getNowPlaying(): Promise<NowPlaying | null> {
  const now = Date.now()
  if (now - requestedAt >= REFRESH_MS) {
    requestedAt = now
    try {
      const response = await fetch('https://api.sechs-vier.de/now')
      if (response.ok) {
        cached = await response.json()
        cachedAt = now
        clockOffset = cached?.server_time
          ? cached.server_time * 1000 - (now + Date.now()) / 2
          : 0
      }
    }
    catch {
      // keep the last answer until it is stale
    }
  }
  return Date.now() - cachedAt < STALE_MS
    ? cached
    : null
}

// The station plays through an Audio object that is not part of the page.
// Its play buttons carry the class "is-playing" instead.
function isPlaying(): boolean {
  return document.querySelector('[data-sv="toggle"].is-playing') !== null
}

// If the API fails, a finished song must not stay on display.
// The grace period covers the gap until the next regular request.
function hasEnded(data: NowPlaying): boolean {
  const start = new Date(data.started_at).getTime()
  return data.duration_sec > 0
    && Date.now() + clockOffset > start + data.duration_sec * 1000 + ENDED_GRACE_MS
}

// On the website without the stream: say so instead of "listening"
function showWebsite(): void {
  presence.setActivity({
    type: ActivityType.Watching,
    largeImageKey: Images.Logo,
    details: 'Auf der Website',
    state: 'sechs-vier.de',
  })
}

presence.on('UpdateData', async () => {
  if (!isPlaying()) {
    showWebsite()
    return
  }

  const [showTimestamps, showCover] = await Promise.all([
    presence.getSetting<boolean>('timestamps'),
    presence.getSetting<boolean>('cover'),
  ])
  const data = await getNowPlaying()

  // Checked again after the request: the listener may have paused in the meantime
  if (!isPlaying()) {
    showWebsite()
    return
  }

  const presenceData: PresenceData = {
    type: ActivityType.Listening,
    largeImageKey: Images.Logo,
    details: 'sechs vier von hier',
  }

  if (data?.kind === 'song' && data.title && !hasEnded(data)) {
    presenceData.details = data.title
    presenceData.state = data.artist || 'sechs vier'
    presenceData.largeImageText = data.next?.title
      ? `Danach: ${data.next.artist
        ? `${data.next.artist} – `
        : ''}${data.next.title}`
      : 'sechs vier von hier'

    if (showCover && data.cover_url) {
      presenceData.largeImageKey = data.cover_url
    }

    const start = Math.floor(new Date(data.started_at).getTime() / 1000)
    if (showTimestamps && start && data.duration_sec > 0) {
      presenceData.startTimestamp = start
      presenceData.endTimestamp = start + data.duration_sec
    }
  }
  else {
    presenceData.state = 'Live-Programm'
    presenceData.largeImageText = 'AStA Campusradio Darmstadt'
  }

  presenceData.smallImageKey = Assets.Play
  presenceData.smallImageText = 'Live'
  presence.setActivity(presenceData)
})
