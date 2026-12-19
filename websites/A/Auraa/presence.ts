import { ActivityType, Assets } from 'premid'

const presence = new Presence({
  clientId: '1583785826620276768',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://images.weserv.nl/?url=auraa.lol/icon.svg&w=512&h=512&fit=contain&output=png&filename=logo.png',
}

const reservedPaths = new Set([
  'admin',
  'api',
  'cgu',
  'cgv',
  'classement',
  'confidentialite',
  'connexion',
  'edit',
  'explorer',
  'login',
  'mentions-legales',
  'modeles',
  'polices',
  'premium',
  'recover',
  'register',
  'soutiens',
  'staff',
  'telecharger',
])

const staticFiles = new Set([
  'apple-icon.png',
  'favicon.ico',
  'icon.svg',
  'robots.txt',
  'sitemap.xml',
])

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  }
  catch {
    return segment
  }
}

function profileDisplayName(): string | null {
  return document.querySelector('h1.name')?.textContent?.trim()
    || document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content?.trim()
    || null
}

function templateName(): string | null {
  return document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content?.trim() || null
}

function profileAvatar(): string | null {
  return document.querySelector<HTMLImageElement>('img.avatar')?.src || null
}

presence.on('UpdateData', async () => {
  const [privacy, showTimestamps, showButtons] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('timestamps'),
    presence.getSetting<boolean>('buttons'),
  ])
  const { origin, pathname } = document.location
  const segments = pathname.split('/').filter(Boolean)
  const firstSegment = segments[0]
    ? decodeSegment(segments[0])
    : ''
  const firstPath = firstSegment.toLowerCase()
  const isProfile = segments.length === 1
    && firstSegment !== ''
    && !reservedPaths.has(firstPath)
    && !staticFiles.has(firstPath)

  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
    details: 'Browsing Auraa',
  }

  if (pathname === '/edit' || pathname.startsWith('/edit/')) {
    presenceData.details = 'Customizing a profile'
    presenceData.smallImageKey = Assets.Writing
    presenceData.smallImageText = 'Editing on Auraa'
  }
  else if (firstPath === 'explorer') {
    presenceData.details = 'Exploring community profiles'
    presenceData.smallImageKey = Assets.Search
    presenceData.smallImageText = 'Explorer'
  }
  else if (firstPath === 'modeles' && segments.length > 1) {
    presenceData.details = 'Viewing a template'
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = 'Templates'
    if (!privacy) {
      const name = templateName()
      if (name)
        presenceData.state = name.slice(0, 128)
      if (showButtons) {
        presenceData.buttons = [
          { label: 'View Template', url: `${origin}${pathname}` },
        ]
      }
    }
  }
  else if (firstPath === 'modeles') {
    presenceData.details = 'Browsing templates'
    presenceData.state = 'Community profile styles'
  }
  else if (firstPath === 'classement') {
    presenceData.details = 'Viewing the leaderboard'
    presenceData.state = 'Most viewed profiles'
  }
  else if (firstPath === 'soutiens') {
    presenceData.details = 'Viewing supporters'
  }
  else if (firstPath === 'premium') {
    presenceData.details = 'Viewing Premium plans'
  }
  else if (firstPath === 'login' || firstPath === 'register' || firstPath === 'recover' || firstPath === 'connexion') {
    presenceData.details = 'Accessing their account'
  }
  else if (isProfile) {
    presenceData.details = 'Viewing a profile'
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = 'Public profile'
    if (!privacy) {
      const displayName = profileDisplayName()
      presenceData.state = (displayName ?? `@${firstSegment}`).slice(0, 128)
      const avatar = profileAvatar()
      if (avatar)
        presenceData.largeImageKey = avatar
      if (showButtons) {
        presenceData.buttons = [
          { label: 'View Profile', url: `${origin}${pathname}` },
        ]
      }
    }
  }
  else if (pathname === '/') {
    presenceData.state = 'Customizable link-in-bio profiles'
  }

  if (!showTimestamps)
    delete presenceData.startTimestamp

  presence.setActivity(presenceData)
})
