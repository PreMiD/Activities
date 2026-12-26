// Pure helpers for the TypeGG activity. Nothing in here touches the DOM or the network,
// so every rule about what the status says can be unit tested (see typegg.spec.ts).

export const SITE = 'https://typegg.io'

export type Phase = 'waiting' | 'countdown' | 'racing' | 'finished'
export type RaceMode = 'solo' | 'daily' | 'quickplay' | 'lobby'

export interface Lane {
  user: string
  typed: number
  you: boolean
}

export interface QuoteSource {
  title: string
  author?: string
  type?: string
  year?: number
}

export interface ProfileSummary {
  globalRank?: number
  nWpm?: number
  level?: number
}

// Discord cuts details and state at 128 characters
export function clip(text: string, max = 128): string {
  return text.length > max
    ? `${text.slice(0, max - 1).trimEnd()}…`
    : text
}

export function ordinal(n: number): string {
  const rest = n % 100
  if (rest >= 11 && rest <= 13)
    return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

// Whole numbers, like Monkeytype and TypeRacer show. "127.95" -> 128
export function rounded(value: string | number | undefined): number | undefined {
  const number = typeof value === 'number'
    ? value
    : Number.parseFloat(value ?? '')
  return Number.isFinite(number)
    ? Math.round(number)
    : undefined
}

// TypeGG only puts about ten lines of a long quote on the page, and moves them along as
// you type, while progress counts from the start of the whole quote. So the whole text
// comes from the API, and the page stands in until it arrives (short quotes are whole there).
export function quoteText(fromApi: string | undefined, onPage: string): string {
  return fromApi && fromApi.length >= onPage.length
    ? fromApi
    : onPage
}

// Which word of the quote you're on, from how many characters you've typed.
// "As far as I can tell", 7 typed (the "a" of "as") -> word 3 of 6
export function wordProgress(text: string, typed: number): { word: number, of: number } | undefined {
  const of = text.split(/\s+/).filter(Boolean).length
  if (!of)
    return undefined
  const started = text.slice(0, Math.max(0, typed) + 1).split(/\s+/).filter(Boolean).length
  return {
    word: Math.min(of, Math.max(1, started)),
    of,
  }
}

export function getRaceMode(path: string): RaceMode | undefined {
  if (/^\/solo\/[^/]+$/.test(path))
    return 'solo'
  if (path === '/multi/quickplay')
    return 'quickplay'
  if (/^\/multi\/(?!spectate$|quickplay$)[^/]+$/.test(path))
    return 'lobby'
  return undefined
}

export function getQuoteId(path: string): string | undefined {
  return /^\/solo\/([^/?#]+)/.exec(path)?.[1]
}

export function modeLabel(mode: RaceMode, dailyNumber?: number): string {
  switch (mode) {
    case 'solo':
      return 'Solo'
    case 'daily':
      return dailyNumber
        ? `Daily Quote #${dailyNumber}`
        : 'Daily Quote'
    case 'quickplay':
      return 'Quickplay'
    case 'lobby':
      return 'Lobby'
  }
}

// Solo puts the source in the tab title: "Solo - <title> by <author> | TypeGG"
export function parseTabTitle(title: string): QuoteSource | undefined {
  const page = title.replace(/\s*\|\s*TypeGG$/, '')
  const dash = page.indexOf(' - ')
  if (dash === -1)
    return undefined
  const rest = page.slice(dash + 3)
  const by = rest.lastIndexOf(' by ')
  const source = by > 0
    ? {
        title: rest.slice(0, by).trim(),
        author: rest.slice(by + 4).trim() || undefined,
      }
    : {
        title: rest.trim(),
      }
  return source.title
    ? source
    : undefined
}

// Place among the racers. Racers who already finished keep the order they finished in,
// everyone else is ranked by how far they have typed. Mutates finishOrder.
export function getPlacement(lanes: Lane[], quoteLength: number, finishOrder: string[]): { place: number, of: number } | undefined {
  if (lanes.length < 2 || quoteLength === 0)
    return undefined

  // Anyone crossing the line in the same moment as you goes first: they finished no later
  // than you did
  for (const lane of [
    ...lanes.filter(lane => !lane.you),
    ...lanes.filter(lane => lane.you),
  ]) {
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

  return { place, of: lanes.length }
}

// The finish line for placement. Only the whole quote's length says who has finished,
// since the page holds about ten lines of a long quote. Without it nobody counts as
// finished, and places go by progress, except at your own finish: your typed count is
// then the whole length.
export function finishLine(wholeLength: number | undefined, you: Lane | undefined, finished: boolean): number {
  if (wholeLength)
    return wholeLength
  return finished && you
    ? you.typed
    : Number.POSITIVE_INFINITY
}

export function placementText(placement: { place: number, of: number } | undefined): string | undefined {
  return placement
    ? `${ordinal(placement.place)}/${placement.of}`
    : undefined
}

// "Word 12 of 40 · 128 WPM · 2nd/4". Accuracy waits for the result.
export function racingState({ text, typed, wpm, placement }: {
  text: string
  typed: number
  wpm?: string
  placement?: { place: number, of: number }
}): string {
  const progress = wordProgress(text, typed)
  const speed = rounded(wpm)
  return [
    progress && `Word ${progress.word} of ${progress.of}`,
    // 0 WPM is the HUD before the first word, not a speed
    !!speed && `${speed} WPM`,
    placementText(placement),
  ].filter(Boolean).join(' · ')
}

// `label` is the tag on TypeGG's result card, like "New PB" or "New Top Play"
export function finishedState({ wpm, accuracy, placement, pp, personalBest, label }: {
  wpm?: string | number
  accuracy?: string | number
  placement?: { place: number, of: number }
  pp?: number
  personalBest?: boolean
  label?: string
}): string {
  const speed = rounded(wpm)
  const acc = rounded(accuracy)
  const where = placementText(placement)
  return [
    where
      ? `Finished ${where}`
      : label ?? (personalBest
        ? 'New PB'
        : 'Finished'),
    speed !== undefined && `${speed} WPM`,
    acc !== undefined && `${acc}% acc`,
    pp !== undefined && `${Math.round(pp)} pp`,
  ].filter(Boolean).join(' · ')
}

// "by Hank Green · Book · 2020" for the second line while getting ready
export function sourceByline(source: QuoteSource | undefined): string | undefined {
  if (!source)
    return undefined
  const parts = [
    source.author && `by ${source.author}`,
    source.type,
    source.year && `${source.year}`,
  ].filter(Boolean)
  return parts.length
    ? parts.join(' · ')
    : undefined
}

export function profileSummary(summary: ProfileSummary | undefined): string | undefined {
  if (!summary)
    return undefined
  const parts = [
    summary.globalRank && `#${summary.globalRank.toLocaleString('en-US')} Global`,
    summary.nWpm && `${Math.round(summary.nWpm)} nWPM`,
    summary.level && `Level ${Math.floor(summary.level)}`,
  ].filter(Boolean)
  return parts.length
    ? parts.join(' · ')
    : undefined
}

// "Lobby (1/6)" -> { size: 1, max: 6 }
export function parseCount(text: string | null | undefined): { size: number, max: number } | undefined {
  const match = /(\d+)\s*\/\s*(\d+)/.exec(text ?? '')
  if (!match)
    return undefined
  const size = Number(match[1])
  const max = Number(match[2])
  return max > 0 && size <= max
    ? { size, max }
    : undefined
}

// TypeGG's daily quote resets at midnight UTC, so the date the API wants is the UTC date
export function utcDate(now: Date): string {
  return now.toISOString().slice(0, 10)
}

export interface BrowsingPage {
  details: string
  state?: string
  // What the page is about, used to fetch an avatar or a cover for the big image
  username?: string
  quoteId?: string
  url?: string
}

// The status for every page that isn't a race. Things only the page knows, like a news
// headline, come in through `read`.
export function getBrowsingPage(
  path: string,
  read: { heading?: string, tab?: string, ownUsername?: string },
): BrowsingPage {
  const segments = path.split('/').filter(Boolean).map(decodeURIComponent)

  if (path === '/')
    return { details: 'Idling' }
  if (segments[0] === 'multi' && segments[1] === 'spectate' && segments[2])
    return { details: `Spectating ${segments[2]}`, username: segments[2], url: `${SITE}/user/${encodeURIComponent(segments[2])}` }
  if (path === '/multi')
    return { details: 'Browsing multiplayer lobbies' }
  if (segments[0] === 'quotes')
    return { details: 'Browsing quotes' }
  if (segments[0] === 'leaderboard')
    return { details: 'Viewing leaderboards', state: read.heading }
  if (segments[0] === 'user' && segments[1]) {
    const username = segments[1]
    const own = !!read.ownUsername && username.toLowerCase() === read.ownUsername.toLowerCase()
    return {
      details: own
        ? 'Viewing their own profile'
        : `Viewing ${username}'s profile`,
      state: read.tab,
      username,
      url: `${SITE}/user/${encodeURIComponent(username)}`,
    }
  }
  if (segments[0] === 'news' && segments[1])
    return { details: 'Reading news', state: read.heading }
  if (segments[0] === 'news')
    return { details: 'Browsing news' }
  if (segments[0] === 'championship')
    return { details: `Viewing the ${read.heading ?? 'TypeGG Championship'}` }
  if (segments[0] === 'plus')
    return { details: 'Viewing GG+' }
  if (segments[0] === 'login')
    return { details: 'Logging in' }
  if (segments[0] === 'register')
    return { details: 'Signing up' }
  return { details: 'Browsing TypeGG' }
}

// TypeGG's file links take a `thumb` size. Only the sizes TypeGG makes are honoured, any
// other returns the original file. With no size the link points at the original.
export function thumbUrl(url: string, size?: '256x256' | '256x256f'): string {
  const parsed = new URL(url, 'https://api.typegg.io')
  parsed.search = ''
  if (size)
    parsed.searchParams.set('thumb', size)
  return parsed.href
}

// What decides whether the racing line is rewritten
export function racingKey({ text, typed, placement, hasStats }: {
  text: string
  typed: number
  placement?: { place: number, of: number }
  hasStats: boolean
}): string {
  // Reaching the last word isn't a change. The finish comes a moment later, and an update
  // just before it would only use up what the finish needs.
  const progress = wordProgress(text, typed)
  const word = progress && Math.min(progress.word, Math.max(1, progress.of - 1))
  return [
    word,
    placementText(placement),
    hasStats,
  ].join('|')
}

// Discord only lets a status change a few times every 20 seconds (5 is the most cited
// figure), and PreMiD sends the newest one once its rate limit allows. Mid-race changes
// matter least, so they wait at least this long. Any 20 seconds of a race then holds 3
// of them at most, which leaves room for the finish to go out straight away.
export const RACING_REFRESH_MS = 7000

// The line from the start of a race usually has no speed yet, so the one after it comes
// sooner. Every line after that waits RACING_REFRESH_MS.
export const FIRST_REFRESH_MS = 3000

export interface RacingLine {
  key: string
  text: string
  at: number
  // 1 for the line sent at the start of the race, 2 for the next, and so on
  count: number
}

export function shouldRefreshRacing(previous: RacingLine | undefined, key: string, now: number): boolean {
  if (!previous)
    return true
  // The first line goes out the moment the race starts, even before the HUD has a speed
  const wait = previous.count === 1
    ? FIRST_REFRESH_MS
    : RACING_REFRESH_MS
  return previous.key !== key && now - previous.at >= wait
}

// `best` is TypeGG's word that the race is the player's best on that quote: the PB tag on
// its result card, or the race showing up in the API's best-per-quote list. A first try is
// always its own best, so it only counts as a new PB when they had a score there before.
// Unknown counts as no, rather than claim a PB that isn't one.
export function isNewPersonalBest({ solo, best, hadScore }: {
  solo: boolean
  best: boolean
  hadScore: boolean | undefined
}): boolean {
  return solo && best && hadScore === true
}

// The tag on TypeGG's result card: "New PB!", "New Top Play!" or "New Top Speed!". TypeGG
// only says New PB when there was an earlier score on the quote to beat.
export function cardLabel(tag: string | undefined): string | undefined {
  return tag?.replace(/!+$/, '').trim() || undefined
}

// Close enough to the finish that a mid-race update isn't worth it: the finish is coming
// anyway, and on a short race the update would only use up what the finish needs
export const FINISH_SOON_MS = 4000

export function finishingSoon({ typed, length, elapsedMs }: { typed: number, length: number, elapsedMs: number }): boolean {
  if (typed <= 0 || length <= 0 || elapsedMs <= 0)
    return false
  return (length - typed) * (elapsedMs / typed) < FINISH_SOON_MS
}

// The pp on TypeGG's result card, "1,069.88" -> 1069.88
export function parsePoints(text: string | undefined): number | undefined {
  const number = Number.parseFloat((text ?? '').replace(/,/g, ''))
  return Number.isFinite(number) && number >= 0
    ? number
    : undefined
}

// Whether there was a score to beat. A race finished on this page counts even before
// TypeGG's API has caught up with it, which matters when you restart straight away.
export function hadEarlierScore({ finishedHereBefore, earlierBest }: {
  finishedHereBefore: boolean
  earlierBest: object | null | undefined
}): boolean | undefined {
  if (finishedHereBefore)
    return true
  return earlierBest === undefined
    ? undefined
    : earlierBest !== null
}

// A finished race by quote and speed, "q:114.18" for 114.18 WPM, whether the speed comes
// from the result card ("114.18 WPM") or the API (114.18)
export function resultKey(quoteId: string, wpm: string | number | undefined): string {
  const speed = typeof wpm === 'number'
    ? wpm
    : Number.parseFloat(wpm ?? '')
  return `${quoteId}:${Number.isFinite(speed)
    ? speed.toFixed(2)
    : '?'}`
}

// Whether an API race is one whose result was already read off the card: same quote and
// speed, and finished by the time the card was read. TypeGG's clock and this computer's
// can differ by a few seconds, and races are further apart than that.
export function readOffCard(readAt: number | undefined, finished: string): boolean {
  return readAt !== undefined && Date.parse(finished) <= readAt + 5000
}

// Whether the newest race on a profile is the one that just finished. The API takes a
// moment to list a race, and until then it still shows an older one: the best you had
// before, or a race already matched on this page. Those are skipped, and the speed has to
// match the result screen, so an older race on the same quote is never taken for this one.
export function isSameRace(race: { raceId: string, quoteId: string, wpm?: number }, { quoteId, wpm, skip }: {
  quoteId: string
  wpm?: string
  skip: ReadonlySet<string>
}): boolean {
  if (race.quoteId !== quoteId || skip.has(race.raceId))
    return false
  const shown = Number.parseFloat(wpm ?? '')
  return Number.isNaN(shown) || race.wpm === undefined || Math.abs(race.wpm - shown) < 0.05
}
