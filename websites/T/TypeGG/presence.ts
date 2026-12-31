import type { EarlierBest } from './api.js'
import type { BrowsingPage, Lane, Phase, QuoteSource, RaceMode, RacingLine } from './typegg.js'
import { ActivityType, Assets, StatusDisplayType } from 'premid'
import { avatarImage, coverImage, earlierBestSoFar, isLoading, peekDaily, peekEarlierBest, peekLatestRace, peekQuote, peekUser } from './api.js'
import {
  cardLabel,
  clip,
  finishedState,
  finishingSoon,
  finishLine,
  getBrowsingPage,
  getPlacement,
  getQuoteId,
  getRaceMode,
  hadEarlierScore,
  isNewPersonalBest,
  isSameRace,
  modeLabel,
  parseCount,
  parsePoints,
  parseTabTitle,
  profileSummary,
  quoteText,
  racingKey,
  racingState,
  readOffCard,
  resultKey,
  rounded,
  shouldRefreshRacing,
  SITE,
  sourceByline,
  utcDate,
} from './typegg.js'

const presence = new Presence({
  clientId: '1581311451262484612',
})

const LOGO = 'https://cdn.rcd.gg/PreMiD/websites/T/TypeGG/assets/logo.png'
const browsingTimestamp = Math.floor(Date.now() / 1000)

interface Settings {
  showBrowsing: boolean
  showAvatar: boolean
  showImages: boolean
  showButtons: boolean
  statusText: number
}

// What we know about the race on screen. Kept between updates because the quote card is
// hidden once a race starts, and timers and finishing order have to survive each tick.
interface RaceMemory {
  key: string
  phase?: Phase
  phaseStart: number
  finishedAt?: number
  finishOrder: string[]
  quoteId?: string
  source?: QuoteSource
  coverUrl?: string
  // The racing line, kept until progress or placement moves on
  racing?: RacingLine
  countdownEnd?: number
  finalPlacement?: { place: number, of: number }
  // What you had on this quote before this race, for New PB
  earlierKey?: string
  earlierBest?: EarlierBest | null
  finishedHereBefore?: boolean
  earlierPending?: boolean
  // pp from the API once the finished race shows up there
  result?: { pp?: number, personalBest: boolean, label?: string }
  // When typing started, in milliseconds, to tell when the finish is close
  racingSince?: number
}

let race: RaceMemory | undefined

// When the current page was opened. Its first status waits up to SETTLE_MS for its data and
// images, so Discord gets one complete update instead of a partial one and then the rest.
const SETTLE_MS = 1500
let openedPage = { path: '', at: 0 }

const now = () => Math.floor(Date.now() / 1000)

// ---- Reading the page -------------------------------------------------------------------

function text(selector: string, root: ParentNode = document): string | undefined {
  return root.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() || undefined
}

// The logged-in user's avatar sits in the navbar, with their username as its alt text
function getOwnUsername(): string | undefined {
  const navbar = document.querySelector('nav.navbar-v2.is-loggedin')
  if (!navbar)
    return undefined
  const avatar = navbar.querySelector<HTMLImageElement>('.avatar-cluster img.photo')?.alt
    || navbar.querySelector('.avatar-cluster .fallback[aria-label]')?.getAttribute('aria-label')
  const link = navbar.querySelector('a[href^="/user/"]')?.getAttribute('href')?.split('/')[2]
  const username = avatar || (link && decodeURIComponent(link))
  return username && username !== 'guest'
    ? username
    : undefined
}

function getHeading(): string | undefined {
  return text('main h1, main h2')
}

function getActiveTab(): string | undefined {
  return text('main [data-tabs-trigger][data-state="active"]')?.replace(/\s*\d+$/, '')
}

// Multiplayer shows the quote on a card before the race starts. The cover's alt text is
// "<title> by <author>", and the "Open in solo" link carries the quote id.
function readQuoteCard(): { source?: QuoteSource, coverUrl?: string, quoteId?: string } {
  const cover = document.querySelector<HTMLImageElement>('.cover-inner img[src*="/files/sources/"]')
  const cardTitle = document.querySelector('.names p.title')?.getAttribute('title')?.trim()
  const alt = cover?.alt.trim()
  const by = alt?.lastIndexOf(' by ') ?? -1
  const title = cardTitle || (alt && by > 0
    ? alt.slice(0, by)
    : alt)
  const author = alt && by > 0
    ? alt.slice(by + 4)
    : undefined
  const soloLink = document.querySelector<HTMLAnchorElement>('a[href^="/solo/"][aria-label="Open in solo"]')
  return {
    source: title
      ? { title, author }
      : undefined,
    coverUrl: cover?.src || undefined,
    quoteId: soloLink
      ? getQuoteId(new URL(soloLink.href, SITE).pathname)
      : undefined,
  }
}

