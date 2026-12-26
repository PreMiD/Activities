import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1448472833385828432',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://raw.githubusercontent.com/DJKieranl29/Presences/premid-assets/traksy/logo.png',
}

interface PageInfo {
  details: string
  state?: string
  smallImageKey?: string
  smallImageText?: string
  button?: { label: string, url: string }
}

const HEADCODE = /^(?:\d[A-Z]\d{2}|\d{3}[A-Z])$/

// Share only the page's route (and any query values it needs), never other URL data
function getPageUrl(keep: string[] = []): string {
  const { origin, pathname, search } = document.location
  const params = new URLSearchParams(search)
  const kept = new URLSearchParams()
  for (const key of keep) {
    const value = params.get(key)
    if (value)
      kept.set(key, value)
  }
  const query = kept.toString()
  return `${origin}${pathname}${query
    ? `?${query}`
    : ''}`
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

function decodeSafe(value: string): string {
  try {
    return decodeURIComponent(value)
  }
  catch {
    return value
  }
}

// The live app at /live can show several panels at once (on wide screens there is also a small
// sidebar panel), so pick the visible panel for the kind of search that is open
const PANEL_CLASSES: Record<string, string> = {
  M: 'map',
  L: 'location',
  T: 'timetable',
  S: 'sched',
}

function getPanel(type: string): HTMLElement | undefined {
  const panelClass = PANEL_CLASSES[type]
  if (!panelClass)
    return undefined
  return [
    ...document.querySelectorAll<HTMLElement>(`section.schedule.${panelClass}`),
  ]
    .find(panel => panel.getClientRects().length > 0)
}

function getMapPage(panel: HTMLElement, parts: string[], showTrainCount: boolean): PageInfo {
  const area = getText('h1[data-name="name"]', panel).replace(/:\s*Live Train Map$/i, '') || 'a live map'
  const following = parts[4] && HEADCODE.test(parts[4])
    ? parts[4]
    : undefined
  const connected = document.querySelector('#status-view')?.classList.contains('CONNECTED') ?? true

  let state: string | undefined
  if (!connected) {
    state = 'Reconnecting to live data'
  }
  else if (following) {
    const route = getText(`.linked[data-head="${following}"] span:not(.headcode) span`, panel)
    state = [route, area].filter(Boolean).join(' · ')
  }
  else if (showTrainCount) {
    const trains = new Set(
      [
        ...panel.querySelectorAll('svg text'),
      ]
        .map(text => clean(text.textContent))
        .filter(text => HEADCODE.test(text)),
    )
    state = `${plural(trains.size, 'train')} on the map`
  }

  return {
    details: following
      ? `Following train ${following}`
      : `Watching ${area}`,
    state,
    smallImageKey: Assets.Live,
    smallImageText: 'Live signalling map',
    button: {
      label: 'View Map',
      url: getPageUrl(),
    },
  }
}

function getBoardPage(panel: HTMLElement, details: string): PageInfo {
  const when = getText('header .date', panel)
  const services = panel.querySelectorAll(':scope > section.content .planloc.body').length
  return {
    details,
    state: [
      when,
      services
        ? plural(services, 'train')
        : 'No trains',
    ].filter(Boolean).join(' · '),
    smallImageKey: Assets.Viewing,
    smallImageText: 'Live timetable',
    button: {
      label: 'View Trains',
      url: getPageUrl(),
    },
  }
}

function getRunningText(performance: string): string | undefined {
  if (performance === 'CAN')
    return 'Cancelled'
  const minutes = performance.match(/^(\d+)([LE])$/)
  if (minutes) {
    return `${plural(Number(minutes[1]), 'min')} ${minutes[2] === 'L'
      ? 'late'
      : 'early'}`
  }
  return undefined
}

function getTrainPanelPage(panel: HTMLElement): PageInfo {
  const headcode = getText('header h2 .headcode', panel)
  const route = getText('header h2 .name', panel)
  const info = clean(panel.querySelector('header .service-info')?.firstChild?.textContent)
  const running = getRunningText(getText('header .performance', panel))
  return {
    details: headcode
      ? `Viewing train ${headcode}`
      : 'Viewing a train',
    state: [route, running].filter(Boolean).join(' · ') || undefined,
    smallImageKey: Assets.Viewing,
    smallImageText: info || undefined,
    button: {
      label: 'View Train',
      url: getPageUrl(),
    },
  }
}

function getLivePage(segments: string[], showTrainCount: boolean): PageInfo {
  // The live app adds /menu to the URL while its menu is open
  const parts = (segments.filter(segment => segment !== 'menu').at(-1) ?? '').split('+').map(decodeSafe)
  const type = parts[0] ?? ''
  if (type === 'H') {
    const page: PageInfo = { details: 'Looking up a train', smallImageKey: Assets.Search }
    const headcode = parts[1]?.toUpperCase()
    if (headcode && HEADCODE.test(headcode))
      page.state = headcode
    return page
  }

  const panel = getPanel(type)
  if (!panel)
    return { details: 'Searching for trains', smallImageKey: Assets.Search }

  switch (type) {
    case 'M':
      return getMapPage(panel, parts, showTrainCount)
    case 'L':
      return getBoardPage(panel, `Viewing trains at ${getText('header h2', panel) || parts[1]}`)
    case 'T':
      return getBoardPage(panel, `Checking trains from ${getText('header .content .name', panel)}`)
    case 'S':
      return getTrainPanelPage(panel)
    default:
      return { details: 'Searching for trains', smallImageKey: Assets.Search }
  }
}

function getStationPage(path: string[]): PageInfo {
  if (!path[2])
    return { details: 'Browsing stations', smallImageKey: Assets.Search }

  const heading = getText('h1')
  const trains = new Set(
    [
      ...document.querySelectorAll<HTMLAnchorElement>('table a.headcode'),
    ].map(link => link.getAttribute('href')),
  ).size
  const date = new URLSearchParams(document.location.search).get('date')
  const parsed = date && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T00:00:00`)
    : undefined
  const day = parsed && !Number.isNaN(parsed.getTime())
    ? parsed.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    : 'Today'

  return {
    details: `Viewing ${heading || `trains at ${path[2]}`}`,
    state: `${day} · ${trains
      ? plural(trains, 'train')
      : 'No trains'}`,
    smallImageKey: Assets.Viewing,
    smallImageText: path[2],
    button: {
      label: 'View Trains',
      url: getPageUrl(['date']),
    },
  }
}

function getTrainPage(): PageInfo {
  const headcode = getText('article .headcode')
  const time = getText('h1.train .train-time')
  const from = getText('h1.train .from')
  const to = getText('h1.train .to')
  const operator = getText('article > .operator')
  const timing = getText('li.timing')
  return {
    details: headcode
      ? `Viewing train ${headcode}${operator
        ? ` (${operator})`
        : ''}`
      : 'Viewing a train',
    state: from && to
      ? `${time} ${from} to ${to}`.trim()
      : undefined,
    smallImageKey: Assets.Viewing,
    smallImageText: timing || undefined,
    button: {
      label: 'View Train',
      url: getPageUrl(),
    },
  }
}

function getPage(showTrainCount: boolean): PageInfo {
  const path = document.location.pathname.split('/').filter(Boolean).map(decodeSafe)

  switch (path[0]) {
    case undefined:
    case 'live':
      return getLivePage(path.slice(1), showTrainCount)
    case 'stations':
      return getStationPage(path)
    case 'train':
      return getTrainPage()
    case 'pages':
      if (path[1] === 'help') {
        return {
          details: path[2] === 'codes'
            ? 'Reading what the map codes mean'
            : 'Reading the map key',
          smallImageKey: Assets.Reading,
        }
      }
      if (path[1] === 'sub')
        return { details: 'Looking at subscriptions', smallImageKey: Assets.Viewing }
      return { details: 'Reading', state: getText('h1') || document.title.replace(/\s*\|\s*Traksy$/, '') || undefined, smallImageKey: Assets.Reading }
    default:
      return { details: 'Browsing Traksy', smallImageKey: Assets.Viewing }
  }
}

presence.on('UpdateData', async () => {
  const [showPage, showTrainCount, showButtons] = await Promise.all([
    presence.getSetting<boolean>('showPage'),
    presence.getSetting<boolean>('showTrainCount'),
    presence.getSetting<boolean>('showButtons'),
  ])

  const presenceData: PresenceData = {
    name: 'Traksy',
    largeImageKey: ActivityAssets.Logo,
    details: 'Browsing Traksy',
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
