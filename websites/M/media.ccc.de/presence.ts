import { ActivityType, Assets, getTimestampsFromMedia } from 'premid'

const presence = new Presence({
  clientId: '1586400712227553280',
})
const strings = presence.getStrings({
  browsing: 'general.browsing',
  buttonWatchStream: 'general.buttonWatchStream',
  buttonWatchVideo: 'general.buttonWatchVideo',
  live: 'general.live',
  paused: 'general.paused',
  playing: 'general.playing',
  search: 'general.search',
  viewHome: 'general.viewHome',
  waitingLive: 'general.waitingLiveThe',
  watchingLive: 'general.watchingLive',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.imgur.com/lp0pbvQ.png',
}

interface Talk {
  title: string
  speaker?: string
  start: number
  end: number
  special?: string
}

interface Conference {
  mandator: string
  groups: {
    rooms: {
      slug: string
      display: string
      talks: { current: Talk | null, next: Talk | null }
    }[]
  }[]
}

const refreshInterval = 60_000
let conferences: Conference[] = []
let lastRefresh = 0

async function getRoom(conferenceSlug: string, roomSlug: string) {
  if (Date.now() - lastRefresh > refreshInterval) {
    lastRefresh = Date.now()
    try {
      const response = await fetch(`${document.location.origin}/streams/v2.json`)
      if (response.ok)
        conferences = await response.json()
    }
    catch {
      // Keep the last known schedule until the next refresh
    }
  }

  return conferences
    .find(({ mandator }) => mandator === conferenceSlug)
    ?.groups
    .flatMap(({ rooms }) => rooms)
    .find(({ slug }) => slug === roomSlug)
}

function getText(selector: string): string | undefined {
  return document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() || undefined
}

async function setPlaybackState(presenceData: PresenceData, media: HTMLMediaElement | null) {
  const { paused, playing } = await strings

  if (media && !media.paused) {
    presenceData.smallImageKey = Assets.Play
    presenceData.smallImageText = playing
    if (Number.isFinite(media.duration))
      [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestampsFromMedia(media)
  }
  else {
    presenceData.smallImageKey = Assets.Pause
    presenceData.smallImageText = paused
  }
}

presence.on('UpdateData', async () => {
  const [showBrowsingStatus, hidePaused] = await Promise.all([
    presence.getSetting<boolean>('showBrowsingStatus'),
    presence.getSetting<boolean>('hidePaused'),
  ])
  const { hostname, href, pathname } = document.location
  const path = pathname.split('/').filter(Boolean)
  const media = document.querySelector<HTMLMediaElement>('video, audio')
  let isPlaying = !!media && !media.paused
  const heading = getText('h1')
  let isBrowsing = false
  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
  }

  if (hostname === 'streaming.media.ccc.de') {
    const [conference, page] = path
    const isRoom = !!document.querySelector('body.room') && !!conference && !!page

    if (isRoom) {
      const room = await getRoom(conference, page)
      const now = Date.now() / 1000
      const talk = [room?.talks.current, room?.talks.next]
        .find(talk => talk && !talk.special && talk.start <= now && now < talk.end)
      // Playback may have changed while the schedule was loading
      isPlaying = !!media && !media.paused
      const roomName = `${room?.display.trim() ?? heading} (${conference.toUpperCase()})`
      const isWaiting = !talk && (!isPlaying || !!room?.talks.next)

      presenceData.details = talk?.title ?? roomName
      if (talk) {
        presenceData.state = [talk.speaker, roomName].filter(Boolean).join(' • ')
      }
      else {
        presenceData.state = isWaiting
          ? (await strings).waitingLive
          : (await strings).watchingLive
      }
      presenceData.buttons = [
        { label: (await strings).buttonWatchStream, url: href },
      ]

      if (isPlaying && !isWaiting) {
        presenceData.smallImageKey = Assets.Live
        presenceData.smallImageText = (await strings).live
        if (talk) {
          presenceData.startTimestamp = talk.start
          presenceData.endTimestamp = talk.end
        }
      }
      else if (talk) {
        presenceData.smallImageKey = Assets.Pause
        presenceData.smallImageText = (await strings).paused
      }
    }
    else if (page === 'relive' && path[2]) {
      presenceData.details = heading
      presenceData.state = `Relive (${conference?.toUpperCase()})`
      await setPlaybackState(presenceData, media)
    }
    else {
      presenceData.details = (await strings).browsing
      presenceData.state = document.title
      presenceData.startTimestamp = browsingTimestamp
      isBrowsing = true
    }
  }
  else if (path[0] === 'v' && path[1]) {
    presenceData.details = heading
    // Playlist and audio pages list every talk, so the first speaker may not be the current one
    if (!path[2])
      presenceData.state = getText('.persons')
    presenceData.largeImageKey = document.querySelector<HTMLVideoElement>('video')?.poster || ActivityAssets.Logo
    presenceData.buttons = [
      { label: (await strings).buttonWatchVideo, url: href },
    ]
    await setPlaybackState(presenceData, media)
  }
  else {
    isBrowsing = true
    presenceData.startTimestamp = browsingTimestamp

    if (path[0] === 'search') {
      presenceData.details = (await strings).search
      presenceData.smallImageKey = Assets.Search
    }
    else if (path.length === 0) {
      presenceData.details = (await strings).viewHome
    }
    else {
      presenceData.details = (await strings).browsing
      presenceData.state = heading
    }
  }

  if (isBrowsing
    ? !showBrowsingStatus
    : hidePaused && !isPlaying) {
    presence.clearActivity()
  }
  else {
    presence.setActivity(presenceData)
  }
})
