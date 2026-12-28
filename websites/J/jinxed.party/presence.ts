import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1579688818339086356', // <--- WKLEJ SWÓJ CLIENT ID
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/J/jinxed.party/assets/logo.png',
}

const AVAILABLE_MODES = [
  'NORMAL',
  'CURSES',
  'DOOM',
  'ONE AND DONE',
  'HEAVY JINXES',
  'FEED THE FIRE',
]

function formatTitleCase(text: string): string {
  return text
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

presence.on('UpdateData', async () => {
  const { hash, href } = document.location
  // eslint-disable-next-line unicorn/prefer-dom-node-text-content
  const pageText = document.body.innerText || ''
  const lowerText = pageText.toLowerCase()

  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  const roomCodeMatch = hash.match(/^#([A-Z0-9]{4,8})/i) || pageText.match(/ROOM CODE\s+([A-Z0-9]+)/i)
  const roomCode = roomCodeMatch?.[1]?.toUpperCase() ?? null

  const brewersMatch = pageText.match(/BREWERS\s+(\d+\/\d+)/i)
  const playersCount = brewersMatch?.[1] ?? null

  const lines = pageText.split('\n').map(l => l.trim()).filter(Boolean)
  const setupIdx = lines.findIndex(l => l.toUpperCase() === 'GAME SETUP')
  const rawDeck = setupIdx !== -1
    ? lines[setupIdx + 1]
    : null
  const deckName = rawDeck && rawDeck.toUpperCase() !== 'CHANGE'
    ? formatTitleCase(rawDeck)
    : null

  let gameMode: string | null = null
  const modeSectionMatch = pageText.match(/Mode(?:NEW)?\s+([A-Z ]+)/i)
  if (modeSectionMatch?.[1]) {
    const firstLine = modeSectionMatch[1].trim().split('\n')[0] ?? ''
    const candidate = firstLine.trim().toUpperCase()
    const matchedMode = AVAILABLE_MODES.find(m => candidate.startsWith(m))
    if (matchedMode)
      gameMode = formatTitleCase(matchedMode)
  }

  const roundMatch = pageText.match(/ROUND\s+(\d+)\s+OF\s+(\d+)/i)
  const roundText = roundMatch
    ? `Round ${roundMatch[1]}/${roundMatch[2]}`
    : null

  if (lowerText.includes('start brewing') || lowerText.includes('game setup')) {
    // 1. Poczekalnia (Lobby)
    presenceData.details = roomCode
      ? `In lobby • Room ${roomCode}`
      : 'In a game lobby'

    const stateParts: string[] = []
    if (playersCount)
      stateParts.push(`Players: ${playersCount}`)
    if (gameMode)
      stateParts.push(`Mode: ${gameMode}`)
    if (deckName)
      stateParts.push(`Pack: ${deckName}`)

    presenceData.state = stateParts.length > 0
      ? stateParts.join(' • ')
      : 'Waiting to start'
    presenceData.buttons = [
      { label: 'Join Room', url: href },
    ]
  }
  else if (lowerText.includes('final standings') || lowerText.includes('game over') || lowerText.includes('brew of the game')) {
    // 2. Ekran końca gry
    presenceData.details = roomCode
      ? `Game over • Room ${roomCode}`
      : 'Game over'

    const winnerMatch = pageText.match(/GAME OVER\s+(\S+)\s+wins!/i)
    const winnerName = winnerMatch?.[1]?.trim()
    presenceData.state = winnerName
      ? `Winner: ${winnerName}`
      : 'Viewing final standings'

    if (roomCode) {
      presenceData.buttons = [
        { label: 'Join Room', url: href },
      ]
    }
  }
  else if (lowerText.includes('best brews') || lowerText.includes('leaderboard') || lowerText.includes('next round')) {
    // 3. Ekran wyników po pojedynczej rundzie
    const headerParts: string[] = []
    if (roundText)
      headerParts.push(roundText)
    if (roomCode)
      headerParts.push(`Room ${roomCode}`)

    presenceData.details = headerParts.length > 0
      ? headerParts.join(' • ')
      : 'In a match'
    presenceData.state = 'Viewing round results'

    if (roomCode) {
      presenceData.buttons = [
        { label: 'Join Room', url: href },
      ]
    }
  }
  else if (roundText || lowerText.includes('type an answer') || lowerText.includes('hit brew')) {
    // 4. Aktywna runda — wpisywanie odpowiedzi
    const headerParts: string[] = []
    if (roundText)
      headerParts.push(roundText)
    if (roomCode)
      headerParts.push(`Room ${roomCode}`)

    presenceData.details = headerParts.length > 0
      ? headerParts.join(' • ')
      : 'Playing a round'
    presenceData.state = 'Brewing an answer'

    if (roomCode) {
      presenceData.buttons = [
        { label: 'Join Room', url: href },
      ]
    }
  }
  else if (
    lowerText.includes('daily brew')
    && !lowerText.includes('create room')
    && !lowerText.includes('join room')
    && !lowerText.includes('play')
  ) {
    // 5. Tryb solo Daily Brew
    presenceData.details = 'Playing Daily Brew'
    presenceData.state = 'Daily solo challenge'
  }
  else if (roomCode || lowerText.includes('leave')) {
    // 6. Pozostałe ekrany w pokoju
    presenceData.details = roomCode
      ? `In room ${roomCode}`
      : 'In a game room'
    presenceData.state = 'Playing Jinxed.party'

    if (roomCode) {
      presenceData.buttons = [
        { label: 'Join Room', url: href },
      ]
    }
  }
  else {
    // 7. Menu główne
    presenceData.details = 'Browsing the main menu'
    presenceData.state = 'Jinxed.party'
  }

  if (presenceData.details)
    presence.setActivity(presenceData)
})
