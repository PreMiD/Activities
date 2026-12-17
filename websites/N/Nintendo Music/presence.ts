import { ActivityType, StatusDisplayType } from 'premid'

const presence = new Presence({
  clientId: '1511505666664038460',
})
const NintendoMusicLogo = 'https://cdn.rcd.gg/PreMiD/websites/N/Nintendo%20Music/assets/logo.png'

const TrackOriginList: Record<string, Record<string, string>> = {
  'Mario Kart World': {
    'Desert Hills': 'DS Desert Hills',
    'Shy Guy Bazaar': '3DS Shy Guy Bazaar',
    'Wario Stadium': 'N64 Wario Stadium',
    'Airship Fortress': 'DS Airship Fortress',
    'DK Pass': 'DS DK Pass',
    'Sky-High Sundae': 'Tour Sky-High Sundae',
    'Wario\'s Galleon': '3DS Wario\'s Galleon',
    'Wario\'s Shipyard': '3DS Wario\'s Shipyard',
    'Koopa Troopa Beach': 'SNES Koopa Troopa Beach',
    'Peach Beach': 'GCN Peach Beach',
    'Dino Dino Jungle': 'GCN Dino Dino Jungle',
    'Moo Moo Meadows': 'Wii Moo Moo Meadows',
    'Choco Mountain': 'N64 Choco Mountain',
    'Toad\'s Factory': 'Wii Toad\'s Factory',
    'Mario Circuit': 'SNES Mario Circuit',
    'Desert Hills (Intro)': 'DS Desert Hills (Intro)',
    'Shy Guy Bazaar (Intro)': '3DS Shy Guy Bazaar (Intro)',
    'Wario Stadium (Intro)': 'N64 Wario Stadium (Intro)',
    'Airship Fortress (Intro)': 'DS Airship Fortress (Intro)',
    'DK Pass (Intro)': 'DS DK Pass (Intro)',
    'Sky-High Sundae (Intro)': 'Tour Sky-High Sundae (Intro)',
    'Wario\'s Galleon (Intro)': '3DS Wario\'s Galleon (Intro)',
    'Wario\'s Shipyard (Intro)': '3DS Wario\'s Shipyard (Intro)',
    'Koopa Troopa Beach (Intro)': 'SNES Koopa Troopa Beach (Intro)',
    'Peach Beach (Intro)': 'GCN Peach Beach (Intro)',
    'Dino Dino Jungle (Intro)': 'GCN Dino Dino Jungle (Intro)',
    'Moo Moo Meadows (Intro)': 'Wii Moo Moo Meadows (Intro)',
    'Choco Mountain (Intro)': 'N64 Choco Mountain (Intro)',
    'Toad\'s Factory (Intro)': 'Wii Toad\'s Factory (Intro)',
    'Mario Circuit (Intro)': 'SNES Mario Circuit (Intro)',
  },
}

