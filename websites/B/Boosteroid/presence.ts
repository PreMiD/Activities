import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1358341885772562553',
})

const BOOSTEROID_LOGO = 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/0.png'

const PLATFORM_ICONS: Record<string, string> = {
  'steam': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/1.png',
  'xbox': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/2.png',
  'rockstar-games': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/3.png',
  'epic': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/4.png',
  'epic-games-store': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/4.png',
  'wargamingnet': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/5.png',
  'battlenet': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/6.png',
  'battle-net': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/6.png',
  'uplay': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/7.png',
  'ubisoft-connect': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/7.png',
  'origin': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/8.png',
  'ea-app': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/8.png',
  'fanatical': 'https://cdn.rcd.gg/PreMiD/websites/B/Boosteroid/assets/1.png',
  'default': BOOSTEROID_LOGO,
}

interface BoosteroidGame {
  name: string
  icon?: string | null
  stores?: Record<string, string> | null
}

interface DisplayOptions {
  showPlatform: boolean
  showPlayingOn: boolean
}

// Store tag that Boosteroid appends to some names, e.g. "Yakuza 4 Remastered (Xbox)".
// Only known stores are matched, so names like "Game (Remake)" are left untouched.
const STORE_SUFFIX = /\s*\((xbox|rockstar(?:\s+games)?|epic(?:\s+games)?(?:\s+store)?|steam|ubisoft(?:\s+connect)?|uplay|ea(?:\s+app)?|origin|battle\.?net|fanatical|gog)\)\s*$/i

function cleanGameName(name: string): string {
  return name.replace(STORE_SUFFIX, '').trim() || name
}

function getStoreFromName(name: string): string | null {
  const tag = name.match(STORE_SUFFIX)?.[1]?.toLowerCase()

  if (!tag)
    return null
  if (tag.startsWith('rockstar'))
    return 'rockstar-games'
  if (tag.startsWith('epic'))
    return 'epic-games-store'
  if (tag.startsWith('ubisoft') || tag === 'uplay')
    return 'ubisoft-connect'
  if (tag.startsWith('ea') || tag === 'origin')
    return 'ea-app'
  if (tag.startsWith('battle'))
    return 'battle-net'
  return tag
}

function getPlatform(game: BoosteroidGame): { name: string, icon: string } {
  const stores = Object.keys(game.stores ?? {})
  const storeFromName = getStoreFromName(game.name)
  let store = 'default'

  if (storeFromName === 'xbox') {
    store = 'xbox'
  }
  else if (stores.includes('steam')) {
    store = 'steam'
  }
  else if (stores[0]) {
    store = stores[0]
  }
  else if (storeFromName) {
    store = storeFromName
  }

  let name: string
  switch (store) {
    case 'fanatical':
      name = 'Fanatical (Steam)'
      break
    case 'battlenet':
    case 'battle-net':
      name = 'Battle.net'
      break
    case 'uplay':
    case 'ubisoft-connect':
      name = 'Ubisoft Connect'
      break
    case 'origin':
    case 'ea-app':
      name = 'EA App'
      break
    case 'epic':
    case 'epic-games-store':
      name = 'Epic Games Store'
      break
    case 'wargamingnet':
      name = 'Wargaming.net'
      break
    case 'gog':
      name = 'GOG'
      break
    case 'default':
      name = 'Boosteroid'
      break
    default:
      name = store.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
  }

  return { name, icon: PLATFORM_ICONS[store] ?? BOOSTEROID_LOGO }
}

function getTimestamp(gameId: string): number {
  const savedTime = sessionStorage.getItem('premid_timestamp')
  const savedGame = sessionStorage.getItem('premid_last_game')

  if (savedGame === gameId && savedTime) {
    const timestamp = Number(savedTime)

    // Version 1.0.3 stored this value in milliseconds
    if (timestamp > 1e11) {
      const seconds = Math.floor(timestamp / 1000)
      sessionStorage.setItem('premid_timestamp', String(seconds))
      return seconds
    }

    return timestamp
  }

  const now = Math.floor(Date.now() / 1000)
  sessionStorage.setItem('premid_timestamp', String(now))
  sessionStorage.setItem('premid_last_game', gameId)
  return now
}

async function getGame(appId: string): Promise<BoosteroidGame> {
  const cachedId = sessionStorage.getItem('premid_cached_id')
  const cachedData = sessionStorage.getItem('premid_cached_game')

  if (cachedId === appId && cachedData) {
    return JSON.parse(cachedData)
  }

  const response = await fetch(`https://cloud.boosteroid.com/api/v1/boostore/applications/${appId}`)
  if (!response.ok) {
    throw new Error(`Boosteroid API responded with ${response.status}`)
  }

  const game: BoosteroidGame | undefined = (await response.json())?.data
  if (!game?.name) {
    throw new Error(`Boosteroid API returned no game for ${appId}`)
  }

  sessionStorage.setItem('premid_cached_id', appId)
  sessionStorage.setItem('premid_cached_game', JSON.stringify(game))
  return game
}

function buildPresenceData(
  game: BoosteroidGame,
  appId: string,
  { showPlatform, showPlayingOn }: DisplayOptions,
): PresenceData {
  const gameName = cleanGameName(game.name)
  const platform = getPlatform(game)

  return {
    type: ActivityType.Playing,
    name: gameName,
    largeImageKey: game.icon?.split('?')[0] || BOOSTEROID_LOGO,
    startTimestamp: getTimestamp(appId),
    ...(showPlatform && {
      details: platform.name,
      smallImageKey: platform.icon,
      smallImageText: platform.name,
    }),
    ...(showPlatform && showPlayingOn && { state: 'Playing on Boosteroid' }),
  }
}

// Settings are on by default, so they only count as disabled when explicitly turned off
async function isEnabled(setting: string): Promise<boolean> {
  const value = await presence.getSetting<boolean>(setting).catch(() => true)
  return value !== false
}

presence.on('UpdateData', async () => {
  const { href, pathname } = document.location
  const appId = localStorage.getItem('appId') ?? pathname.split('/').pop()

  const [showPlatform, showPlayingOn, showBrowsingStatus] = await Promise.all([
    isEnabled('showPlatform'),
    isEnabled('showPlayingOn'),
    isEnabled('showBrowsingStatus'),
  ])

  if (href.includes('/dashboard')) {
    sessionStorage.removeItem('premid_timestamp')
    sessionStorage.removeItem('premid_last_game')
    sessionStorage.removeItem('premid_cached_game')
    sessionStorage.removeItem('premid_cached_id')

    if (showBrowsingStatus) {
      presence.setActivity({
        details: 'Main Page',
        state: 'Browsing Games',
        largeImageKey: BOOSTEROID_LOGO,
      })
    }
    else {
      presence.clearActivity()
    }
    return
  }

  if (href.includes('/streaming/') && appId && appId !== 'null') {
    try {
      const game = await getGame(appId)
      presence.setActivity(buildPresenceData(game, appId, { showPlatform, showPlayingOn }))
    }
    catch {
      presence.clearActivity()
    }
  }
  else {
    presence.clearActivity()
  }
})
