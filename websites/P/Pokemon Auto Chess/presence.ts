import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1583728022647738412',
})

const LOGO = 'https://cdn.rcd.gg/PreMiD/websites/P/Pokemon%20Auto%20Chess/assets/logo.png'
const browsingTimestamp = Math.floor(Date.now() / 1000)

// Reset the elapsed timer whenever the player moves to another screen
let lastPath = ''
let sectionTimestamp = browsingTimestamp

// Placement captured at elimination, kept while spectating so a later
// reorder of the player list cannot change the reported finish
let finalPlacement: string | undefined

function ordinal(n: number): string {
  const rest = n % 100
  if (rest >= 11 && rest <= 13)
    return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

function getText(selector: string): string | undefined {
  return document
    .querySelector(selector)
    ?.textContent
    ?.replace(/\s+/g, ' ')
    .trim() || undefined
}

function getNumber(selector: string): number | undefined {
  const match = getText(selector)?.match(/\d+/)
  return match
    ? Number(match[0])
    : undefined
}

function getLobbyState(): string {
  const section = document.querySelector('.main-lobby section.active')
  if (section?.classList.contains('rooms'))
    return 'Browsing rooms'
  if (section?.classList.contains('events'))
    return 'Viewing events'
  if (section?.classList.contains('leaderboard'))
    return 'Viewing the leaderboard'
  return 'Looking for a game'
}

function setPreparation(presenceData: PresenceData): void {
  presenceData.details = 'Preparing for a game'

  // The header shows the room name and the player count, e.g. "Room: 3/8"
  const counts = getText('.preparation-menu header h1')?.match(/(\d+)\s*\/\s*(\d+)/)
  const totalUsers = document.querySelectorAll('.preparation-menu-user').length
  const readyUsers = document.querySelectorAll('.preparation-menu-user.ready').length

  const parts: string[] = []
  if (counts)
    parts.push(`${counts[1]}/${counts[2]} players`)
  else if (totalUsers)
    parts.push(`${totalUsers} players`)

  if (totalUsers > 1 && readyUsers === totalUsers)
    parts.push('All ready')
  else if (totalUsers)
    parts.push(`${readyUsers} ready`)

  presenceData.state = parts.join(' · ') || 'Waiting for players'
}

function setGame(presenceData: PresenceData, showMatchDetails: boolean): void {
  // The player list is sorted by rank, so the position of the local
  // player in the list is their current standing
  const players = Array.from(
    document.querySelectorAll('#game-players .game-player'),
  )
  const selfIndex = players.findIndex(player =>
    player.classList.contains('self'),
  )
  const self = selfIndex >= 0
    ? players[selfIndex]
    : undefined
  const stage = getNumber('#game-stage-info .stage-information p')
  const life = getNumber('#game-players .game-player.self .life-text')
  const opponent = getText(
    '#game-stage-info .players-information.has-opponent .player-information:last-child .player-name',
  )

  if (self?.classList.contains('dead')) {
    presenceData.details = 'Watching the rest of the game'
    // Capture the placement once, even with details off, so turning
    // them on later cannot record a reordered position
    if (selfIndex >= 0)
      finalPlacement ??= `Finished ${ordinal(selfIndex + 1)}/${players.length}`
    if (showMatchDetails)
      presenceData.state = finalPlacement
    else if (stage)
      presenceData.state = `Stage ${stage}`
    return
  }

  presenceData.details = opponent && showMatchDetails
    ? `Battling ${opponent}`
    : 'In game'

  if (!showMatchDetails) {
    presenceData.state = stage
      ? `Stage ${stage}`
      : 'Playing a match'
    return
  }

  presenceData.state = [
    stage && `Stage ${stage}`,
    selfIndex >= 0 && `${ordinal(selfIndex + 1)}/${players.length}`,
    life !== undefined && `${life} life`,
  ].filter(Boolean).join(' · ') || 'Playing a match'
}

function setAfterGame(presenceData: PresenceData): void {
  presenceData.details = 'Viewing match results'
  // The rank label is already localized by the game, e.g. "First place"
  presenceData.state = getText('.after-menu .player-rank span')
}

presence.on('UpdateData', async () => {
  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: LOGO,
    startTimestamp: browsingTimestamp,
  }
  const path = document.location.pathname.replace(/\/$/, '') || '/'

  if (path !== lastPath) {
    lastPath = path
    sectionTimestamp = Math.floor(Date.now() / 1000)
    finalPlacement = undefined
  }

  const [showBrowsing, showMatchDetails] = await Promise.all([
    presence.getSetting<boolean>('showBrowsing'),
    presence.getSetting<boolean>('showMatchDetails'),
  ])

  // Discard this update if the player navigated while the settings
  // were loading; the next update handles the new route
  const currentPath = document.location.pathname.replace(/\/$/, '') || '/'
  if (currentPath !== path)
    return

  switch (path) {
    case '/game': {
      presenceData.startTimestamp = sectionTimestamp
      setGame(presenceData, showMatchDetails)
      break
    }
    case '/preparation': {
      presenceData.startTimestamp = sectionTimestamp
      setPreparation(presenceData)
      break
    }
    case '/after': {
      setAfterGame(presenceData)
      break
    }
    case '/replay': {
      presenceData.details = 'Watching a replay'
      break
    }
    case '/lobby': {
      presenceData.details = 'In the main lobby'
      if (showBrowsing)
        presenceData.state = getLobbyState()
      break
    }
    case '/':
    case '/auth': {
      presenceData.details = 'Signing in'
      break
    }
    case '/bot-builder':
    case '/bot-admin': {
      presenceData.details = 'Building a bot'
      break
    }
    case '/sprite-viewer': {
      presenceData.details = 'Viewing sprites'
      break
    }
    case '/translations': {
      presenceData.details = 'Viewing translations'
      break
    }
    default: {
      presenceData.details = 'Browsing Pokemon Auto Chess'
    }
  }

  const inMatch = [
    '/game',
    '/preparation',
    '/after',
    '/replay',
  ].includes(path)
  if (!showBrowsing && !inMatch) {
    presenceData.details = 'Browsing Pokemon Auto Chess'
    delete presenceData.state
  }

  if (typeof presenceData.details === 'string' && presenceData.details.length > 128)
    presenceData.details = `${presenceData.details.slice(0, 125)}...`
  if (typeof presenceData.state === 'string' && presenceData.state.length > 128)
    presenceData.state = `${presenceData.state.slice(0, 125)}...`
  if (!presenceData.state)
    delete presenceData.state

  presence.setActivity(presenceData)
})