const classicFormattingList: Record<string, string> = {
  'Donut Plains (Super Mario Kart)': 'SNES Donut Plains',
  'Ghost Valley (Super Mario Kart)': 'SNES Ghost Valley',
  'Bowser Castle (Super Mario Kart)': 'SNES Bowser Castle',
  'Choco Island (Super Mario Kart)': 'SNES Choco Island',
  'Choco Island (Fusion) (Super Mario Kart)': 'SNES Choco Island (Fusion)',
  'Choco Island (Bossa Nova) (Super Mario Kart)': 'SNES Choco Island (Bossa Nova)',
  'Koopa Beach (Super Mario Kart)': 'SNES Koopa Beach',
  'Vanilla Lake (Super Mario Kart)': 'SNES Vanilla Lake',
  'Rainbow Road (Super Mario Kart)': 'SNES Rainbow Road',
  'Battle Course (Super Mario Kart)': 'SNES Battle Course',
  'Moo Moo Farm (Mario Kart 64)': 'N64 Moo Moo Farm',
  'Koopa Troopa Beach (Mario Kart 64)': 'N64 Koopa Troopa Beach',
  'Koopa Troopa Beach (Electro) (Mario Kart 64)': 'N64 Koopa Troopa Beach (Electro)',
  'Kalimari Desert (Mario Kart 64)': 'N64 Kalimari Desert',
  'Toad\'s Turnpike (Mario Kart 64)': 'N64 Toad\'s Turnpike',
  'Frappe Snowland (Jazz Fusion) (Mario Kart 64)': 'N64 Frappe Snowland',
  'Frappe Snowland (Soul) (Mario Kart 64)': 'N64 Frappe Snowland (Soul)',
  'DK\'s Jungle Parkway (Mario Kart 64)': 'N64 DK\'s Jungle Parkway',
  'Rainbow Road (Mario Kart 64)': 'N64 Rainbow Road',
  'Battle Course (Mario Kart 64)': 'N64 Battle Course',
  'Peach Circuit (Mario Kart: Super Circuit)': 'GBA Peach Circuit',
  'Shy Guy Beach (Mario Kart: Super Circuit)': 'GBA Shy Guy Beach',
  'Riverside Park (Mario Kart: Super Circuit)': 'GBA Riverside Park',
  'Bowser Castle (Mario Kart: Super Circuit)': 'GBA Bowser Castle',
  'Cheese Land (Mario Kart: Super Circuit)': 'GBA Cheese Land',
  'Ribbon Road (Mario Kart: Super Circuit)': 'GBA Ribbon Road',
  'Yoshi Desert (Mario Kart: Super Circuit)': 'GBA Yoshi Desert',
  'Rainbow Road (Mario Kart: Super Circuit)': 'GBA Rainbow Road',
  'Luigi Circuit (Mario Kart: Double Dash!!)': 'GCN Luigi Circuit',
  'Baby Park (Mario Kart: Double Dash!!)': 'GCN Baby Park',
  'Dry Dry Desert (Mario Kart: Double Dash!!)': 'GCN Dry Dry Desert',
  'Mushroom Bridge (Mario Kart: Double Dash!!)': 'GCN Mushroom Bridge',
  'Sherbet Land (Mario Kart: Double Dash!!)': 'GCN Sherbet Land',
  'Bowser\'s Castle (Mario Kart: Double Dash!!)': 'GCN Bowser\'s Castle',
  'Rainbow Road (Mario Kart: Double Dash!!)': 'GCN Rainbow Road',
  'Battle Course (Mario Kart: Double Dash!!)': 'GCN Battle Course',
  'Figure-8 Circuit (Mario Kart DS)': 'DS Figure-8 Circuit',
  'Yoshi Falls (Mario Kart DS)': 'DS Yoshi Falls',
  'Cheep Cheep Beach (Mario Kart DS)': 'DS Cheep Cheep Beach',
  'Luigi\'s Mansion (Mario Kart DS)': 'DS Luigi\'s Mansion',
  'Delfino Square (Mario Kart DS)': 'DS Delfino Square',
  'Waluigi Pinball (Rock) (Mario Kart DS)': 'DS Waluigi Pinball',
  'Waluigi Pinball (Funk) (Mario Kart DS)': 'DS Waluigi Pinball (Funk)',
  'Shroom Ridge (Mario Kart DS)': 'DS Shroom Ridge',
  'Tick-Tock Clock (Mario Kart DS)': 'DS Tick-Tock Clock',
  'Peach Gardens (Mario Kart DS)': 'DS Peach Gardens',
  'Rainbow Road (Mario Kart DS)': 'DS Rainbow Road',
  'Battle Course (Mario Kart DS)': 'DS Battle Course',
  'Luigi Circuit (Mario Kart Wii)': 'Wii Luigi Circuit',
  'Mushroom Gorge (Mario Kart Wii)': 'Wii Mushroom Gorge',
  'Coconut Mall (Mario Kart Wii)': 'Wii Coconut Mall',
  'DK\'s Snowboard Cross (Mario Kart Wii)': 'Wii DK\'s Snowboard Cross',
  'Wario\'s Gold Mine (Mario Kart Wii)': 'Wii Wario\'s Gold Mine',
  'Daisy Circuit (Acoustic) (Mario Kart Wii)': 'Wii Daisy Circuit',
  'Daisy Circuit (Electro) (Mario Kart Wii)': 'Wii Daisy Circuit (Electro)',
  'Maple Treeway (Mario Kart Wii)': 'Wii Maple Treeway',
  'Grumble Volcano (Mario Kart Wii)': 'Wii Grumble Volcano',
  'Dry Dry Ruins (Mario Kart Wii)': 'Wii Dry Dry Ruins',
  'Moonview Highway (Mario Kart Wii)': 'Wii Moonview Highway',
  'Rainbow Road (Mario Kart Wii)': 'Wii Rainbow Road',
  'Chain Chomp Roulette (Mario Kart Wii)': 'Wii Chain Chomp Roulette',
  'Delfino Pier (Mario Kart Wii)': 'Wii Delfino Pier',
  'Thwomp Desert (Mario Kart Wii)': 'Wii Thwomp Desert',
  'Battle Stadium (Mario Kart 8 Deluxe)': 'Switch Battle Stadium',
  'Toad Circuit (Mario Kart 7)': '3DS Toad Circuit',
  'Daisy Hills (Mario Kart 7)': '3DS Daisy Hills',
  'Melody Motorway (Mario Kart 7)': '3DS Melody Motorway',
  'Alpine Pass (Mario Kart 7)': '3DS Alpine Pass',
  'Piranha Plant Pipeway (Mario Kart 7)': '3DS Piranha Plant Pipeway',
  'DK Jungle (Mario Kart 7)': '3DS DK Jungle',
  'Rosalina\'s Ice World (Mario Kart 7)': '3DS Rosalina\'s Ice World',
  'Rainbow Road (Mario Kart 7)': '3DS Rainbow Road',
  'Water Park (Mario Kart 8 Deluxe)': 'Wii U Water Park',
  'Sweet Sweet Canyon (Electro) (Mario Kart 8 Deluxe)': 'Wii U Sweet Sweet Canyon (Electro)',
  'Sweet Sweet Canyon (Jazz) (Mario Kart 8 Deluxe)': 'Wii U Sweet Sweet Canyon',
  'Thwomp Ruins (Mario Kart 8 Deluxe)': 'Wii U Thwomp Ruins',
  'Mario Circuit (Mario Kart 8 Deluxe)': 'Wii U Mario Circuit',
  'Toad Harbour (Electro) (Mario Kart 8 Deluxe)': 'Wii U Toad Harbour (Electro)',
  'Toad Harbour (Rock) (Mario Kart 8 Deluxe)': 'Wii U Toad Harbour',
  'Twisted Mansion (Mario Kart 8 Deluxe)': 'Wii U Twisted Mansion',
  'Shy Guy Falls (Mario Kart 8 Deluxe)': 'Wii U Shy Guy Falls',
  'Sunshine Airport (Electro) (Mario Kart 8 Deluxe)': 'Wii U Sunshine Airport (Electro)',
  'Sunshine Airport (Lounge Pop) (Mario Kart 8 Deluxe)': 'Wii U Sunshine Airport',
  'Dolphin Shoals (Electro) (Mario Kart 8 Deluxe)': 'Wii U Dolphin Shoals (Electro)',
  'Dolphin Shoals (Jazz) (Mario Kart 8 Deluxe)': 'Wii U Dolphin Shoals',
  'Electrodome (Mario Kart 8 Deluxe)': 'Wii U Electrodome',
  'Mount Wario (Mario Kart 8 Deluxe)': 'Wii U Mount Wario',
  'Cloudtop Cruise (Mario Kart 8 Deluxe)': 'Wii U Cloudtop Cruise',
  'Bone Dry Dunes (Mario Kart 8 Deluxe)': 'Wii U Bone Dry Dunes',
  'Bowser\'s Castle (Mario Kart 8 Deluxe)': 'Wii U Bowser\'s Castle',
  'Rainbow Road (Mario Kart 8 Deluxe)': 'Wii U Rainbow Road',
  'Dragon Driftway (Mario Kart 8 Deluxe)': 'Wii U Dragon Driftway',
  'Ice Ice Outpost (Mario Kart 8 Deluxe)': 'Wii U Ice Ice Outpost',
  'Wild Woods (Mario Kart 8 Deluxe)': 'Wii U Wild Woods',
  'Super Bell Subway (Mario Kart 8 Deluxe)': 'Wii U Super Bell Subway',
  'Squeaky Clean Sprint (Mario Kart 8 Deluxe)': 'Switch Squeaky Clean Sprint',
  'Tokyo Blur (Mario Kart Tour)': 'Tour Tokyo Blur',
  'Vancouver Velocity (Mario Kart Tour)': 'Tour Vancouver Velocity',
  'Los Angeles Laps (Mario Kart Tour)': 'Tour Los Angeles Laps',
  'Merry Mountain (Mario Kart Tour)': 'Tour Merry Mountain',
  'Ninja Hideaway (Mario Kart Tour)': 'Tour Ninja Hideaway',
  'Singapore Speedway (Mario Kart Tour)': 'Tour Singapore Speedway',
  'Bangkok Rush (Mario Kart Tour)': 'Tour Bangkok Rush',
  'Piranha Plant Pipeline (Mario Kart Tour)': 'Tour Piranha Plant Pipeline',
}

