const presence = new Presence({
  clientId: '1550909471180726362',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/F/Fumoshare/assets/logo.png',
}

function cleanTitle(title: string): string {
  return title
    .replace(/\s*\|\s*Fumoshare\s*$/i, '')
    .replace(/\s*-\s*Fumoshare\s*$/i, '')
    .trim()
}

presence.on('UpdateData', async () => {
  const [privacy, elapsedTime, buttonsSetting] = await Promise.all([
    presence.getSetting<boolean>('privacy').catch(() => false),
    presence.getSetting<boolean>('elapsedTime').catch(() => true),
    presence.getSetting<boolean>('buttons').catch(() => true),
  ])

  const showButtons = buttonsSetting !== false
  const { pathname, search, href } = document.location
  const searchParams = new URLSearchParams(search)

  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
  }

  if (elapsedTime) {
    presenceData.startTimestamp = browsingTimestamp
  }

  // Route: Homepage
  if (pathname === '/' || pathname === '') {
    presenceData.details = 'Browsing Community Feed'
    presenceData.state = 'Exploring Fumoshare'
    if (showButtons) {
      presenceData.buttons = [{ label: 'Explore Feed', url: 'https://fumoshare.com/feed' }]
    }
  }
  // Route: Feed
  else if (pathname.startsWith('/feed')) {
    const tab = searchParams.get('tab')
    presenceData.details = 'Browsing Feed'

    if (tab === 'challenge') {
      presenceData.state = 'Viewing Weekly Challenge'
    }
    else if (tab === 'top') {
      presenceData.state = 'Viewing Top Posts'
    }
    else if (tab === 'following') {
      presenceData.state = 'Viewing Following'
    }
    else {
      presenceData.state = 'Viewing Recent Posts'
    }

    if (showButtons) {
      presenceData.buttons = [{ label: 'Open Feed', url: href }]
    }
  }
  // Route: Single Post
  else if (pathname.startsWith('/post/')) {
    const authorEl = document.querySelector('a[href^="/profile/"] span, a[href^="/profile/"]')
    const authorName = authorEl?.textContent?.trim().replace(/^@/, '')

    if (privacy) {
      presenceData.details = 'Viewing a Post'
      presenceData.state = 'Browsing photo'
    }
    else {
      presenceData.details = authorName ? `Viewing post by @${authorName}` : 'Viewing a Post'
      const title = cleanTitle(document.title)
      presenceData.state = title && title !== 'Fumoshare' ? title.slice(0, 128) : 'Admiring a Fumo'
    }

    if (showButtons) {
      presenceData.buttons = [{ label: 'View Post', url: href }]
    }
  }
  // Route: FumoDex
  else if (pathname === '/fumodex') {
    const searchParam = searchParams.get('q') || searchParams.get('search')
    const searchInput = document.querySelector<HTMLInputElement>(
      'input[type="search"], input[name="q"]',
    )
    const query = privacy ? undefined : searchParam || searchInput?.value

    presenceData.details = 'Browsing FumoDex'
    presenceData.state = query ? `Searching: "${query}"` : 'Plushie Catalog'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Browse FumoDex', url: 'https://fumoshare.com/fumodex' }]
    }
  }
  else if (pathname === '/fumodex/leaderboard') {
    presenceData.details = 'Viewing Leaderboard'
    presenceData.state = 'Top Fumo Collectors'

    if (showButtons) {
      presenceData.buttons = [{ label: 'View Leaderboard', url: href }]
    }
  }
  else if (pathname.startsWith('/fumodex/')) {
    const heading = document.querySelector('h1')?.textContent?.trim()
    const pageTitle = cleanTitle(document.title)
    const fumoName = heading || pageTitle

    presenceData.details = 'Viewing FumoDex'
    presenceData.state
      = fumoName && fumoName !== 'FumoDex' ? fumoName.slice(0, 128) : 'Plushie Details'

    if (showButtons) {
      presenceData.buttons = [
        { label: 'View Fumo', url: href },
        { label: 'FumoDex Catalog', url: 'https://fumoshare.com/fumodex' },
      ]
    }
  }
  // Route: Preorders Radar
  else if (pathname.startsWith('/radar')) {
    presenceData.details = 'Checking Preorders Radar'
    presenceData.state = 'Gift Fumo Releases & Batches'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Check Preorders', url: 'https://fumoshare.com/radar' }]
    }
  }
  // Route: Global Sighting Map
  else if (pathname.startsWith('/map')) {
    presenceData.details = 'Exploring Global Map'
    presenceData.state = 'Fumo sightings worldwide'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Explore Map', url: 'https://fumoshare.com/map' }]
    }
  }
  // Route: Articles
  else if (pathname === '/articles') {
    presenceData.details = 'Reading Articles'
    presenceData.state = 'News & Community Guides'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Read Articles', url: 'https://fumoshare.com/articles' }]
    }
  }
  else if (pathname.startsWith('/articles/')) {
    const articleTitle
      = document.querySelector('h1')?.textContent?.trim() || cleanTitle(document.title)
    presenceData.details = 'Reading an Article'
    presenceData.state = articleTitle ? articleTitle.slice(0, 128) : 'Community Article'

    if (showButtons) {
      presenceData.buttons = [
        { label: 'Read Article', url: href },
        { label: 'All Articles', url: 'https://fumoshare.com/articles' },
      ]
    }
  }
  // Route: User Profile
  else if (pathname.startsWith('/profile/') || pathname.startsWith('/user/')) {
    const userSlug = pathname.split('/')[2]
    const displayName = document.querySelector('h1')?.textContent?.trim()
    const username = displayName || (userSlug ? `@${userSlug}` : undefined)

    presenceData.details = 'Viewing Profile'
    presenceData.state = privacy
      ? 'Collector Profile'
      : username
        ? `${username}'s Collection`
        : 'Collector Profile'

    if (showButtons) {
      presenceData.buttons = [{ label: 'View Profile', url: href }]
    }
  }
  // Route: FumoMaker
  else if (pathname.startsWith('/fumomaker')) {
    presenceData.details = 'Creating a Fumo'
    presenceData.state = 'Designing in FumoMaker'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Try FumoMaker', url: 'https://fumoshare.com/fumomaker' }]
    }
  }
  // Route: FumoSnap
  else if (pathname.startsWith('/fumosnap')) {
    presenceData.details = 'Photo Studio'
    presenceData.state = 'Editing with FumoSnap'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Open FumoSnap', url: 'https://fumoshare.com/fumosnap' }]
    }
  }
  // Route: Fumuseum
  else if (pathname.startsWith('/museum')) {
    presenceData.details = 'Visiting the Fumuseum'
    presenceData.state = pathname.startsWith('/museum/challenges')
      ? 'Museum Challenges'
      : 'Browsing Museum Wings'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Visit the Museum', url: 'https://fumoshare.com/museum' }]
    }
  }
  // Route: FumoCards
  else if (pathname.startsWith('/fumocards')) {
    presenceData.details = 'Browsing FumoCards'
    presenceData.state = 'Collecting & Trading'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Open FumoCards', url: href }]
    }
  }
  // Route: Calendar
  else if (pathname.startsWith('/calendar')) {
    presenceData.details = 'Viewing Calendar'
    presenceData.state = 'Preorders & Releases'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Open Calendar', url: href }]
    }
  }
  // Route: Notifications
  else if (pathname.startsWith('/notifications')) {
    presenceData.details = 'Checking Notifications'
  }
  // Route: Upload
  else if (pathname.startsWith('/upload')) {
    presenceData.details = 'Uploading a Photo'
  }
  // Route: Saved Posts
  else if (pathname.startsWith('/saved')) {
    presenceData.details = 'Viewing Saved Posts'
  }
  // Route: Fumo Rooms
  else if (pathname.startsWith('/rooms')) {
    presenceData.details = 'Exploring Fumo Rooms'
    presenceData.state = 'Themed Photo Rooms'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Open Rooms', url: 'https://fumoshare.com/rooms' }]
    }
  }
  // Route: Village
  else if (pathname.startsWith('/village')) {
    presenceData.details = 'Visiting the Village'
    presenceData.state = 'Fumo Village Game'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Open Village', url: 'https://fumoshare.com/village' }]
    }
  }
  // Route: Guidelines
  else if (pathname.startsWith('/guidelines')) {
    presenceData.details = 'Reading Guidelines'
    presenceData.state = 'Community Tips & Etiquette'
  }
  // Route: Publishing
  else if (pathname.startsWith('/publishing')) {
    presenceData.details = 'Reading Publishing Info'
    presenceData.state = 'How Publishing Works'
  }
  // Route: Privacy Policy
  else if (pathname.startsWith('/privacy')) {
    presenceData.details = 'Reading Privacy Policy'
    presenceData.state = 'Data & Cookies'
  }
  // Route: Terms of Service
  else if (pathname.startsWith('/terms')) {
    presenceData.details = 'Reading Terms of Service'
    presenceData.state = 'Usage Rules'
  }
  // Route: Credits
  else if (pathname.startsWith('/credits')) {
    presenceData.details = 'Viewing Credits'
  }
  // Route: Chat
  else if (pathname.startsWith('/chat')) {
    presenceData.details = 'Chatting on Fumoshare'

    if (pathname.startsWith('/chat/')) {
      const chatPartner = pathname.split('/')[2]
      presenceData.state
        = privacy || !chatPartner ? 'In a Private Conversation' : `Chatting with @${chatPartner}`
    }
    else {
      presenceData.state = 'Browsing Conversations'
    }
  }
  // Route: Tier Lists
  else if (pathname.startsWith('/tierlist')) {
    if (pathname === '/tierlist/new') {
      presenceData.details = 'Creating a Tier List'
      presenceData.state = 'Ranking Fumos'
    }
    else if (pathname.startsWith('/tierlist/')) {
      const tierListTitle = cleanTitle(document.title)
      presenceData.details = 'Viewing a Tier List'
      presenceData.state
        = tierListTitle && tierListTitle !== 'Fumoshare'
          ? tierListTitle.slice(0, 128)
          : 'Community Rankings'

      if (showButtons) {
        presenceData.buttons = [{ label: 'View Tier List', url: href }]
      }
    }
    else {
      presenceData.details = 'Browsing Tier Lists'
      presenceData.state = 'Community Rankings'

      if (showButtons) {
        presenceData.buttons = [
          { label: 'Browse Tier Lists', url: 'https://fumoshare.com/tierlist' },
        ]
      }
    }
  }
  // Route: Admin Panel (no page details shown)
  else if (pathname.startsWith('/admin')) {
    presenceData.details = 'In the Admin Panel'
    presenceData.state = 'Working Behind the Scenes'
  }
  // Route: Login
  else if (pathname.startsWith('/login')) {
    presenceData.details = 'Logging In'
    presenceData.state = 'Signing in to Fumoshare'
  }
  // Route: Onboarding
  else if (pathname.startsWith('/onboarding')) {
    presenceData.details = 'Setting Up Account'
    presenceData.state = 'Choosing a Username'
  }
  // Route: Account Linking
  else if (pathname.startsWith('/link-account')) {
    presenceData.details = 'Linking Discord Account'
    presenceData.state = 'Connecting Accounts'
  }
  // Route: App Install
  else if (pathname.startsWith('/install')) {
    presenceData.details = 'Getting the App'
    presenceData.state = 'Android & iOS Downloads'

    if (showButtons) {
      presenceData.buttons = [{ label: 'Get the App', url: 'https://fumoshare.com/install' }]
    }
  }
  // Route: Maintenance
  else if (pathname.startsWith('/maintenance')) {
    presenceData.details = 'Site Under Maintenance'
    presenceData.state = 'Checking Back Soon'
  }
  // Fallback
  else {
    const pageTitle = cleanTitle(document.title)
    presenceData.details = 'Browsing Fumoshare'
    presenceData.state
      = pageTitle && pageTitle !== 'Fumoshare' ? pageTitle.slice(0, 128) : 'Fumo Plushie Community'
  }

  presence.setActivity(presenceData)
})
