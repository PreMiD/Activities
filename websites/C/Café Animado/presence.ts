import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1587519459109773496',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)
const RETRY_INTERVAL = 60_000

enum ActivityAssets {
  Logo = 'https://i.imgur.com/C9oKqU8.png',
}

interface Player {
  name?: string
  handle?: string
}

const pages: Record<string, string> = {
  '/': 'Página inicial',
  '/novidades': 'Lendo as novidades',
  '/wiki': 'Consultando a wiki',
  '/conta': 'Gerenciando a conta',
  '/entrar': 'Entrando no jogo',
  '/fila': 'Na fila de espera',
  '/termos': 'Lendo os Termos de Uso',
  '/privacidade': 'Lendo a Política de Privacidade',
  '/conduta': 'Lendo o Código de Conduta',
}

const player: Player = {}
let lastFetch = 0

async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(path, { credentials: 'same-origin' })
    return response.ok
      ? await response.json()
      : null
  }
  catch {
    return null
  }
}

async function updatePlayer() {
  if ((player.name && player.handle) || Date.now() - lastFetch < RETRY_INTERVAL)
    return

  lastFetch = Date.now()

  const [session, neighbors] = await Promise.all([
    fetchJson<{ displayName?: string }>('/api/coffe/session'),
    fetchJson<{ profile?: { handle?: string } }>('/api/coffe/neighbors'),
  ])

  player.name = session?.displayName?.trim() || player.name
  player.handle = neighbors?.profile?.handle || player.handle
}

function getText(testId: string) {
  return document.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim()
}

function getPlayerText(showName: boolean, showHandle: boolean) {
  const name = showName && player.name
  const handle = showHandle && player.handle && `@${player.handle}`

  if (name && handle)
    return `${name} (${handle})`

  return name || handle || 'Jogando'
}

presence.on('UpdateData', async () => {
  const { pathname, origin, search } = document.location
  const path = pathname.replace(/\/$/, '') || '/'
  const [showName, showHandle, showCafe, showStatus, showTimestamp, showButtons] = await Promise.all([
    presence.getSetting<boolean>('showName'),
    presence.getSetting<boolean>('showHandle'),
    presence.getSetting<boolean>('showCafe'),
    presence.getSetting<boolean>('showStatus'),
    presence.getSetting<boolean>('showTimestamp'),
    presence.getSetting<boolean>('showButtons'),
  ])

  const presenceData: PresenceData = {
    name: 'Café Animado',
    type: ActivityType.Playing,
    largeImageKey: ActivityAssets.Logo,
  }

  if (showTimestamp)
    presenceData.startTimestamp = browsingTimestamp

  if (path !== '/play') {
    presenceData.details = 'Navegando pelo site'
    presenceData.state = pages[path] ?? 'Explorando o site'
    presence.setActivity(presenceData)
    return
  }

  if (showName || showHandle)
    await updatePlayer()

  presenceData.details = getPlayerText(showName, showHandle)

  const visitedCafe = getText('room-visit-badge-name')
  const ownCafe = getText('room-action-bar-mood-tester')

  if (visitedCafe) {
    presenceData.state = showCafe
      ? `Visitando ${visitedCafe}`
      : 'Visitando um café'
  }
  else if (ownCafe) {
    presenceData.state = showCafe
      ? `No próprio café: ${ownCafe}`
      : 'No próprio café'
  }
  else {
    presenceData.state = 'Abrindo o café'
  }

  if (showStatus && !visitedCafe) {
    const moodIcon = document.querySelector<HTMLImageElement>('[data-testid="room-action-bar-mood-icon"], [data-testid="room-cafe-identity-mood-icon"]')
    const mood = getText('room-action-bar-mood-value') || getText('room-cafe-identity-mood-value')
    const level = getText('room-top-bar-blue-level') || getText('room-top-bar-ring-1')?.replace(/\D/g, '')
    const status = [
      level && `Nível ${level}`,
      mood && `Satisfação ${mood}`,
    ].filter(Boolean).join(' · ')

    if (moodIcon && status) {
      presenceData.smallImageKey = moodIcon.src
      presenceData.smallImageText = status
    }
  }

  const room = new URLSearchParams(search).get('room')
  if (showButtons && showCafe && room && (visitedCafe || ownCafe)) {
    presenceData.buttons = [
      {
        label: 'Visitar este café',
        url: `${origin}/play?room=${encodeURIComponent(room)}`,
      },
    ]
  }

  presence.setActivity(presenceData)
})
