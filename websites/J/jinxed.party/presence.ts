import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1579688818339086356', // Zostaw swój numer Client ID!
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.imgur.com/VVkkC8Z.png', // Zostaw swój link z https://imgur.com zakończony na .png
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
  const pageText = document.body.innerText || ''

  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  // Odczyt kodu pokoju (np. FFSQF)
  const roomCodeMatch = hash.match(/^#([A-Z0-9]{4,8})/i) || pageText.match(/ROOM CODE\s+([A-Z0-9]+)/i)
  const roomCode = roomCodeMatch?.[1]?.toUpperCase() ?? null

  // Odczyt liczby graczy w poczekalni (np. 1/20)
  const brewersMatch = pageText.match(/BREWERS\s+(\d+\/\d+)/i)
  const playersCount = brewersMatch?.[1] ?? null

  // Odczyt wybranej kategorii pytań w poczekalni (np. CLASSICS -> Classics)
  const deckMatch = pageText.match(/GAME SETUP\s+([A-Z0-9 &'-]+)\s+CHANGE/i)
  const deckName = deckMatch?.[1]
    ? formatTitleCase(deckMatch[1].trim())
    : null

  // Odczyt wybranego trybu gry w poczekalni (np. Mode -> NORMAL / CURSES / FEED THE FIRE)
  let gameMode: string | null = null
  const modeSectionMatch = pageText.match(/Mode(?:NEW)?\s+([A-Z ]+)/i)
  if (modeSectionMatch?.[1]) {
    const candidate = modeSectionMatch[1].trim().split('\n')[0]?.trim().toUpperCase() ?? ''
    const matchedMode = AVAILABLE_MODES.find(m => candidate.startsWith(m))
    if (matchedMode)
      gameMode = formatTitleCase(matchedMode)
  }

  // Odczyt numeru aktualnej rundy (np. ROUND 4 OF 5 -> Round 4/5)
  const roundMatch = pageText.match(/ROUND\s+(\d+)\s+OF\s+(\d+)/i)
  const roundText = roundMatch
    ? `Round ${roundMatch[1]}/${roundMatch[2]}`
    : null

  if (pageText.includes('START BREWING') || pageText.includes('GAME SETUP')) {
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
      {
        label: 'Join Room',
        url: href,
      },
    ]
  }
  else if (pageText.includes('FINAL STANDINGS') || pageText.includes('GAME OVER') || pageText.includes('BREW OF THE GAME')) {
    // 2. Ekran końca gry (Podium / Game Over)
    presenceData.details = roomCode
      ? `Game over • Room ${roomCode}`
      : 'Game over'

    const winnerMatch = pageText.match(/GAME OVER[\r\n ]+([^\r\n]+)[\r\n ]+wins!/i)
    const winnerName = winnerMatch?.[1]?.trim()
    presenceData.state = winnerName
      ? `Winner: ${winnerName}`
      : 'Viewing final standings'

    if (roomCode) {
      presenceData.buttons = [
        {
          label: 'Join Room',
          url: href,
        },
      ]
    }
  }
  else if (pageText.includes('BEST BREWS') || pageText.includes('LEADERBOARD')) {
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
        {
          label: 'Join Room',
          url: href,
        },
      ]
    }
  }
  else if (roundText || pageText.includes('Type an answer and hit Brew')) {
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
        {
          label: 'Join Room',
          url: href,
        },
      ]
    }
  }
  else if (
    pageText.includes('DAILY BREW')
    && !pageText.includes('CREATE ROOM')
    && !pageText.includes('JOIN ROOM')
    && !pageText.includes('PLAY')
  ) {
    // 5. Tryb solo Daily Brew (tylko gdy zniknęły przyciski menu głównego)
    presenceData.details = 'Playing Daily Brew'
    presenceData.state = 'Daily solo challenge'
  }
  else if (roomCode || pageText.includes('LEAVE')) {
    // 6. Pozostałe ekrany w pokoju
    presenceData.details = roomCode
      ? `In room ${roomCode}`
      : 'In a game room'
    presenceData.state = 'Playing Jinxed.party'
  }
  else {
    // 7. Menu główne
    presenceData.details = 'Browsing the main menu'
    presenceData.state = 'Jinxed.party'
  }

  if (presenceData.details)
    presence.setActivity(presenceData)
})
