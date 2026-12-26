import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1448472833385828432',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://raw.githubusercontent.com/DJKieranl29/Presences/premid-assets/rtt/logo.png',
}

interface PageInfo {
  name?: string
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

function clean(value?: string | null): string {
  return value?.replace(/\s+/g, ' ').trim() ?? ''
}

function getText(selector: string, root: ParentNode = document): string {
  return clean(root.querySelector(selector)?.textContent)
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1
    ? ''
    : 's'}`
}

function getPageTitle(): string {
  return clean(document.title.replace(/\s*\|\s*(?:Realtime Trains|Realtime Tickets|RTT Shop)$/i, '').replace(/^RTT Shop \|\s*/i, ''))
}

function describeDelay(delay: string): string {
  const minutes = Number.parseInt(delay, 10)
  if (!delay || Number.isNaN(minutes) || minutes === 0)
    return 'right on time'
  return `${plural(Math.abs(minutes), 'min')} ${minutes > 0
    ? 'late'
    : 'early'}`
}

function getLocationName(row: Element): string {
  const link = row.querySelector('a.name')
  if (!link)
    return ''
  const crs = getText('.crs', link)
  const name = clean(link.textContent)
  return clean((crs && name.startsWith(crs)
    ? name.slice(crs.length)
    : name).replace(/\s*\[[A-Z]{3}\]$/, ''))
}

function getRunning(): string | undefined {
  if ([
    ...document.querySelectorAll('.callout'),
  ].some(callout => /\bcancell?ed\b/i.test(callout.textContent ?? ''))) {
    return 'Cancelled, time to put the kettle on'
  }

  // Rows marked "d" belong to a train this one splits from or joins, not this train
  const rows = [
    ...document.querySelectorAll('.locationlist > .location'),
  ]
    .filter(row => row.querySelector('a.name') && !row.classList.contains('d'))
  const reported = rows.filter(row => row.querySelector('.realtime.act'))
  const last = reported.at(-1)
  if (!last)
    return rows.length ? 'Waiting for it to set off' : undefined

  const delay = describeDelay(getText('.realtime.delay', last))
  const place = getLocationName(last)
  return last === rows.at(-1)
    ? `Arrived at ${place}, ${delay}`
    : `Last seen at ${place}, ${delay}`
}

function getTrainPage(showRunning: boolean): PageInfo {
  // e.g. "1T10 0810 London Marylebone to Oxford Parkway on 26/12/2026"
  const title = getPageTitle().replace(/\s+on \d{2}\/\d{2}\/\d{4}$/, '')
  const operator = getText('.toc').replace(/^operated by\s*/i, '')
  const coaches = getText('.callout.traindiagram').match(/(\d+) coach/)?.[1]

  const page: PageInfo = {
    details: title
      ? `Tracking the ${title}`
      : 'Tracking a train',
    smallImageKey: Assets.Viewing,
    button: {
      label: 'View This Train',
      url: getPageUrl(),
    },
  }
  const running = showRunning
    ? getRunning()
    : undefined
  if (running)
    page.state = running
  const coachText = coaches
    ? `${coaches} coach${coaches === '1'
      ? ''
      : 'es'}`
    : ''
  const extra = [operator, coachText].filter(Boolean).join(' · ')
  if (extra)
    page.smallImageText = extra
  return page
}

function getBoardPage(path: string[]): PageInfo {
  // Titles look like "Departures from Cardiff Central around 0900 on 27/12/2026"
  // or "London Marylebone Live Departures & Train Times"
  const title = getPageTitle()
  let station = ''
  let when = 'Live'
  const prefix = ['Departures from ', 'Arrivals at '].find(text => title.startsWith(text))
  if (prefix) {
    const rest = title.slice(prefix.length)
    const split = [' around ', ' between '].map(text => rest.indexOf(text)).filter(index => index > 0)
    const cut = split.length
      ? Math.min(...split)
      : -1
    station = cut > 0
      ? rest.slice(0, cut)
      : rest
    if (cut > 0)
      when = rest.slice(cut + 1)
  }
  else {
    const cut = [' Live ', ' Detailed '].map(text => title.indexOf(text)).find(index => index > 0)
    station = cut
      ? title.slice(0, cut)
      : ''
  }
  const arrivals = path.includes('arrivals')
  const services = [
    ...document.querySelectorAll('a.service:not(.ticket-upsell)'),
  ]
  const first = services[0]

  const page: PageInfo = {
    details: `Watching ${arrivals ? 'arrivals at' : 'departures from'} ${station || 'a station'}`,
    state: services.length
      ? `${when} · ${plural(services.length, 'train')}`
      : `${when} · Not a train in sight`,
    smallImageKey: Assets.Viewing,
    button: {
      label: arrivals ? 'View Arrivals' : 'View Departures',
      url: getPageUrl(),
    },
  }
  if (first) {
    const time = getText('.time', first)
    const place = getText('.location > span', first)
    if (time && place)
      page.smallImageText = `Next up: ${time} ${arrivals ? 'from' : 'to'} ${place}`
  }
  return page
}

function getRttPage(path: string[], showRunning: boolean): PageInfo {
  switch (path[0]) {
    case undefined:
      return { details: 'Staring at the departure boards', smallImageKey: Assets.Search }
    case 'service':
      return getTrainPage(showRunning)
    case 'search':
      if ((path[1] === 'simple' || path[1] === 'detailed') && path[2])
        return getBoardPage(path)
      if (path[1] === 'vehiclesearch' || path[1] === 'fleetsearch')
        return { details: 'Hunting down a specific train unit', smallImageKey: Assets.Search }
      return { details: 'Searching for trains', smallImageKey: Assets.Search }
    case 'plus':
      return { details: 'Eyeing up RTT+', state: 'The extra-nerdy version of Realtime Trains', smallImageKey: Assets.Viewing }
    case 'help':
      return path[1] === 'status'
        ? { details: 'Checking whether RTT is feeling okay', smallImageKey: Assets.Viewing }
        : { details: 'Reading the help pages', smallImageKey: Assets.Reading }
    case 'legal':
      return { details: 'Reading the small print', smallImageKey: Assets.Reading }
    default: {
      const title = getPageTitle()
      const page: PageInfo = { details: 'Browsing Realtime Trains', smallImageKey: Assets.Reading }
      if (title && title !== 'Realtime Trains')
        page.state = title
      return page
    }
  }
}

function getTicketsPage(path: string[]): PageInfo {
  const page: PageInfo = { name: 'Realtime Tickets', details: 'Hunting for cheaper train tickets', smallImageKey: Assets.Search }
  if (path[0] === 'a2b') {
    const params = new URLSearchParams(document.location.search)
    const from = clean(params.get('origin_location_str'))
    const to = clean(params.get('destination_location_str'))
    if (from && to)
      page.state = `${from} to ${to}`
  }
  else if (path[0] === 'daytripper') {
    page.details = 'Letting Daytripper pick a day out'
  }
  else if (path[0] === 'basket' || path[0] === 'checkout') {
    page.details = 'Sorting out some train tickets'
  }
  return page
}

function getRailMilesPage(hostname: string): PageInfo {
  if (hostname.startsWith('my.')) {
    return {
      name: 'RailMiles',
      details: 'Logging train journeys',
      state: 'Every journey. Every mile.',
      smallImageKey: Assets.Writing,
    }
  }
  const page: PageInfo = { name: 'RailMiles', details: 'Checking out RailMiles', smallImageKey: Assets.Viewing }
  const title = clean(document.title.replace(/^RailMiles\s*-\s*/i, ''))
  if (title && title !== 'Home')
    page.state = title
  return page
}

function getPage(showRunning: boolean): PageInfo {
  const { hostname, pathname } = document.location
  const path = pathname.split('/').filter(Boolean)

  if (hostname.includes('realtimetickets'))
    return getTicketsPage(path)
  if (hostname.includes('railmiles'))
    return getRailMilesPage(hostname)
  if (hostname.startsWith('blog.')) {
    const post = document.querySelector('article')
      ? getText('h1')
      : ''
    return post
      ? {
          details: 'Reading the RTT blog',
          state: post,
          smallImageKey: Assets.Reading,
          button: {
            label: 'Read This Post',
            url: getPageUrl(),
          },
        }
      : { details: 'Browsing the RTT blog', smallImageKey: Assets.Reading }
  }
  if (hostname.startsWith('shop.')) {
    const page: PageInfo = { details: 'Window shopping for RTT merch', smallImageKey: Assets.Viewing }
    const title = getPageTitle()
    if (path[0] === 'products' && title)
      page.state = title
    return page
  }
  return getRttPage(path, showRunning)
}

presence.on('UpdateData', async () => {
  const [showPage, showRunning, showButtons] = await Promise.all([
    presence.getSetting<boolean>('showPage'),
    presence.getSetting<boolean>('showRunning'),
    presence.getSetting<boolean>('showButtons'),
  ])

  const presenceData: PresenceData = {
    name: 'Realtime Trains',
    largeImageKey: ActivityAssets.Logo,
    details: 'Browsing Realtime Trains',
    startTimestamp: browsingTimestamp,
  }

  if (showPage) {
    const page = getPage(showRunning)
    if (page.name)
      presenceData.name = page.name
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
