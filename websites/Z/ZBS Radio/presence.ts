import { Assets } from 'premid'

const presence = new Presence({
  // Replace with the Discord Application ID for ZBS Radio.
  clientId: '1584375794287775862',
})

const RADIO_URL = window.location.origin
const API_URL = `${RADIO_URL}/api/nowplaying`
const LOGO = `${RADIO_URL}/favicon.ico`

interface RadioStation {
  station: {
    name: string
    listen_url?: string
  }
  mounts?: Array<{
    url?: string
  }>
  now_playing: {
    song: {
      title: string
      artist: string
      text?: string
      art?: string
    }
    elapsed?: number
    duration?: number
    played_at?: number
  }
  live?: {
    is_live?: boolean
    streamer_name?: string
  }
}

let stations: RadioStation[] = []
let lastFetch = 0
let lastFetchFailed = false

async function fetchStations(): Promise<void> {
  try {
    const response = await fetch(API_URL, {
      cache: 'no-store',
    })

    if (!response.ok)
      throw new Error(`AzuraCast returned ${response.status}`)

    stations = await response.json() as RadioStation[]
    lastFetch = Date.now()
    lastFetchFailed = false
  }
  catch (error) {
    console.error('[ZBS Radio] API error:', error)
    lastFetchFailed = true
  }
}

function getActiveAudio(): HTMLAudioElement | undefined {
  return Array.from(document.querySelectorAll('audio'))
    .find(audio =>
      !audio.paused
      && !audio.ended
      && audio.currentTime > 0,
    )
}

function normaliseUrl(value?: string): string {
  if (!value)
    return ''

  try {
    const url = new URL(value, RADIO_URL)
    return url.hostname.toLowerCase() + url.pathname.replace(/\/$/, '')
  }
  catch {
    return value.toLowerCase()
  }
}

function findPlayingStation(
  audio: HTMLAudioElement,
): RadioStation | undefined {
  const source = normaliseUrl(audio.currentSrc || audio.src)

  if (!source)
    return undefined

  return stations.find((station) => {
    const streamUrls = [
      station.station.listen_url,
      ...(station.mounts || []).map(mount => mount.url),
    ]

    return streamUrls.some((url) => {
      const candidate = normaliseUrl(url)
      return candidate && candidate === source
    })
  })
}

presence.on('UpdateData', async () => {
  // Refresh AzuraCast data every 15 seconds.
  if (Date.now() - lastFetch >= 15000)
    await fetchStations()

  if (lastFetchFailed && stations.length === 0) {
    presence.clearActivity()
    return
  }

  const audio = getActiveAudio()

  if (!audio) {
    presence.clearActivity()
    return
  }

  const station = findPlayingStation(audio)

  if (!station) {
    presence.clearActivity()
    return
  }

  const song = station.now_playing?.song

  if (!song) {
    presence.clearActivity()
    return
  }

  const stationName = station.station.name
  const songTitle = song.title || song.text || 'Unknown track'
  const artist = song.artist || 'Unknown artist'

  const presenceData: PresenceData = {
    type: 2,

    details: songTitle,
    state: `${artist} • ${stationName}`,

    largeImageKey: song.art || LOGO,
    largeImageText: `Listening to ${stationName}`,

    smallImageKey: Assets.Play,
    smallImageText: 'Playing live radio',

    startTimestamp: Math.floor(
      Date.now() / 1000 - (station.now_playing.elapsed || 0),
    ),
  }

  presence.setActivity(presenceData)
})
