import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1581311451262484612',
})

const LOGO = 'https://cdn.rcd.gg/PreMiD/websites/T/TypeGG/assets/logo.png'
const browsingTimestamp = Math.floor(Date.now() / 1000)

type Phase = 'waiting' | 'countdown' | 'racing' | 'finished'

// Kept between updates so timers and finishing order survive each tick
let lastPhase: Phase | null = null
let phaseTimestamp = browsingTimestamp
let finishOrder: string[] = []
// The quote card is hidden once a race starts, so remember its title
let raceSource: string | undefined

function getMode(path: string): string | null {
  if (path.startsWith('/solo'))
    return 'Solo'
  if (path === '/multi/quickplay')
    return 'Quickplay'
  if (/^\/multi\/(?!spectate\/)[^/]+$/.test(path))
    return 'Lobby'
  return null
}

function getSource(): string | undefined {
  // Multiplayer shows a quote card with the source title
  const cardTitle = document
    .querySelector<HTMLElement>('.names p.title')
    ?.getAttribute('title')
    ?.trim()
  if (cardTitle)
    return (raceSource = cardTitle)
  if (raceSource)
    return raceSource

  // Solo puts it in the tab title: "Solo - <title> by <author> | TypeGG"
  const title = document.title.replace(/\s*\|\s*TypeGG$/, '')
  const dash = title.indexOf(' - ')
  if (dash === -1)
    return undefined
  const source = title.slice(dash + 3)
  const by = source.lastIndexOf(' by ')
  return (by > 0
    ? source.slice(0, by)
    : source).trim() || undefined
}

function getResultStat(label: string): string | undefined {
  return Array.from(document.querySelectorAll<HTMLElement>('.rt-row'))
    .find(row => row.querySelector('.rt-row-label')?.textContent?.trim() === label)
    ?.querySelector('.rt-row-value')
    ?.textContent
    ?.replace(/\s+/g, ' ')
    .trim()
}

function getHudStats(): { wpm?: string, acc?: string } {
  const [wpm, acc] = Array.from(
    document.querySelectorAll<HTMLElement>('.hud .hud-num-stat'),
  ).map(el => el.textContent?.trim())
  return { wpm, acc }
}

function formatNumber(value: string | undefined): string | undefined {
  const number = Number.parseFloat(value ?? '')
  return Number.isFinite(number)
    ? `${Number(number.toFixed(2))}`
    : undefined
}

function ordinal(n: number): string {
  const rest = n % 100
  if (rest >= 11 && rest <= 13)
    return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

interface Lane {
  user: string
  typed: number
  you: boolean
}

function getLanes(): Lane[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-lane-slot]'))
    .map(slot => ({
      user: slot.dataset.laneUser ?? '',
      typed: Number(slot.dataset.laneCi ?? 0),
      you: !!slot.querySelector('.lane-you'),
    }))
}

function getQuoteLength(): number {
  return document.querySelector('.quote-letters')?.querySelectorAll('letter').length ?? 0
}

function getYourTyped(lanes: Lane[]): number {
  const you = lanes.find(lane => lane.you)
  if (you)
    return you.typed
  // Solo has a single lane without a slot wrapper
  return Number(document.querySelector<HTMLElement>('[data-lane-wpm]')?.dataset.ci ?? 0)
}

// Place among the racers, counting who finished first
function getPlacement(lanes: Lane[], quoteLength: number): string | undefined {
  if (lanes.length < 2 || quoteLength === 0)
    return undefined

  for (const lane of lanes) {
    if (lane.typed >= quoteLength && !finishOrder.includes(lane.user))
      finishOrder.push(lane.user)
  }

  const you = lanes.find(lane => lane.you)
  if (!you)
    return undefined

  const finishedAt = finishOrder.indexOf(you.user)
  const place = finishedAt !== -1
    ? finishedAt + 1
    : finishOrder.length + 1 + lanes.filter(
      lane => !lane.you && lane.typed > you.typed && !finishOrder.includes(lane.user),
    ).length

  return `${ordinal(place)}/${lanes.length}`
}

// The countdown changes colour (white, red, yellow) as it runs down
function getCountdown(): number | undefined {
  const text = document.querySelector('[class*="countdown-display-"]:not(.countdown-display-go)')?.textContent?.trim() ?? ''
  return /^\d+$/.test(text)
    ? Number(text)
    : undefined
}

function getPhase(): Phase {
  const input = document.querySelector<HTMLInputElement>('#typegame-input')
  if (document.querySelector('.rt-row') && input?.disabled)
    return 'finished'
  if (document.querySelector('.hud'))
    return 'racing'
  if (getCountdown() !== undefined)
    return 'countdown'
  return 'waiting'
}

function setPhaseTimestamp(phase: Phase): void {
  if (phase !== lastPhase) {
    phaseTimestamp = Math.floor(Date.now() / 1000)
    if (phase === 'waiting' || phase === 'countdown')
      finishOrder = []
  }
  lastPhase = phase
}

function getHeading(): string | undefined {
  return document.querySelector('main h1, main h2')?.textContent?.replace(/\s+/g, ' ').trim() || undefined
}

// The logged-in user's profile link sits in the navbar
function getOwnUsername(): string | undefined {
  return document
    .querySelector<HTMLAnchorElement>('nav.navbar-v2 a[href^="/user/"]')
    ?.getAttribute('href')
    ?.split('/')[2]
    ?.toLowerCase()
}

