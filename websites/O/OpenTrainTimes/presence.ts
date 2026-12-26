import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1448472833385828432',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://raw.githubusercontent.com/DJKieranl29/Presences/premid-assets/ott/logo.png',
}

interface PageInfo {
  details: string
  state?: string
  smallImageKey?: string
  smallImageText?: string
  button?: { label: string, url: string }
}

// Share only the page's route, never its query string or fragment
function getPageUrl(): string {
  return `${document.location.origin}${document.location.pathname}`
}

function getText(selector: string): string {
  return document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

function formatDate(date?: string, time?: string): string | undefined {
  if (!date) {
    return time
      ? `from ${time}`
      : undefined
  }
  const parsed = new Date(`${date}T00:00:00`)
  if (Number.isNaN(parsed.getTime()))
    return undefined
  const day = parsed.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  return time
    ? `${day} from ${time}`
    : day
}

function getTrainsOnMap(): number {
  const headcodes = new Set<string>()
  for (const berth of document.querySelectorAll('#descrs text')) {
    const value = berth.textContent?.trim() ?? ''
    if (/^\d[A-Z]\d{2}$/.test(value))
      headcodes.add(value)
  }
  return headcodes.size
}

function getMapPage(showTrainCount: boolean): PageInfo {
  const heading = getText('h1')
  const split = heading.indexOf(': ')
  const route = split > -1
    ? heading.slice(0, split)
    : ''
  const area = split > -1
    ? heading.slice(split + 2)
    : heading || document.title.replace(/^OpenTrainTimes: Live map of /, '')
  const status = getText('#track-map-heading')

  let state: string | undefined = route || undefined
  if (status && status !== 'Connected') {
    state = status
  }
  else if (showTrainCount) {
    const count = getTrainsOnMap()
    state = [route, `${count} ${count === 1
      ? 'train'
      : 'trains'} on the map`].filter(Boolean).join(' · ')
  }

  return {
    details: `Watching ${area}`,
    state,
    smallImageKey: Assets.Live,
    smallImageText: 'Live track diagram',
    button: {
      label: 'View Map',
      url: getPageUrl(),
    },
  }
}

function getLocationPage(path: string[]): PageInfo {
  const station = getText('h1').replace(/^Services at /, '')
  const services = new Set(
    [
      ...document.querySelectorAll<HTMLAnchorElement>('table a[href^="/schedule/"]'),
    ].map(a => a.getAttribute('href')),
  ).size
  const when = formatDate(path[2], path[3])

  if (!station) {
    return { details: 'Searching for trains', smallImageKey: Assets.Search }
  }

  return {
    details: `Viewing trains at ${station}`,
    state: [
      when,
      services
        ? `${services} ${services === 1
          ? 'service'
          : 'services'}`
        : 'No services',
    ].filter(Boolean).join(' · '),
    smallImageKey: Assets.Viewing,
    smallImageText: path[1]?.toUpperCase(),
    button: {
      label: 'View Trains',
      url: getPageUrl(),
    },
  }
}

interface TrainHeading {
  headcode: string
  time: string
  origin: string
  destination: string
  operator?: string
}

// Splits a heading such as "2Y04 0908 Caerphilly - Cardiff Central (AW)"
function parseTrainHeading(heading: string): TrainHeading | undefined {
  let rest = heading
  let operator: string | undefined
  const operatorStart = rest.lastIndexOf(' (')
  if (rest.endsWith(')') && operatorStart > -1) {
    operator = rest.slice(operatorStart + 2, -1)
    rest = rest.slice(0, operatorStart)
  }
  const [headcode, time, ...route] = rest.split(' ')
  const [origin, destination] = route.join(' ').split(' - ')
  if (!headcode || !time || !/^\d{4}$/.test(time) || !origin || !destination)
    return undefined
  return {
    headcode,
    time,
    origin,
    destination,
    operator,
  }
}

function getSchedulePage(path: string[]): PageInfo {
  const heading = getText('h1')
  const train = parseTrainHeading(heading)
  const timings = [
    ...document.querySelectorAll('li > label'),
  ]
    .find(label => label.textContent?.trim() === 'Timings')
    ?.nextElementSibling
    ?.textContent
    ?.replace(/\s+/g, ' ')
    .trim()
  const date = formatDate(path[2])

  if (!train) {
    return {
      details: 'Viewing a train',
      state: heading || undefined,
      smallImageKey: Assets.Viewing,
    }
  }

  const { headcode, time, origin, destination, operator } = train
  return {
    details: `Viewing train ${headcode}${operator
      ? ` (${operator})`
      : ''}`,
    state: `${time} ${origin} to ${destination}`,
    smallImageKey: Assets.Viewing,
    smallImageText: [timings, date].filter(Boolean).join(' · ') || undefined,
    button: {
      label: 'View Train',
      url: getPageUrl(),
    },
  }
}

function getPage(showTrainCount: boolean): PageInfo {
  const { hostname, pathname } = document.location
  const path = pathname.split('/').filter(Boolean).map(decodeURIComponentSafe)

  if (hostname.startsWith('blog.')) {
    const title = document.body.classList.contains('single-post')
      ? getText('h1.entry-title')
      : ''
    return title
      ? {
          details: 'Reading a blog post',
          state: title,
          smallImageKey: Assets.Reading,
          button: {
            label: 'Read Post',
            url: getPageUrl(),
          },
        }
      : { details: 'Browsing the blog', smallImageKey: Assets.Reading }
  }

  switch (path[0]) {
    case undefined:
    case 'schedules':
      return { details: 'Searching for trains', smallImageKey: Assets.Search }
    case 'location':
      return getLocationPage(path)
    case 'schedule':
      if (path[1] === 'search')
        return { details: 'Searching for trains', state: 'Advanced search', smallImageKey: Assets.Search }
      return getSchedulePage(path)
    case 'maps':
      if (path[1] === 'signalling' && path[2])
        return getMapPage(showTrainCount)
      if (path[1] === 'help')
        return { details: 'Reading the map guide', smallImageKey: Assets.Reading }
      return { details: 'Browsing live maps', state: 'Choosing an area', smallImageKey: Assets.Search }
    case 'status':
      return { details: 'Checking the site status', smallImageKey: Assets.Viewing }
    default:
      return {
        details: 'Reading',
        state: getText('h1') || document.title.replace(/^OpenTrainTimes:?\s*/, '') || undefined,
        smallImageKey: Assets.Reading,
      }
  }
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value)
  }
  catch {
    return value
  }
}

presence.on('UpdateData', async () => {
  const [showPage, showTrainCount, showButtons] = await Promise.all([
    presence.getSetting<boolean>('showPage'),
    presence.getSetting<boolean>('showTrainCount'),
    presence.getSetting<boolean>('showButtons'),
  ])

  const presenceData: PresenceData = {
    name: 'OpenTrainTimes',
    largeImageKey: ActivityAssets.Logo,
    details: 'Browsing OpenTrainTimes',
    startTimestamp: browsingTimestamp,
  }

  if (showPage) {
    const page = getPage(showTrainCount)
    presenceData.details = page.details
    if (page.state)
      presenceData.state = page.state
    if (page.smallImageKey) {
      presenceData.smallImageKey = page.smallImageKey
      if (page.smallImageText)
        presenceData.smallImageText = page.smallImageText
    }
    if (showButtons && page.button)
      presenceData.buttons = [page.button]
  }

  presence.setActivity(presenceData)
})
