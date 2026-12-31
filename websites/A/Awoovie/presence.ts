import { ActivityType, Assets, getTimestampsFromMedia, StatusDisplayType } from 'premid'

const presence = new Presence({
  // The "Application ID" from https://discord.com/developers/applications
  clientId: '1587661448929218572',
})

enum ActivityAssets {
  Logo = 'https://i.imgur.com/Tl7Wchj.png',
}

// What the page keeps in data-playing, described in docs/plugins.md of Awoovie
interface Playing {
  player: string
  kind: 'movie' | 'episode' | 'song' | 'station'
  title: string
  image: string
  season?: number | null
  episode?: number | null
  artist?: string
  album?: string
}

const HIDDEN = {
  movie: 'A Movie',
  episode: 'A Series',
  song: 'Some Music',
  station: 'The Radio',
}

// A station has no length, so it shows for how long it has been on
let station = ''
let since = 0

function readPlaying(): Playing | null {
  try {
    return JSON.parse(document.documentElement.dataset.playing ?? 'null')
  }
  catch {
    return null
  }
}

// Discord takes 2 to 128 characters
function fit(text: string): string {
  const short = text.length > 128
    ? `${text.slice(0, 127).trimEnd()}…`
    : text
  return short.length === 1
    ? `${short}\u200B`
    : short
}

function describe(playing: Playing): { details: string, state?: string, about?: string } {
  switch (playing.kind) {
    case 'episode': {
      const { season, episode } = playing
      const place = [
        season != null && `Season ${season}`,
        episode != null && `Episode ${episode}`,
      ].filter(Boolean).join(', ')
      // Some titles have the season in them already
      const details = playing.title.replace(/\s*[-·]\s*Season \d+$/i, '') || playing.title
      return { details, state: place, about: place }
    }
    case 'song':
      return { details: playing.title, state: playing.artist, about: playing.album }
    case 'station':
      return { details: playing.title, state: 'Live Radio' }
    default:
      return { details: playing.title }
  }
}

presence.on('UpdateData', async () => {
  const [privacy, showPicture, showTime, showPaused, showBrowsing] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('showPicture'),
    presence.getSetting<boolean>('showTime'),
    presence.getSetting<boolean>('showPaused'),
    presence.getSetting<boolean>('showBrowsing'),
  ])

  // Another site can have the same words in its address, so the page has to say that it is Awoovie
  if (document.documentElement.dataset.app !== 'awoovie')
    return presence.clearActivity()

  const playing = readPlaying()
  const player = playing && document.querySelector<HTMLMediaElement>(`#${CSS.escape(playing.player)}`)
  if (!playing || !player) {
    station = ''
    if (!showBrowsing)
      return presence.clearActivity()
    return presence.setActivity({
      type: ActivityType.Watching,
      largeImageKey: ActivityAssets.Logo,
      details: 'Browsing the Library',
    })
  }

  const { paused } = player
  const live = playing.kind === 'station'
  if (!live || paused) {
    station = ''
  }
  else if (station !== playing.title) {
    station = playing.title
    since = Math.floor(Date.now() / 1000)
  }
  if (paused && !showPaused)
    return presence.clearActivity()

  const presenceData: MediaPresenceData = {
    type: live || playing.kind === 'song'
      ? ActivityType.Listening
      : ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
    smallImageKey: paused
      ? Assets.Pause
      : live ? Assets.Live : Assets.Play,
    smallImageText: paused
      ? 'Paused'
      : live ? 'Live' : 'Playing',
  }

  if (privacy) {
    presenceData.details = HIDDEN[playing.kind]
    return presence.setActivity(presenceData)
  }

  const { details, state, about } = describe(playing)
  presenceData.details = fit(details)
  presenceData.statusDisplayType = StatusDisplayType.Details
  if (state)
    presenceData.state = fit(state)
  if (about)
    presenceData.largeImageText = fit(about)
  if (showPicture && playing.image)
    presenceData.largeImageKey = playing.image

  if (showTime && !paused) {
    if (live)
      presenceData.startTimestamp = since
    else if (Number.isFinite(player.duration))
      [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestampsFromMedia(player)
  }

  presence.setActivity(presenceData)
})