const TRACK_ID_REGEX = /\/track\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i

function findTrackLink(songName: string): HTMLAnchorElement | undefined {
  return [
    ...document.querySelectorAll<HTMLAnchorElement>('a[href*="/track/"]'),
  ]
    .find(link => link.textContent?.trim() === songName)
}

interface TrackLog {
  id?: unknown
  name?: unknown
  game?: { id?: unknown, name?: unknown, thumbnailURL?: unknown }
}

interface PlayingTrackInfo {
  trackUrl?: string
  gameUrl?: string
  gameArt?: string
}

function getLocale(): string {
  const pathLocale = document.location.pathname.split('/')[1] ?? ''
  return /^[a-z]{2}-[A-Z]{2}$/.test(pathLocale)
    ? pathLocale
    : 'en-US'
}

function getPlayingTrackLog(songName: string, gameName: string): TrackLog | undefined {
  try {
    const logs: unknown = JSON.parse(localStorage.getItem('znba_track_logs') ?? '[]')
    if (!Array.isArray(logs))
      return undefined
    return (logs as TrackLog[]).find(log => log?.name === songName && log.game?.name === gameName)
  }
  catch {
    return undefined
  }
}

function getPlayingTrackInfo(songName: string, gameName: string): PlayingTrackInfo {
  const locale = getLocale()
  const country = locale.split('-')[1]
  const trackLog = getPlayingTrackLog(songName, gameName)
  const trackId = typeof trackLog?.id === 'string'
    ? trackLog.id
    : findTrackLink(songName)?.href.match(TRACK_ID_REGEX)?.[1]
  const gameId = trackLog?.game?.id
  const gameArt = trackLog?.game?.thumbnailURL

  return {
    trackUrl: trackId
      ? `https://music.nintendo.com/shared/${locale}/${country}/tracks/${trackId}`
      : undefined,
    gameUrl: typeof gameId === 'string'
      ? `https://music.nintendo.com/${locale}/game/${gameId}/`
      : undefined,
    gameArt: typeof gameArt === 'string'
      ? gameArt
      : undefined,
  }
}