function getActiveTab(): string | undefined {
  return document
    .querySelector('main [data-tabs-trigger][data-state="active"]')
    ?.textContent
    ?.replace(/\s*\d+$/, '')
    .trim() || undefined
}

function setBrowsing(presenceData: PresenceData, path: string): void {
  if (path === '/') {
    presenceData.details = 'Idling'
  }
  else if (path.startsWith('/multi/spectate/')) {
    presenceData.details = 'Spectating a race'
    presenceData.state = decodeURIComponent(path.split('/')[3] ?? '')
  }
  else if (path === '/multi') {
    presenceData.details = 'Browsing multiplayer lobbies'
  }
  else if (path.startsWith('/quotes')) {
    presenceData.details = 'Browsing quotes'
  }
  else if (path.startsWith('/leaderboard')) {
    presenceData.details = 'Viewing leaderboards'
    presenceData.state = getHeading()
  }
  else if (path.startsWith('/user/')) {
    const username = decodeURIComponent(path.split('/')[2] ?? '')
    presenceData.details = username.toLowerCase() === getOwnUsername()
      ? 'Viewing their own profile'
      : `Viewing ${username}'s profile`
    presenceData.state = getActiveTab()
  }
  else if (path.startsWith('/news/')) {
    presenceData.details = 'Reading news'
    presenceData.state = getHeading()
  }
  else if (path === '/news') {
    presenceData.details = 'Browsing news'
  }
  else if (path.startsWith('/championship')) {
    presenceData.details = `Viewing the ${getHeading() ?? 'TypeGG Championship'}`
  }
  else if (path.startsWith('/plus')) {
    presenceData.details = 'Viewing GG+'
  }
  else if (path === '/login') {
    presenceData.details = 'Logging in'
  }
  else if (path === '/register') {
    presenceData.details = 'Signing up'
  }
  else {
    presenceData.details = 'Browsing TypeGG'
  }
}

function setRace(presenceData: PresenceData, mode: string): void {
  const source = getSource()
  presenceData.details = source
    ? `${mode} · ${source}`
    : mode
  presenceData.largeImageText = source ?? 'TypeGG'

  const phase = getPhase()
  setPhaseTimestamp(phase)

  const lanes = getLanes()
  const quoteLength = getQuoteLength()
  const placement = mode === 'Solo'
    ? undefined
    : getPlacement(lanes, quoteLength)

  switch (phase) {
    case 'waiting': {
      // The quote's leaderboards sit below the typing area
      const typingArea = document.querySelector('#typegame-view')?.getBoundingClientRect()
      if (mode === 'Solo' && typingArea && typingArea.bottom < window.innerHeight / 2) {
        presenceData.details = 'Viewing a quote leaderboard'
        presenceData.state = source
        break
      }
      presenceData.state = mode === 'Solo'
        ? 'Getting ready...'
        : 'Waiting for players...'
      presenceData.startTimestamp = phaseTimestamp
      break
    }
    case 'countdown': {
      const seconds = getCountdown() ?? 0
      presenceData.state = 'Counting down...'
      presenceData.endTimestamp = Math.floor(Date.now() / 1000) + seconds
      break
    }
    case 'racing': {
      // Discord only accepts a few updates every 20 seconds, so mid-race
      // numbers are rounded to change less often and avoid a backlog
      const { wpm, acc } = getHudStats()
      const typed = getYourTyped(lanes)
      const progress = quoteLength
        ? `${Math.min(100, Math.floor((typed / quoteLength) * 10) * 10)}%`
        : undefined
      const roundedWpm = Math.round(Number.parseFloat(wpm ?? ''))
      const roundedAcc = Math.round(Number.parseFloat(acc ?? ''))
      presenceData.state = [
        progress,
        Number.isFinite(roundedWpm) && `${roundedWpm} WPM`,
        Number.isFinite(roundedAcc) && `${roundedAcc}% acc`,
        placement,
      ].filter(Boolean).join(' · ')
      presenceData.startTimestamp = phaseTimestamp
      break
    }
    case 'finished': {
      const wpm = formatNumber(getResultStat('Speed'))
      const acc = formatNumber(getResultStat('Accuracy'))
      presenceData.state = [
        placement
          ? `Finished ${placement}`
          : 'Finished',
        wpm && `${wpm} WPM`,
        acc && `${acc}% acc`,
      ].filter(Boolean).join(' · ')
      presenceData.startTimestamp = browsingTimestamp
      break
    }
  }
}

presence.on('UpdateData', async () => {
  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: LOGO,
    startTimestamp: browsingTimestamp,
  }
  const path = document.location.pathname.replace(/\/$/, '') || '/'
  const mode = getMode(path)

  if (mode && document.querySelector('#typegame-input')) {
    setRace(presenceData, mode)
  }
  else {
    lastPhase = null
    raceSource = undefined
    finishOrder = []

    if (await presence.getSetting<boolean>('showBrowsing'))
      setBrowsing(presenceData, path)
    else
      presenceData.details = 'Browsing TypeGG'
  }

  if (typeof presenceData.details === 'string' && presenceData.details.length > 128)
    presenceData.details = `${presenceData.details.slice(0, 125)}...`
  if (!presenceData.state)
    delete presenceData.state

  presence.setActivity(presenceData)
})
