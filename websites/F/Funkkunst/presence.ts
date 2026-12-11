import { ActivityType, Assets } from 'premid'

// Replace with the Discord Application ID from
// https://discord.com/developers/applications → New Application → Application ID.
// The desktop Funkkunst app already uses a user-supplied application ID; you can
// reuse the same app for this activity if you want one Funkkunst identity.
const presence = new Presence({
  clientId: '1573348585464926268',
})

const LOGO = 'https://funkkunst.de/premid/logo.png'

function viewLabel(view: string | undefined): string {
  switch (view) {
    case 'search':
      return 'Sucht nach Sendern'
    case 'favorites':
      return 'In den Favoriten'
    case 'history':
      return 'Im Verlauf'
    case 'genre':
      return 'Stöbert in Genres'
    default:
      return 'Entdeckt Sender'
  }
}

function trim(value: string, max = 100): string {
  return value.length > max
    ? `${value.slice(0, max - 1)}…`
    : value
}

function imageUrl(favicon: string | undefined): string {
  if (!favicon)
    return LOGO

  try {
    const url = new URL(favicon, window.location.href)
    return url.protocol === 'https:'
      ? url.href
      : LOGO
  }
  catch {
    return LOGO
  }
}

presence.on('UpdateData', async () => {
  const player = document.querySelector<HTMLElement>('[data-funkkunst-player]')
  const presenceData: PresenceData = {
    largeImageKey: LOGO,
    largeImageUrl: 'https://funkkunst.de',
    detailsUrl: 'https://funkkunst.de',
    type: ActivityType.Listening,
  }

  if (!player) {
    presenceData.details = 'Funkkunst'
    presenceData.state = 'Radio, das Kunst ist.'
    presence.setActivity(presenceData)
    return
  }

  const station = player.dataset.station?.trim()
  const tags = player.dataset.tags?.trim()
  const playing = player.dataset.playing === 'true'
  const favicon = player.dataset.favicon?.trim()
  const startedAt = Number(player.dataset.startedAt)
  const view = player.dataset.view?.trim()

  if (station) {
    const stationLabel = trim(station)
    presenceData.details = `Hört ${stationLabel}`
    presenceData.largeImageText = stationLabel
    presenceData.largeImageKey = imageUrl(favicon)
    presenceData.state = playing
      ? trim(tags || 'Live Radio')
      : 'Pausiert'
    presenceData.smallImageKey = playing ? Assets.Play : Assets.Pause
    presenceData.smallImageText = playing ? 'Live' : 'Pausiert'

    if (playing && Number.isFinite(startedAt) && startedAt > 0) {
      presenceData.startTimestamp = Math.floor(startedAt / 1000)
    }
  }
  else {
    presenceData.details = 'Funkkunst'
    presenceData.state = viewLabel(view)
  }

  presence.setActivity(presenceData)
})
