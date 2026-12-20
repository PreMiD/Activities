import { ActivityType } from 'premid'

// The site exposes its own state as data attributes on <html> (data-ca-*).
const presence = new Presence({ clientId: '1583952162348601454' })
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://games.ferszman.nl/img/icon-512.png',
}

let gameKey = ''
let gameStart = browsingTimestamp

function place(rank: string | undefined): string {
  if (!rank)
    return ''
  const [pos, of] = rank.split('/')
  return of
    ? `#${pos} of ${of}`
    : `#${pos}`
}

presence.on('UpdateData', async () => {
  const [showRank, showButton] = await Promise.all([
    presence.getSetting<boolean>('showRank'),
    presence.getSetting<boolean>('showButton'),
  ])
  const ca = document.documentElement.dataset
  const { pathname, origin } = document.location

  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  if (ca.caPage === 'lobby') {
    const streamer = ca.caStreamer ?? ''
    const players = Number(ca.caPlayers ?? 0)
    const rank = showRank
      ? place(ca.caRank)
      : ''
    presenceData.details = streamer
      ? `In ${streamer}'s lobby`
      : 'In a lobby'

    switch (ca.caPhase) {
      case 'playing': {
        const key = `${ca.caGame}:${ca.caShow}`
        if (key !== gameKey) {
          gameKey = key
          gameStart = Math.floor(Date.now() / 1000)
        }
        presenceData.startTimestamp = gameStart
        presenceData.state = [
          ca.caShow
            ? `Game ${ca.caShow}`
            : '',
          ca.caGame,
          rank,
        ].filter(Boolean).join(' · ')
        break
      }
      case 'results':
        presenceData.state = [
          ca.caGame
            ? `${ca.caGame} results`
            : 'Results',
          rank,
        ].filter(Boolean).join(' · ')
        break
      case 'podium':
        presenceData.state = showRank && ca.caRank
          ? `Final standings: ${place(ca.caRank)}${ca.caTotal
            ? ` with ${ca.caTotal} points`
            : ''}`
          : 'Viewing the final standings'
        break
      default:
        presenceData.state = players > 1
          ? `Waiting for the show · ${players} players`
          : 'Waiting for the show'
    }

    if (showButton && ca.caLobby) {
      presenceData.buttons = [
        { label: 'Join the lobby', url: `${origin}/${ca.caLobby}` },
      ]
    }
  }
  else if (ca.caPage === 'dashboard') {
    presenceData.details = 'Hosting a Chat Arena show'
    presenceData.state = ca.caPhase === 'playing' && ca.caGame
      ? [
          ca.caShow
            ? `Game ${ca.caShow}`
            : '',
          ca.caGame,
          ca.caPlayers
            ? `${ca.caPlayers} players`
            : '',
        ].filter(Boolean).join(' · ')
      : ca.caPlayers && ca.caPlayers !== '0'
        ? `${ca.caPlayers} players in the lobby`
        : 'Getting a show ready'
  }
  else if (pathname === '/' || pathname === '') {
    presenceData.details = 'Browsing the games'
  }
  else if (pathname.startsWith('/privacy')) {
    presenceData.details = 'Reading the privacy policy'
  }
  else {
    presenceData.details = 'Browsing Chat Arena'
  }

  presence.setActivity(presenceData)
})
