const presence = new Presence({
  clientId: '1448472833385828432',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

const ASSETS = 'https://raw.githubusercontent.com/DJKieranl29/Presences/premid-assets/kl29'

enum ActivityAssets {
  Logo = 'https://raw.githubusercontent.com/DJKieranl29/Presences/premid-assets/kl29/logo.png',
}

interface PageInfo {
  details: string
  state?: string
  image?: string
  button?: { label: string, url: string }
}

interface Site {
  name: string
  logo: string
  getPage: () => PageInfo
}

function getText(selector: string): string {
  return document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

function getMeta(property: string): string {
  return document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`)?.content ?? ''
}

function isShown(selector: string): boolean {
  const element = document.querySelector<HTMLElement>(selector)
  return !!element
    && element.getClientRects().length > 0
    && !element.closest('.hidden, [aria-hidden="true"]')
}

function getImage(selector: string): string | undefined {
  const src = document.querySelector<HTMLImageElement>(selector)?.src
  return src?.startsWith('https://')
    ? src
    : undefined
}

function getSection(sections: Record<string, string>): string | undefined {
  let current: string | undefined
  for (const [id, label] of Object.entries(sections)) {
    const rect = document.getElementById(id)?.getBoundingClientRect()
    if (rect && rect.top <= window.innerHeight * 0.35 && rect.bottom > 0)
      current = label
  }
  return current
}

function toTitle(value: string): string {
  return value.replace(/[-_]+/g, ' ').replace(/\.\w+$/, '').replace(/\b\w/g, c => c.toUpperCase())
}

function getKl29Page(): PageInfo {
  if (isShown('#project-detail-title')) {
    const link = document.querySelector<HTMLAnchorElement>('#project-detail-actions a[href^="https://"]')
    const status = getText('#pd-status')
    return {
      details: 'Viewing a project',
      state: [
        getText('#project-detail-title'),
        status,
      ].filter(Boolean).join(' | '),
      image: getImage('#project-detail-logo img, img#project-detail-logo'),
      button: link
        ? { label: 'View Project', url: link.href }
        : undefined,
    }
  }
  return {
    details: getSection({
      hero: 'Viewing the homepage',
      stack: 'Looking at the tools used',
      process: 'Reading how projects work',
      projects: 'Browsing projects',
      pricing: 'Checking pricing',
      faq: 'Reading the FAQ',
      contact: 'Getting in touch',
    }) ?? 'Viewing the homepage',
  }
}

function getPortalPage(): PageInfo {
  const [segment] = document.location.pathname.split('/').filter(Boolean)
  if (!segment || segment === 'login')
    return { details: 'Signing in' }
  if (segment === 'privacy' || segment === 'terms') {
    return {
      details: 'Reading the legal notices',
      state: toTitle(segment),
    }
  }
  return {
    details: 'Using the volunteer portal',
    state: toTitle(segment),
  }
}

function getTffPage(): PageInfo {
  const { hostname, pathname } = document.location
  if (hostname.startsWith('map.') || pathname.includes('network-map'))
    return { details: 'Viewing the network map' }
  if (hostname.startsWith('signals.'))
    return { details: 'Viewing the signalling system', state: document.title }
  if (hostname.startsWith('scr.'))
    return { details: 'Browsing SCR resources', state: document.title }
  if (pathname.includes('plan'))
    return { details: 'Planning a journey' }

  const section = getSection({
    top: 'Viewing the homepage',
    features: 'Looking at trains, stations and builds',
    fleet: 'Browsing the fleet',
    join: 'Finding out how to join',
    updates: 'Reading travel updates',
    map: 'Exploring the network map',
    network: 'Exploring the brands',
    team: 'Meeting the team',
    careers: 'Viewing open roles',
    roblox: 'Checking community shifts',
    faq: 'Reading the FAQ',
  }) ?? 'Viewing the homepage'

  let state: string | undefined
  if (section === 'Reading travel updates') {
    state = getText('#updatesList > :first-child').slice(0, 120) || undefined
  }
  else if (section === 'Viewing open roles') {
    const roles = document.querySelectorAll('#rolesList > *').length
    state = roles
      ? `${roles} role${roles === 1
        ? ''
        : 's'} available`
      : undefined
  }
  return { details: section, state }
}

function getUktbPage(): PageInfo {
  const section = getSection({
    preview: 'Trying the live board',
    order: 'Choosing a board',
    support: 'Reading setup and support',
    faq: 'Reading the FAQ',
    about: 'Meeting the team',
    community: 'Joining the community',
    contact: 'Getting in touch',
  }) ?? 'Viewing the homepage'

  if (section === 'Trying the live board') {
    const time = getText('#try .port-svc--lead .port-svc__time')
    const destination = getText('#try .port-svc--lead .port-svc__dest')
    return {
      details: section,
      state: time && destination
        ? `Next: ${time} to ${destination}`
        : undefined,
    }
  }
  return { details: section }
}

function getShopPage(): PageInfo {
  const { pathname, search, href } = document.location
  if (pathname.startsWith('/products/')) {
    const amount = getMeta('og:price:amount') || getMeta('product:price:amount')
    const currency = getMeta('og:price:currency') || getMeta('product:price:currency')
    const price = amount
      ? ` | ${currency === 'GBP' || !currency
        ? '£'
        : `${currency} `}${amount}`
      : ''
    return {
      details: 'Viewing a product',
      state: `${getMeta('og:title') || getText('h1')}${price}`,
      image: getMeta('og:image:secure_url') || getMeta('og:image') || undefined,
      button: { label: 'View Product', url: href },
    }
  }
  if (pathname.startsWith('/collections/'))
    return { details: 'Browsing a collection', state: getText('h1') || undefined }
  if (pathname.startsWith('/cart')) {
    const count = getText('.cart-count-bubble span[aria-hidden="true"]') || '0'
    return { details: 'Viewing their cart', state: `${count} item${count === '1'
      ? ''
      : 's'}` }
  }
  if (pathname.startsWith('/search'))
    return { details: 'Searching the shop', state: new URLSearchParams(search).get('q') ?? undefined }
  if (pathname.startsWith('/checkouts') || pathname.includes('/checkout'))
    return { details: 'Checking out' }
  if (pathname.startsWith('/pages/') || pathname.startsWith('/policies/'))
    return { details: 'Reading a page', state: getText('h1') || undefined }
  return { details: 'Browsing the shop' }
}

function getOmsPage(): PageInfo {
  if (isShown('#foodProductModalTitle')) {
    return {
      details: 'Viewing a menu item',
      state: [
        getText('#foodProductModalTitle'),
        getText('#foodProductModalPrice'),
      ].filter(Boolean).join(' | '),
      image: getImage('#foodProductModalImg'),
    }
  }
  if (/menu/.test(document.location.pathname))
    return { details: 'Browsing the menu' }

  const isOpen = document.querySelector('#statusBanner')?.classList.contains('is-open')
  const openingState = isOpen
    ? 'Open now'
    : getText('#nextOpenText') || undefined
  const section = getSection({
    hero: 'Viewing the homepage',
    about: 'Reading about the shop',
    menu: 'Looking at the menu',
    events: 'Checking upcoming events',
    times: 'Checking opening times',
    order: 'Getting ready to order',
    reviews: 'Reading customer reviews',
    socials: 'Viewing social links',
    contact: 'Getting in touch',
  }) ?? 'Viewing the homepage'
  return {
    details: section,
    state: section === 'Checking opening times' || section === 'Viewing the homepage'
      ? openingState
      : undefined,
  }
}

function getFrameSocialsPage(): PageInfo {
  if (isShown('#lbBody'))
    return { details: 'Viewing a piece of work' }
  return {
    details: getSection({
      top: 'Viewing the homepage',
      work: 'Browsing case studies',
      services: 'Looking at services',
      reviews: 'Reading client reviews',
      contact: 'Making an enquiry',
    }) ?? 'Viewing the homepage',
  }
}

function getArtsianPage(): PageInfo {
  if (document.location.pathname.includes('projects'))
    return { details: 'Browsing projects', state: getText('h1') || undefined }
  return {
    details: getSection({
      hero: 'Viewing the homepage',
      about: 'Reading about Siân',
      services: 'Looking at murals and window art',
      featured: 'Viewing the St Athan murals',
      work: 'Browsing selected work',
      contact: 'Discussing a project',
      reviews: 'Reading reviews',
      teaching: 'Looking at teaching and ceramics',
      socials: 'Viewing social links',
    }) ?? 'Viewing the homepage',
  }
}

const kl29: Site = { name: 'Kieranl29 Productions', logo: ActivityAssets.Logo, getPage: getKl29Page }
const uktb: Site = { name: 'UK Transport Boards', logo: `${ASSETS}/uktb.png`, getPage: getUktbPage }
const uktbShop: Site = { name: 'UK Transport Boards Shop', logo: `${ASSETS}/uktb.png`, getPage: getShopPage }

const sites: Record<string, Site> = {
  'kl29.co.uk': kl29,
  'kieranl29productions.co.uk': kl29,
  'portal.kl29.co.uk': { name: 'SWAM Portal', logo: `${ASSETS}/swam.png`, getPage: getPortalPage },
  'portaldev.kl29.co.uk': { name: 'SWAM Portal (Dev Build)', logo: `${ASSETS}/swam.png`, getPage: getPortalPage },
  'tff.wales': { name: 'Transport for Flamingo', logo: `${ASSETS}/tff.png`, getPage: getTffPage },
  'uktransportboards.com': uktb,
  'uktransportboards.co.uk': uktb,
  'shop.uktransportboards.com': uktbShop,
  'shop.uktransportboards.co.uk': uktbShop,
  'onemoreslice.co.uk': { name: 'One More Slice', logo: `${ASSETS}/oms.png`, getPage: getOmsPage },
  'framesocials.com': { name: 'Frame Socials', logo: `${ASSETS}/framesocials.png`, getPage: getFrameSocialsPage },
  'artsian.wales': { name: 'ArtSiân', logo: `${ASSETS}/artsian.png`, getPage: getArtsianPage },
}

function getSite(hostname: string): Site {
  const host = hostname.replace(/^www\./, '')
  if (sites[host])
    return sites[host]
  const match = Object.keys(sites).find(domain => host.endsWith(`.${domain}`))
  if (match && match !== 'kl29.co.uk')
    return sites[match]!
  return {
    name: 'Kieranl29 Productions',
    logo: ActivityAssets.Logo,
    getPage: () => ({ details: `Browsing ${host}`, state: document.title || undefined }),
  }
}

presence.on('UpdateData', async () => {
  const [showPage, showButtons] = await Promise.all([
    presence.getSetting<boolean>('showPage'),
    presence.getSetting<boolean>('showButtons'),
  ])
  const site = getSite(document.location.hostname)
  const page = site.getPage()

  const presenceData: PresenceData = {
    name: site.name,
    largeImageKey: site.logo,
    details: site.name,
    startTimestamp: browsingTimestamp,
  }

  if (site.logo !== ActivityAssets.Logo) {
    presenceData.smallImageKey = ActivityAssets.Logo
    presenceData.smallImageText = 'Built by Kieranl29 Productions'
  }

  if (showPage) {
    presenceData.details = page.details
    if (page.state)
      presenceData.state = page.state
    if (page.image)
      presenceData.largeImageKey = page.image
    if (showButtons && page.button)
      presenceData.buttons = [page.button]
  }

  presence.setActivity(presenceData)
})
