import { ActivityType, Assets } from 'premid'

const presence = new Presence({
  clientId: '1565725933447684138',
})

const LAYLA_LOGO = 'https://laylaa.xyz/logo-512.png'

interface LaylaPresencePayload {
  title?: string
  artist?: string
  cover?: string | null
  position?: number
  duration?: number
  playing?: boolean
  paused?: boolean
  uri?: string | null
  updatedAt?: number
}

function readLaylaPresence(): LaylaPresencePayload | null {
  try {
    const raw = document.documentElement.dataset.laylaPresence
    if (!raw)
      return null

    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object')
      return null

    return parsed as LaylaPresencePayload
  }
  catch {
    return null
  }
}

function getBrowsingState(pathname: string): string {
  const path = pathname.toLowerCase()
  const profileMatch = path.match(/\/(?:u|@)([^/]+)/)
  if (profileMatch?.[1]) {
    let handle = profileMatch[1].replace(/^@/, '')
    try {
      handle = decodeURIComponent(handle)
    }
    catch {
      // keep raw handle
    }
    return `Profile @${handle}`
  }

  if (path.includes('/music/feed'))
    return 'Community Feed'

  if (path.includes('/music/chats'))
    return 'Chats'

  if (path.includes('/music/rooms'))
    return 'Listening Rooms'

  if (path.includes('/music/search'))
    return 'Searching Music'

  if (path.includes('/music/library'))
    return 'Library'

  if (path.includes('/music/settings'))
    return 'Settings'

  if (path.includes('/music'))
    return 'Music Home'

  return 'laylaa.xyz'
}

presence.on('UpdateData', async () => {
  const data = readLaylaPresence()

  if (!data || !data.title) {
    const presenceData: PresenceData = {
      type: ActivityType.Listening,
      details: 'Browsing Layla',
      state: getBrowsingState(document.location.pathname || '/'),
      largeImageKey: LAYLA_LOGO,
      largeImageText: 'Layla Music',
      buttons: [
        {
          label: 'Open Layla',
          url: 'https://laylaa.xyz/music',
        },
      ],
    }
    presence.setActivity(presenceData)
    return
  }

  const presenceData: PresenceData = {
    type: ActivityType.Listening,
    details: data.title.slice(0, 128),
    state: (data.artist || 'Layla Music').slice(0, 128),
    largeImageKey: data.cover && data.cover.startsWith('https://')
      ? data.cover
      : LAYLA_LOGO,
    largeImageText: 'Layla Music',
  }

  if (data.playing && !data.paused) {
    presenceData.smallImageKey = Assets.Play
    presenceData.smallImageText = 'Playing'

    const duration = Math.max(0, Number(data.duration || 0))
    if (duration > 0) {
      const updatedAt = Number(data.updatedAt || Date.now())
      const elapsed = Math.max(0, Date.now() - updatedAt)
      const currentPos = Math.min(duration, Math.max(0, Number(data.position || 0) + elapsed))
      const now = Date.now()
      presenceData.startTimestamp = Math.floor(now - currentPos)
      presenceData.endTimestamp = Math.floor(now + (duration - currentPos))
    }
  }
  else {
    presenceData.smallImageKey = Assets.Pause
    presenceData.smallImageText = 'Paused'
  }

  const buttonUrl = data.uri && data.uri.startsWith('https://')
    ? data.uri
    : 'https://laylaa.xyz/music'
  presenceData.buttons = [
    {
      label: 'Listen on Layla',
      url: buttonUrl,
    },
  ]

  presence.setActivity(presenceData)
})
