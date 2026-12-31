import { ActivityType, Assets, getTimestamps, StatusDisplayType } from 'premid'

const presence = new Presence({
  clientId: '1586265295927119924', // the Discord application named "Subvert"
})

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/S/Subvert/assets/logo.png',
}

interface Track {
  title: string
  artist: string
  trackUrl: string
  artistUrl: string
  cover: string
  currentTime: number
  duration: number
  paused: boolean
}

let browsingTimestamp = Math.floor(Date.now() / 1000)
let wasListening = false
let hasPlayed = false
let albumTrackUrl = ''
let album: Promise<string> = Promise.resolve('')
let stableStart = 0
let stableEnd = 0

/** Subvert links to "/undefined" when there's nothing to link to. */
function getLink(element: Element | null | undefined): string {
  return element instanceof HTMLAnchorElement && element.pathname !== '/undefined'
    ? element.href
    : ''
}

/**
 * The track in Subvert's player bar, which stays on screen on every page.
 * Before anything is played, and after the player is dismissed, the bar is still in the page but hidden and empty.
 */
function readPlayer(): Track | null {
  const bar = document.querySelector('[data-global-audio-player]')
  const audio = bar?.querySelector('audio')
  // a link to the track's page, or plain text if it doesn't have one
  const titleElement = bar?.querySelector('.globalPlayerTitleCol .global-audio-player-marquee')
  const title = titleElement?.textContent?.trim()
  if (!bar || !audio || !title) {
    hasPlayed = false
    return null
  }

  // A track at 0:00 may be loaded but never started, or paused after going back to the start
  if (!audio.paused || audio.currentTime > 0)
    hasPlayed = true
  if (!hasPlayed)
    return null

  const artistElement = bar.querySelector('.globalPlayerTitleCol > a:not(.global-audio-player-marquee)')
  return {
    title,
    artist: artistElement?.textContent?.trim() ?? '',
    trackUrl: getLink(titleElement),
    artistUrl: getLink(artistElement),
    cover: bar.querySelector<HTMLImageElement>('.globalPlayerCoverImage img')?.src ?? '',
    currentTime: audio.currentTime,
    duration: audio.duration,
    paused: audio.paused,
  }
}

/** The album a track is on, from the "Album • Track 2" line of the track's page. Empty for standalone tracks. */
async function fetchAlbum(trackUrl: string): Promise<string> {
  try {
    const response = await fetch(trackUrl, {
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok)
      return ''
    const page = new DOMParser().parseFromString(await response.text(), 'text/html')
    for (const link of page.querySelectorAll('a[href^="/"]')) {
      const title = link.textContent?.trim()
      const afterLink = link.parentElement?.textContent?.trim().slice(title?.length)
      if (title && afterLink && /^\s*•\s*Track\s+\d+$/.test(afterLink))
        return title
    }
  }
  catch {
    // the album is optional, so the rest of the status is shown without it
  }
  return ''
}

/** The player bar doesn't have the album, so the track's page is requested once per track. */
function getAlbum(trackUrl: string): Promise<string> {
  if (trackUrl !== albumTrackUrl) {
    albumTrackUrl = trackUrl
    album = trackUrl
      ? fetchAlbum(trackUrl)
      : Promise.resolve('')
  }
  return album
}

function getMeta(property: string): string {
  return document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`)?.content ?? ''
}

function getBrowsingData(browsing: string, showCover: boolean): PresenceData {
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    details: browsing,
    startTimestamp: browsingTimestamp,
  }

  const pageKinds: Record<string, string> = {
    'music.song': 'Viewing a track',
    'music.album': 'Viewing an album',
    'music.musician': 'Viewing an artist',
  }
  const pageKind = pageKinds[getMeta('og:type')]

  // Only public music pages are named: everything else (cart, account, collection...) stays "Browsing"
  if (pageKind) {
    presenceData.details = pageKind
    // "Ziplines by Nullsleep - Subvert"
    const name = document.title.replace(/\s+-\s+Subvert$/, '').trim()
    if (name)
      presenceData.state = name.slice(0, 128)
    const cover = getMeta('og:image')
    if (showCover && cover)
      presenceData.largeImageKey = cover
  }
  else if (/^\/discover(?:\/|$)/.test(document.location.pathname)) {
    presenceData.details = 'Discovering music'
  }

  return presenceData
}

presence.on('UpdateData', async () => {
  const [showBrowsing, showCover, showTimestamp, showButtons, memberList, strings] = await Promise.all([
    presence.getSetting<boolean>('showBrowsing'),
    presence.getSetting<boolean>('showCover'),
    presence.getSetting<boolean>('showTimestamp'),
    presence.getSetting<boolean>('showButtons'),
    presence.getSetting<number>('memberList'),
    presence.getStrings({
      browsing: 'general.browsing',
      paused: 'general.paused',
    }),
  ])

  const requestedUrl = readPlayer()?.trackUrl ?? ''
  // don't hold up the status for a slow page: the album is added by a later update instead
  const albumTitle = requestedUrl
    ? await Promise.race([
        getAlbum(requestedUrl),
        new Promise<string>(resolve => setTimeout(resolve, 1000, '')),
      ])
    : ''
  // read after waiting for the album, so that the song and its time are current
  const track = readPlayer()

  if (!track) {
    if (wasListening) {
      browsingTimestamp = Math.floor(Date.now() / 1000)
      wasListening = false
    }
    if (showBrowsing)
      presence.setActivity(getBrowsingData(strings.browsing, showCover))
    else
      presence.clearActivity()
    return
  }
  wasListening = true

  const presenceData: PresenceData = {
    type: ActivityType.Listening,
    details: track.title.slice(0, 128),
    largeImageKey: showCover && track.cover
      ? track.cover
      : ActivityAssets.Logo,
    // Discord needs at least 2 characters here
    largeImageText: track.trackUrl === requestedUrl && albumTitle.length > 1
      ? albumTitle.slice(0, 128)
      : 'Subvert',
    statusDisplayType: [
      StatusDisplayType.Name,
      StatusDisplayType.Details,
      StatusDisplayType.State,
    ][memberList] ?? StatusDisplayType.Name,
  }

  if (track.artist)
    presenceData.state = track.artist.slice(0, 128)
  if (track.trackUrl)
    presenceData.detailsUrl = track.trackUrl
  if (track.artistUrl)
    presenceData.stateUrl = track.artistUrl

  if (track.paused) {
    presenceData.smallImageKey = Assets.Pause
    presenceData.smallImageText = strings.paused
  }
  // the length is unknown for a moment while a track loads
  else if (showTimestamp && Number.isFinite(track.duration) && track.duration > 0) {
    const [start, end] = getTimestamps(track.currentTime, track.duration)
    // Rounding shifts these by a second now and then. Only pass on real changes (seek, new track),
    // so Discord isn't sent an update every time.
    if (Math.abs(start - stableStart) > 2 || Math.abs(end - stableEnd) > 2) {
      stableStart = start
      stableEnd = end
    }
    presenceData.startTimestamp = stableStart
    presenceData.endTimestamp = stableEnd
  }

  if (showButtons && track.trackUrl) {
    presenceData.buttons = [
      {
        label: 'Listen on Subvert',
        url: track.trackUrl,
      },
    ]
  }

  presence.setActivity(presenceData)
})
