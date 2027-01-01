import { ActivityType, Assets, getTimestampsFromMedia } from 'premid'

const presence = new Presence({
  clientId: '1443606262662299660',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.imgur.com/WBmiOqP.png',
}

interface Station {
  name: string
  logo?: string
  title?: string
  artist?: string
}

const STATIONS_REFRESH = 15000
let stations: Station[] = []
let stationsUpdatedAt = 0
let currentTrack = ''
let trackTimestamp = browsingTimestamp

function getText(selector: string): string {
  return document.querySelector(selector)?.textContent?.trim() ?? ''
}

// Discord can't display SVG images, which some stations use as their logo
function getCover(): string {
  const cover = document.querySelector<HTMLImageElement>('.pb__art .pb-art__img.is-current')?.src
  return cover?.startsWith('https://') && !/\.svg(?:$|\?)/i.test(cover)
    ? cover
    : ActivityAssets.Logo
}

// The player only shows the name of the other stations, their current track comes from the website's API
async function getStation(name: string): Promise<Station | undefined> {
  if (Date.now() - stationsUpdatedAt > STATIONS_REFRESH) {
    stationsUpdatedAt = Date.now()
    try {
      const response = await fetch('/api/app/stations')
      const { stations: list } = await response.json() as { stations?: Station[] }
      stations = list ?? stations
    }
    catch {
      // Keep the last known tracks, the next update will try again
    }
  }
  return stations.find(station => station.name.toLowerCase() === name.toLowerCase())
}

presence.on('UpdateData', async () => {
  const [strings, showBrowsing, showCover] = await Promise.all([
    presence.getStrings({
      browsing: 'general.browsing',
      live: 'general.live',
      playing: 'general.playing',
      viewHome: 'general.viewHome',
      viewPage: 'general.viewPage',
    }),
    presence.getSetting<boolean>('browsing'),
    presence.getSetting<boolean>('cover'),
  ])
  const player = document.querySelector<HTMLElement>('#player-dock')

  // 'loading' is also used when the stream is buffering
  if (player && ['playing', 'loading'].includes(player.dataset.state ?? '')) {
    // The title of the bar is scrambled for a moment when the track changes, the one of the sheet isn't
    let title = getText('#pb-sheet-title') || getText('.pb__title')
    let artist = getText('.pb__artist')
    const isPodcast = player.dataset.mode === 'podcast'
    const station = !isPodcast && artist.startsWith('Webradio')
      ? await getStation(title)
      : undefined
    if (station?.title) {
      title = station.title
      artist = station.artist ?? ''
    }
    const presenceData: PresenceData = {
      type: ActivityType.Listening,
      largeImageKey: showCover
        ? getCover()
        : ActivityAssets.Logo,
      details: title || 'BlockRadio',
      smallImageKey: isPodcast ? Assets.Play : Assets.Live,
      smallImageText: isPodcast ? strings.playing : strings.live,
    }
    if (artist)
      presenceData.state = artist
    if (station)
      presenceData.largeImageText = station.name

    const audio = document.querySelector<HTMLAudioElement>('body > audio')
    if (isPodcast && audio && Number.isFinite(audio.duration)) {
      [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestampsFromMedia(audio)
    }
    else {
      const track = `${title}|${artist}`
      if (track !== currentTrack) {
        currentTrack = track
        trackTimestamp = Math.floor(Date.now() / 1000)
      }
      presenceData.startTimestamp = trackTimestamp
    }

    presence.setActivity(presenceData)
    return
  }

  currentTrack = ''
  if (!showBrowsing) {
    presence.clearActivity()
    return
  }

  const { pathname } = document.location
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
    smallImageKey: Assets.Reading,
    smallImageText: strings.browsing,
  }
  if (pathname === '/') {
    presenceData.details = strings.viewHome
  }
  else if (pathname.startsWith('/admin')) {
    presenceData.details = strings.browsing
  }
  else {
    presenceData.details = strings.viewPage
    presenceData.state = document.title.replace(/\s*[—|-]\s*BlockRadio$/, '')
  }
  presence.setActivity(presenceData)
})