function getLargestArtwork(artwork?: readonly MediaImage[]): string | undefined {
  if (!artwork?.length)
    return undefined
  const size = (image: MediaImage) => Number.parseInt(image.sizes?.split('x')[0] ?? '0') || 0
  return toSquareArtwork([...artwork].sort((a, b) => size(b) - size(a))[0]?.src)
}

function toSquareArtwork(src?: string): string | undefined {
  if (!src)
    return undefined
  try {
    const url = new URL(src)
    if (url.hostname !== 'image-assets.m.nintendo.com')
      return src
    url.search = '?im=AspectCrop=(1,1),xPosition=.5,yPosition=.5;Resize=(512,512)'
    return url.href
  }
  catch {
    return src
  }
}

presence.on('UpdateData', async () => {
  const { pathname } = document.location
  const title = document.title
  const audio = document.querySelector('audio')
  const mediaSession = navigator.mediaSession
  const isPlaying = mediaSession.playbackState === 'playing'
  const currentTime = audio?.currentTime ?? 0
  const duration = audio?.duration || 0
  const now = Math.floor(Date.now() / 1000)

  const playlistArt = document.querySelector<HTMLImageElement>('#main-column img')?.src ?? NintendoMusicLogo
  const gameBoxArt = document.querySelector<HTMLImageElement>('a[href*="/game/"] img[width="48"]')?.src ?? NintendoMusicLogo

  const [showTimestamps, showSongArt, displayFormat, songDisplayFormat, marioKartTrackOrigin, classicFormattingMKW] = await Promise.all([
    presence.getSetting<boolean>('showTimestamps'),
    presence.getSetting<boolean>('showSongArt'),
    presence.getSetting<number>('displayFormat'),
    presence.getSetting<number>('songDisplayFormat'),
    presence.getSetting<boolean>('marioKartTrackOrigin'),
    presence.getSetting<boolean>('classicFormattingMKW'),
  ])

  const presenceData: PresenceData = {
    largeImageKey: NintendoMusicLogo,
    type: ActivityType.Listening,
  }

  if (isPlaying && mediaSession?.metadata) {
    const songArt = getLargestArtwork(mediaSession.metadata.artwork) ?? NintendoMusicLogo
    const songName = mediaSession.metadata.title ?? 'Unknown'
    const gameName = mediaSession.metadata.album ?? 'Nintendo'

    const trackInfo = getPlayingTrackInfo(songName, gameName)

    presenceData.details = songName
    presenceData.state = gameName
    presenceData.startTimestamp = now - Math.floor(currentTime)
    presenceData.endTimestamp = now + Math.floor(duration - currentTime)

    if (showSongArt) {
      switch (Number(songDisplayFormat)) {
        case 0:
          presenceData.largeImageKey = gameBoxArt
          break
        case 1:
          presenceData.largeImageKey = songArt
          break
        case 2:
          presenceData.largeImageKey = songArt
          if (trackInfo.gameArt) {
            presenceData.smallImageKey = trackInfo.gameArt
            presenceData.smallImageText = gameName
            if (trackInfo.gameUrl)
              presenceData.smallImageUrl = trackInfo.gameUrl
          }
          break
      }
    }

    const largeImageLink = trackInfo.trackUrl ?? trackInfo.gameUrl
    if (largeImageLink)
      presenceData.largeImageUrl = largeImageLink
  }
  else if (pathname.includes('/search')) {
    presenceData.details = 'Searching...'
    presenceData.largeImageKey = NintendoMusicLogo
  }
  else if (pathname.includes('/game')) {
    const parts = title.replace(' - Nintendo Music', '').trim().split(/[・·]/)
    const gameName = parts[1]?.trim() ?? 'Nintendo'
    const mainTitle = document.querySelector('#main-column h1')?.textContent

    presenceData.details = `Browsing ${mainTitle}`
    presenceData.state = gameName
    presenceData.startTimestamp = now

    if (showSongArt) {
      presenceData.largeImageKey = playlistArt
    }
  }
  else if (pathname.includes('/user-playlist')) {
    const parts = title.replace(' - Nintendo Music', '').trim().split(/[・·]/)
    const songName = parts[0]?.trim() ?? 'Unknown'

    presenceData.details = songName
    presenceData.state = 'Personal Playlist'
    presenceData.startTimestamp = now

    if (showSongArt) {
      presenceData.largeImageKey = playlistArt
    }
  }
  else if (pathname.includes('/playlist')) {
    const parts = title.replace(' - Nintendo Music', '').trim().split(/[・·]/)
    const songName = parts[0]?.trim() ?? 'Unknown'

    presenceData.details = songName
    presenceData.state = 'Official Playlist'
    presenceData.startTimestamp = now

    if (showSongArt) {
      presenceData.largeImageKey = playlistArt
    }
  }
  else if (pathname.includes('/my-music')) {
    const mainTitle = document.querySelector('#main-column h1')?.textContent

    presenceData.details = mainTitle
    presenceData.state = 'My Music'
    presenceData.startTimestamp = now
  }
  else if (pathname.includes('/mix-playlist')) {
    presenceData.details = 'Checking Out The Daily Mix'
    presenceData.startTimestamp = now
  }
  else if (pathname.includes('/notice')) {
    presenceData.details = 'Reading Notices'
    presenceData.startTimestamp = now
  }
  else if (pathname.includes('/history')) {
    presenceData.details = 'Checking Out My History'
    presenceData.startTimestamp = now
  }
  else if (pathname.includes('settings')) {
    presenceData.details = 'In Settings'
    presenceData.startTimestamp = now
  }
  else if (pathname.includes('/language')) {
    presenceData.details = 'In Languages'
    presenceData.startTimestamp = now
  }
  else {
    presenceData.details = 'Browsing Music...'
    presenceData.startTimestamp = now
  }

  if (!showTimestamps) {
    delete presenceData.startTimestamp
    delete presenceData.endTimestamp
  }

  if (marioKartTrackOrigin) {
    const soundtrackName = presenceData.state
    const songName = presenceData.details
    if (typeof soundtrackName === 'string' && typeof songName === 'string') {
      const gameKey = soundtrackName as keyof typeof TrackOriginList
      const gameTrack = TrackOriginList[gameKey]
      if (gameTrack && songName in gameTrack) {
        const mappedTrackValue = (gameTrack as Record<string, string>)[songName]
        presenceData.details = mappedTrackValue
      }
    }
  }

  if (classicFormattingMKW) {
    const songName = presenceData.details
    if (typeof songName === 'string') {
      const mappedTrack = classicFormattingList[songName]
      if (mappedTrack) {
        presenceData.details = mappedTrack
      }
    }
  }

  switch (displayFormat) {
    case 0:
      presenceData.statusDisplayType = StatusDisplayType.Details
      break
    case 1:
      presenceData.statusDisplayType = StatusDisplayType.State
      break
    case 2:
      presenceData.statusDisplayType = StatusDisplayType.Name
      break
  }

  if (presenceData.details) {
    presence.setActivity(presenceData)
  }
  else {
    presence.clearActivity()
  }
})