function getLanes(): Lane[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-lane-slot]'))
    .map(slot => ({
      user: slot.dataset.laneUser ?? '',
      typed: Number(slot.dataset.laneCi ?? 0),
      you: !!slot.querySelector('.lane-you'),
    }))
}

// The quote, one <letter> per character, spaces included
function getQuoteText(): string {
  return Array.from(document.querySelectorAll('.quote-letters letter'), letter => letter.textContent ?? '').join('')
}

function getYourTyped(lanes: Lane[]): number {
  const you = lanes.find(lane => lane.you)
  if (you)
    return you.typed
  // Solo has a single lane without a slot wrapper
  return Number(document.querySelector<HTMLElement>('[data-lane-wpm]')?.dataset.ci ?? 0)
}

// The countdown changes colour (white, red, yellow) as it runs down
function getCountdown(): number | undefined {
  const value = text('[class*="countdown-display-"]:not(.countdown-display-go)') ?? ''
  return /^\d+$/.test(value)
    ? Number(value)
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

// The HUD shows WPM then accuracy
function getHudWpm(): string | undefined {
  return document.querySelector('.hud .hud-num-stat')?.textContent?.trim() || undefined
}

// A row of the result card. On a PB the value starts with the gain, "+35.17 114.18 WPM",
// so that part is left out.
function getResultStat(label: string): string | undefined {
  const row = Array.from(document.querySelectorAll('.rt-row'))
    .find(element => text('.rt-row-label', element) === label)
  const value = row?.querySelector('.rt-row-value')?.cloneNode(true) as Element | undefined
  if (!value)
    return undefined
  value.querySelectorAll('.pb-row-delta, [class*="delta"]').forEach(delta => delta.remove())
  return value.textContent?.replace(/\s+/g, ' ').trim() || undefined
}

// Logged in, the result card's big number is the race's pp, captioned "Performance Points",
// with a PB tag when it's a personal best. Logged out it says "Log in to see your pp score".
function getResultCard(): { pp?: number, tag?: string, ready: boolean } {
  // Other parts of the card use the same caption class, so it's found by its text and the
  // number is looked for around it
  const caption = Array.from(document.querySelectorAll('.rt-hero-name'))
    .find(name => name.textContent?.trim() === 'Performance Points')
  let box = caption?.parentElement
  while (box && !box.querySelector('.rt-hero-value'))
    box = box.parentElement
  return {
    pp: box
      ? parsePoints(text('.rt-hero-value', box))
      : undefined,
    tag: cardLabel(text('.pb-tag', box ?? document)),
    // While the pp loads the card shows a spinner, and no caption until it's there
    ready: !!document.querySelector('.rt-hero-caption'),
  }
}

// A custom lobby's room. The sidebar counts members as "(1/6)".
function getLobby(): { party?: { size: number, max: number }, isPublic: boolean } | undefined {
  if (!document.querySelector('.lounge-page'))
    return undefined
  return {
    party: parseCount(text('.lobby-sidebar .panel-count')),
    isPublic: Array.from(document.querySelectorAll('.lounge-tags .v2tag-label'))
      .some(tag => tag.textContent?.trim() === 'Public'),
  }
}

// The quote's leaderboards sit below the typing area
function isScrolledToLeaderboard(): boolean {
  const typingArea = document.querySelector('#typegame-view')?.getBoundingClientRect()
  return !!typingArea && typingArea.bottom < window.innerHeight / 2
}

// ---- Building the status ----------------------------------------------------------------

// Races already matched to a result, and quotes finished, while this page is open
const matchedRaces = new Set<string>()
// Results read off the result card, by quote and speed, with when they were read. The API
// fallback skips a race with the same quote and speed that finished by then, so it never
// takes one of those for a later race.
const cardResults = new Map<string, number>()
const finishedHere = new Set<string>()
// How long to keep asking the API for a finished race's pp
const RESULT_WAIT_MS = 60_000
// How long "Finished" waits for the result card's pp
const CARD_WAIT_MS = 3000

function rememberRace(key: string): RaceMemory {
  if (race?.key !== key) {
    race = {
      key,
      phaseStart: now(),
      finishOrder: [],
    }
  }
  return race
}

function setPhase(memory: RaceMemory, phase: Phase): void {
  if (phase === memory.phase)
    return
  memory.phaseStart = now()
  memory.racing = undefined
  memory.countdownEnd = undefined
  memory.finalPlacement = undefined
  memory.result = undefined
  if (phase === 'waiting' || phase === 'countdown')
    memory.finishOrder = []
  if (phase !== 'finished') {
    memory.earlierKey = undefined
    memory.earlierBest = undefined
    memory.finishedHereBefore = undefined
    memory.earlierPending = undefined
  }
  memory.finishedAt = phase === 'finished'
    ? Date.now()
    : undefined
  memory.racingSince = phase === 'racing'
    ? Date.now()
    : undefined
  memory.phase = phase
}

interface Links {
  quoteUrl?: string
  joinUrl?: string
  // Skip this update: the result card is still getting the pp
  hold?: boolean
}

function setRace(data: PresenceData, mode: RaceMode, settings: Settings, ownUsername: string | undefined): Links {
  const path = document.location.pathname
  const memory = rememberRace(`${mode}:${path}`)
  const card = readQuoteCard()

  // In a lobby or quickplay, a different quote card means a new race in the same room. The
  // next quote can come from the same book, so the quote itself is compared too. Solo
  // knows its quote from the address.
  const newQuote = !!card.quoteId && card.quoteId !== memory.quoteId
  if (mode !== 'solo' && card.source && (card.source.title !== memory.source?.title || newQuote)) {
    memory.source = card.source
    memory.coverUrl = card.coverUrl
    memory.quoteId = card.quoteId
    // Treated like opening a page, so the new cover is ready before Discord hears of it
    openedPage.at = Date.now()
  }

  if (mode === 'solo')
    memory.quoteId = getQuoteId(path)
  // Also has the whole text of the quote, see quoteText
  const quote = memory.quoteId
    ? peekQuote(memory.quoteId)
    : undefined

  let label = modeLabel(mode)
  if (mode === 'solo') {
    memory.source = quote?.source?.title
      ? {
          title: quote.source.title,
          author: quote.source.author,
          type: quote.source.type,
          year: quote.source.publicationYear,
        }
      : parseTabTitle(document.title) ?? memory.source ?? card.source
    memory.coverUrl = quote?.source?.thumbnailUrl ?? memory.coverUrl ?? card.coverUrl
    // The daily quote is played on its normal solo page, so it is recognised by its id
    const daily = peekDaily(utcDate(new Date()))
    if (daily?.quote?.quoteId && daily.quote.quoteId === memory.quoteId)
      label = modeLabel('daily', daily.dayNumber)
  }

  const { source, quoteId } = memory
  data.details = clip(source
    ? `${label} · ${source.title}`
    : label)
  const quoteUrl = quoteId
    ? `${SITE}/solo/${quoteId}`
    : undefined
  if (quoteUrl)
    data.detailsUrl = quoteUrl

  if (settings.showImages && memory.coverUrl) {
    data.largeImageKey = coverImage(memory.coverUrl)
    if (quoteUrl)
      data.largeImageUrl = quoteUrl
  }

  const links: Links = { quoteUrl }
  const lobby = mode === 'lobby'
    ? getLobby()
    : undefined
  if (lobby?.isPublic)
    links.joinUrl = `${SITE}${path}`
  if (lobby?.party)
    data.party = { partyId: `typegg-${path.split('/')[2]}`, partySize: lobby.party.size, maxPartySize: lobby.party.max }

  // In a lobby's room there is no typing area until a race starts
  if (lobby && !document.querySelector('#typegame-input')) {
    setPhase(memory, 'waiting')
    data.state = 'Waiting in the lobby'
    data.startTimestamp = memory.phaseStart
    return links
  }

  let phase = getPhase()
  // Between the countdown and GO there's a moment with neither on screen. It stays a
  // countdown, rather than flash "Waiting for players..." and cost an update at the start.
  if (phase === 'waiting' && memory.phase === 'countdown' && now() <= (memory.countdownEnd ?? 0) + 2)
    phase = 'countdown'
  setPhase(memory, phase)

  const lanes = getLanes()
  const text = quoteText(quote?.text, getQuoteText())
  const solo = mode === 'solo'
  const length = finishLine(quote?.text?.length, lanes.find(lane => lane.you), phase === 'finished')
  // Your place is locked in the moment you finish. Once the results are up, a lobby gets
  // the next race ready on the same page and the lanes no longer describe your race.
  const placement = solo
    ? undefined
    : phase === 'finished'
      ? (memory.finalPlacement ??= getPlacement(lanes, length, memory.finishOrder))
      : getPlacement(lanes, length, memory.finishOrder)

  switch (phase) {
    case 'waiting': {
      if (solo && isScrolledToLeaderboard()) {
        data.details = 'Viewing a quote leaderboard'
        data.state = source?.title
        break
      }
      data.state = solo
        ? sourceByline(source) ?? 'Getting ready...'
        : 'Waiting for players...'
      data.startTimestamp = memory.phaseStart
      break
    }
    case 'countdown': {
      // Worked out once. Recomputing it each tick flips by a second as the clock and the
      // countdown change at different moments, and each flip costs a Discord update.
      memory.countdownEnd ??= now() + (getCountdown() ?? 0)
      data.state = 'Counting down...'
      data.endTimestamp = memory.countdownEnd
      break
    }
    case 'racing': {
      // Did you have a score on this quote before this race? Asked now, before it counts.
      if (solo && ownUsername && quoteId) {
        memory.earlierKey ??= `${memory.phaseStart}`
        memory.finishedHereBefore ??= finishedHere.has(`${ownUsername}:${quoteId}`)
        memory.earlierBest = peekEarlierBest(ownUsername, quoteId, memory.earlierKey)
      }
      // Rewritten when you reach a new word or the placement changes, at most once every
      // few seconds, so Discord never runs out of updates before the finish
      const typed = getYourTyped(lanes)
      const wpm = getHudWpm()
      const hasStats = (rounded(wpm) ?? 0) > 0
      const key = racingKey({ text, typed, placement, hasStats })
      // Only with the whole quote: the page alone holds about ten lines of a long one
      const soon = !!quote?.text && finishingSoon({ typed, length: text.length, elapsedMs: Date.now() - (memory.racingSince ?? Date.now()) })
      const line: RacingLine = memory.racing && (soon || !shouldRefreshRacing(memory.racing, key, Date.now()))
        ? memory.racing
        : {
            key,
            text: racingState({ text, typed, wpm, placement }),
            at: Date.now(),
            count: (memory.racing?.count ?? 0) + 1,
          }
      memory.racing = line
      data.state = line.text
      data.startTimestamp = memory.phaseStart
      break
    }
    case 'finished': {
      // TypeGG's result card shows the pp and tags a PB when you're logged in. The API is
      // the fallback: it has the pp of a multiplayer race, and of a solo race only when
      // it's your best on that quote. It's asked every few seconds until the race turns
      // up, for a minute at most.
      if (ownUsername && quoteId && memory.finishedAt) {
        finishedHere.add(`${ownUsername}:${quoteId}`)
        // The earlier-best lookup starts with the race and can answer after the finish
        if (solo && memory.earlierKey)
          ({ value: memory.earlierBest, pending: memory.earlierPending } = earlierBestSoFar(ownUsername, quoteId, memory.earlierKey))
        const hadScore = hadEarlierScore({
          finishedHereBefore: memory.finishedHereBefore ?? false,
          earlierBest: memory.earlierBest,
        })
        const waited = Date.now() - memory.finishedAt
        // Holds off while that answer is still on its way, rather than settle on no PB too
        // early. Never asked (the page opened on the result) or failed: nothing to wait for,
        // and the PB stays unclaimed.
        const waiting = solo && !!memory.earlierKey && hadScore === undefined && !!memory.earlierPending
        const ready = !waiting || waited > RESULT_WAIT_MS / 2
        const onCard = getResultCard()
        // "Finished" waits for the card's pp, up to a few seconds, so the finish and the pp
        // go to Discord as one update
        links.hold = !onCard.ready && waited < CARD_WAIT_MS
        if (onCard.pp !== undefined || onCard.tag) {
          const key = resultKey(quoteId, getResultStat('Speed'))
          cardResults.set(key, cardResults.get(key) ?? Date.now())
          memory.result = {
            pp: onCard.pp,
            personalBest: false,
            // TypeGG's own tag, which already leaves out a first try
            label: solo
              ? onCard.tag
              : undefined,
          }
        }
        else if (ready && !memory.result && waited < RESULT_WAIT_MS) {
          const latest = peekLatestRace(ownUsername, `${quoteId}:${memory.finishedAt}`)
          const skip = new Set(matchedRaces)
          if (memory.earlierBest?.raceId)
            skip.add(memory.earlierBest.raceId)
          if (latest && !readOffCard(cardResults.get(resultKey(latest.quoteId, latest.wpm)), latest.timestamp) && isSameRace(latest, {
            quoteId,
            wpm: getResultStat('Speed'),
            skip,
          })) {
            matchedRaces.add(latest.raceId)
            memory.result = {
              pp: latest.pp,
              personalBest: isNewPersonalBest({ solo, best: true, hadScore }),
            }
          }
        }
      }
      const { pp, personalBest, label } = memory.result ?? {}
      data.state = finishedState({
        wpm: getResultStat('Speed'),
        accuracy: getResultStat('Accuracy'),
        placement,
        pp,
        personalBest,
        label,
      })
      break
    }
  }
  return links
}

function setBrowsing(data: PresenceData, page: BrowsingPage, settings: Settings): void {
  data.details = clip(page.details)
  if (page.state)
    data.state = clip(page.state)
  if (page.url)
    data.detailsUrl = page.url

  // A profile or a spectated player gets their avatar as the big image, and a profile
  // shows their rank
  if (page.username) {
    const user = peekUser(page.username)
    const summary = user && page.details.endsWith('profile')
      ? profileSummary({ globalRank: user.globalRank ?? undefined, nWpm: user.stats?.nWpm, level: user.stats?.level })
      : undefined
    if (summary)
      data.state = clip(summary)
    const avatar = settings.showImages && user?.avatarUrl
      ? avatarImage(user.avatarUrl)
      : undefined
    if (avatar) {
      data.largeImageKey = avatar
      if (page.url)
        data.largeImageUrl = page.url
    }
  }

  if (page.details === 'Browsing quotes')
    [data.smallImageKey, data.smallImageText] = [Assets.Search, 'Browsing quotes']
  else if (page.details.startsWith('Reading'))
    [data.smallImageKey, data.smallImageText] = [Assets.Reading, 'Reading']
  else if (page.username || page.details.startsWith('Viewing'))
    [data.smallImageKey, data.smallImageText] = [Assets.Viewing, 'Viewing']
}

presence.on('UpdateData', async () => {
  const [showBrowsing, showAvatar, showImages, showButtons, statusText] = await Promise.all([
    presence.getSetting<boolean>('showBrowsing'),
    presence.getSetting<boolean>('showAvatar'),
    presence.getSetting<boolean>('showImages'),
    presence.getSetting<boolean>('showButtons'),
    presence.getSetting<number>('statusText'),
  ])
  const settings: Settings = {
    showBrowsing,
    showAvatar,
    showImages,
    showButtons,
    statusText,
  }

  const data: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: LOGO,
    startTimestamp: browsingTimestamp,
  }
  const path = document.location.pathname.replace(/\/$/, '') || '/'
  if (path !== openedPage.path) {
    openedPage = {
      path,
      at: Date.now(),
    }
  }
  const ownUsername = getOwnUsername()
  const mode = getRaceMode(path)
  let links: Links = {}

  if (mode && (document.querySelector('#typegame-input') || document.querySelector('.lounge-page'))) {
    links = setRace(data, mode, settings, ownUsername)
    data.smallImageKey = Assets.Writing
    data.smallImageText = 'Typing'
  }
  else {
    race = undefined
    if (showBrowsing) {
      setBrowsing(data, getBrowsingPage(path, {
        heading: getHeading(),
        tab: getActiveTab(),
        ownUsername,
      }), settings)
    }
    else {
      data.details = 'Browsing TypeGG'
    }
  }

  // The player's own avatar, with their rank on hover. Discord shows it as a small circle.
  const profileUrl = ownUsername && showAvatar
    ? `${SITE}/user/${encodeURIComponent(ownUsername)}`
    : undefined
  if (profileUrl && ownUsername) {
    const user = peekUser(ownUsername)
    const avatar = user?.avatarUrl
      ? avatarImage(user.avatarUrl)
      : undefined
    // On their own profile the big image is already this avatar
    if (avatar && data.largeImageKey !== avatar) {
      data.smallImageKey = avatar
      data.smallImageText = clip([
        ownUsername,
        profileSummary({ globalRank: user?.globalRank ?? undefined, level: user?.stats?.level }),
      ].filter(Boolean).join(' · '))
      data.smallImageUrl = profileUrl
    }
  }

  if (showButtons) {
    const [first, second] = [
      links.joinUrl && { label: 'Join Lobby', url: links.joinUrl },
      links.quoteUrl && { label: 'Race This Quote', url: links.quoteUrl },
      profileUrl && { label: 'View Profile', url: profileUrl },
    ].filter(button => !!button)
    if (first) {
      data.buttons = second
        ? [first, second]
        : [first]
    }
  }

  if (statusText === 1)
    data.statusDisplayType = StatusDisplayType.Details

  if (!data.state)
    delete data.state

  if (isLoading() && Date.now() - openedPage.at < SETTLE_MS)
    return
  if (links.hold)
    return

  presence.setActivity(data)
})
