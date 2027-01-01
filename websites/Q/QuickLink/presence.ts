import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1565374807158169760',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)
const quickLinkLogo = 'https://raw.githubusercontent.com/deepdeyiitgn/Premid-Activities/codex/quicklink-route-aware-presence/websites/Q/QuickLink/assets/logo.jpg'
const quickLinkUrl = 'https://qlynk.vercel.app'
const instagramUrl = 'https://www.instagram.com/deepdey.official/'

presence.on('UpdateData', async () => {
  const path = document.location.pathname.replace(/\/+$/, '') || '/'
  const [privacyMode, showButtons] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('buttons'),
  ])

  let page: {
    details: string
    state: string
    reading: boolean
    privatePage: boolean
  } = {
    details: 'Exploring QuickLink',
    state: 'Home',
    reading: false,
    privatePage: false,
  }

  if (path === '/') {
    page = {
      details: 'Exploring QuickLink',
      state: 'Home',
      reading: false,
      privatePage: false,
    }
  }
  else if (path === '/about') {
    page = {
      details: 'Learning about QuickLink',
      state: 'About QuickLink',
      reading: true,
      privatePage: false,
    }
  }
  else if (path === '/about-deep') {
    page = {
      details: 'Learning about QuickLink',
      state: 'About the creator',
      reading: true,
      privatePage: false,
    }
  }
  else if (path === '/pricing') {
    page = {
      details: 'Exploring QuickLink',
      state: 'Plans and pricing',
      reading: false,
      privatePage: false,
    }
  }
  else if (path === '/tools/shorten') {
    page = {
      details: 'Creating a short link',
      state: 'URL Shortener',
      reading: false,
      privatePage: false,
    }
  }
  else if (path === '/tools/qr-generator') {
    page = {
      details: 'Creating a QR code',
      state: 'QR Generator',
      reading: false,
      privatePage: false,
    }
  }
  else if (path === '/tools/qr-scanner' || path.startsWith('/tools/qr-scanner/')) {
    page = {
      details: 'Scanning a QR code',
      state: 'QR Scanner',
      reading: false,
      privatePage: false,
    }
  }
  else if (path === '/tools/pdf' || path.startsWith('/tools/pdf/')) {
    page = {
      details: 'Using QuickLink tools',
      state: 'PDF tools',
      reading: false,
      privatePage: false,
    }
  }
  else if (path === '/tools' || path.startsWith('/tools/')) {
    page = {
      details: 'Exploring QuickLink tools',
      state: 'Tools',
      reading: false,
      privatePage: false,
    }
  }
  else if (path === '/blog' || path.startsWith('/blog/')) {
    page = {
      details: 'Reading QuickLink updates',
      state: path === '/blog'
        ? 'Blog'
        : 'Blog post',
      reading: true,
      privatePage: false,
    }
  }
  else if (path === '/community' || path === '/community/feed') {
    page = {
      details: 'Exploring the community',
      state: 'Community feed',
      reading: false,
      privatePage: false,
    }
  }
  else if (path.startsWith('/community/post/')) {
    page = {
      details: 'Exploring the community',
      state: 'Viewing a post',
      reading: true,
      privatePage: false,
    }
  }
  else if (path === '/status') {
    page = {
      details: 'Checking QuickLink status',
      state: 'Service status',
      reading: false,
      privatePage: false,
    }
  }
  else if (path.startsWith('/status/incidents/')) {
    page = {
      details: 'Checking QuickLink status',
      state: 'Incident history',
      reading: true,
      privatePage: false,
    }
  }
  else if (path.startsWith('/status/maintenance/')) {
    page = {
      details: 'Checking QuickLink status',
      state: 'Maintenance history',
      reading: true,
      privatePage: false,
    }
  }
  else if (path === '/status/incidents' || path === '/status/maintenance') {
    page = {
      details: 'Checking QuickLink status',
      state: 'Status history',
      reading: true,
      privatePage: false,
    }
  }
  else if (path === '/docs' || path === '/documentation' || path.startsWith('/documentation/')) {
    page = {
      details: 'Learning about QuickLink',
      state: 'Documentation',
      reading: true,
      privatePage: false,
    }
  }
  else if (path === '/contact') {
    page = {
      details: 'Exploring QuickLink',
      state: 'Contact',
      reading: false,
      privatePage: false,
    }
  }
  else if (path === '/changelog') {
    page = {
      details: 'Reading QuickLink updates',
      state: 'Changelog',
      reading: true,
      privatePage: false,
    }
  }
  else if (path === '/sitemap') {
    page = {
      details: 'Exploring QuickLink',
      state: 'Sitemap',
      reading: false,
      privatePage: false,
    }
  }
  else if (
    path === '/legal'
    || path.startsWith('/legal/')
    || [
      '/terms',
      '/privacy',
      '/refund',
      '/cookies',
      '/copyright',
      '/dmca',
      '/security',
      '/cancellation',
    ].includes(path)
  ) {
    page = {
      details: 'Learning about QuickLink',
      state: 'Legal information',
      reading: true,
      privatePage: false,
    }
  }
  else if (path.startsWith('/u/')) {
    page = {
      details: 'Exploring QuickLink profiles',
      state: 'Viewing a public profile',
      reading: false,
      privatePage: false,
    }
  }
  else if (path.startsWith('/referrals/')) {
    page = {
      details: 'Exploring QuickLink',
      state: 'Referral information',
      reading: false,
      privatePage: false,
    }
  }
  else if (
    path.startsWith('/dashboard')
    || path.startsWith('/admin')
    || path.startsWith('/community/create')
    || path === '/checkout'
  ) {
    page = {
      details: 'Using QuickLink',
      state: 'Dashboard',
      reading: false,
      privatePage: true,
    }
  }
  else if (
    [
      '/login',
      '/signup',
      '/recover',
      '/redeem',
      '/reedem',
    ].includes(path)
    || path.startsWith('/dashboard/')
  ) {
    page = {
      details: 'Using QuickLink',
      state: 'Account page',
      reading: false,
      privatePage: true,
    }
  }
  else if (path === '/open') {
    page = {
      details: 'Opening a QuickLink',
      state: 'Preparing a destination',
      reading: false,
      privatePage: false,
    }
  }
  else {
    page = {
      details: 'Opening a QuickLink',
      state: 'Checking a short link',
      reading: false,
      privatePage: false,
    }
  }

  const presenceData: PresenceData = {
    name: 'QuickLink',
    largeImageKey: quickLinkLogo,
    details: privacyMode ? 'Browsing QuickLink' : page.details,
    startTimestamp: browsingTimestamp,
  }

  if (!privacyMode) {
    presenceData.state = page.state
    presenceData.smallImageKey = page.reading ? Assets.Reading : Assets.Viewing
    presenceData.smallImageText = page.reading ? 'Reading' : 'Browsing'

    if (showButtons && !page.privatePage) {
      presenceData.buttons = [
        {
          label: 'QuickLink',
          url: quickLinkUrl,
        },
        {
          label: 'Instagram',
          url: instagramUrl,
        },
      ]
    }
  }

  if (presenceData.details)
    presence.setActivity(presenceData)
  else
    presence.clearActivity()
})
