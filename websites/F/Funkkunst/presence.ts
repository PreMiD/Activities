import { ActivityType, Assets } from 'premid'

const presence = new Presence({
  clientId: '1573348585464926268',
})

const LOGO = 'https://cdn.rcd.gg/PreMiD/websites/F/Funkkunst/assets/logo.png'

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
    const url = new URL(favicon, document.location.href)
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
  const track = player.dataset.track?.trim()
  const tags = player.dataset.tags?.trim()
  const playing = player.dataset.playing === 'true'
  const favicon = player.dataset.favicon?.trim()
  const startedAt = Number(player.dataset.startedAt)
  const view = player.dataset.view?.trim()

  if (station) {
    const stationLabel = trim(station)
    presenceData.details = `Hört ${stationLabel}`
    presenceData.largeImageText = track && tags
      ? trim(tags)
      : stationLabel
    presenceData.largeImageKey = imageUrl(favicon)
    presenceData.state = playing
      ? trim(track || tags || 'Live Radio')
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
