import { describe, expect, it } from 'vitest'
import {
  cardLabel,
  clip,
  finishedState,
  finishingSoon,
  finishLine,
  FIRST_REFRESH_MS,
  getBrowsingPage,
  getPlacement,
  getQuoteId,
  getRaceMode,
  hadEarlierScore,
  isNewPersonalBest,
  isSameRace,
  modeLabel,
  ordinal,
  parseCount,
  parsePoints,
  parseTabTitle,
  profileSummary,
  quoteText,
  RACING_REFRESH_MS,
  racingKey,
  racingState,
  readOffCard,
  resultKey,
  rounded,
  shouldRefreshRacing,
  sourceByline,
  thumbUrl,
  utcDate,
  wordProgress,
} from './typegg.js'

describe('numbers', () => {
  it('writes ordinals, including the teens', () => {
    expect([
      1,
      2,
      3,
      4,
      11,
      12,
      13,
      21,
      22,
      23,
      101,
      111,
      112,
    ].map(ordinal))
      .toEqual([
        '1st',
        '2nd',
        '3rd',
        '4th',
        '11th',
        '12th',
        '13th',
        '21st',
        '22nd',
        '23rd',
        '101st',
        '111th',
        '112th',
      ])
  })

  it('rounds to whole numbers', () => {
    expect(rounded('121.26')).toBe(121)
    expect(rounded('127.95 WPM')).toBe(128)
    expect(rounded('99.5%')).toBe(100)
    expect(rounded(94.391)).toBe(94)
    expect(rounded('n/a')).toBeUndefined()
    expect(rounded(undefined)).toBeUndefined()
  })

  it('counts which word you are on', () => {
    const quote = 'As far as I can tell'
    expect(wordProgress(quote, 0)).toEqual({ word: 1, of: 6 })
    expect(wordProgress(quote, 1)).toEqual({ word: 1, of: 6 })
    // On the space after a word you're still on that word
    expect(wordProgress(quote, 2)).toEqual({ word: 1, of: 6 })
    expect(wordProgress(quote, 3)).toEqual({ word: 2, of: 6 })
    expect(wordProgress(quote, 7)).toEqual({ word: 3, of: 6 })
    expect(wordProgress(quote, quote.length)).toEqual({ word: 6, of: 6 })
    expect(wordProgress(quote, 999)).toEqual({ word: 6, of: 6 })
    expect(wordProgress('', 0)).toBeUndefined()
  })

  it('clips long text to Discord\'s 128 characters', () => {
    const long = 'x'.repeat(200)
    expect(clip(long)).toHaveLength(128)
    expect(clip(long).endsWith('…')).toBe(true)
    expect(clip('short')).toBe('short')
  })
})

describe('pages and modes', () => {
  it('knows which paths are races', () => {
    expect(getRaceMode('/solo/afaictt_7367')).toBe('solo')
    expect(getRaceMode('/multi/quickplay')).toBe('quickplay')
    expect(getRaceMode('/multi/TZ4CPB')).toBe('lobby')
    expect(getRaceMode('/multi')).toBeUndefined()
    expect(getRaceMode('/multi/spectate/joshu')).toBeUndefined()
    expect(getRaceMode('/solo')).toBeUndefined()
    expect(getRaceMode('/quotes')).toBeUndefined()
  })

  it('reads the quote id from a solo path', () => {
    expect(getQuoteId('/solo/afaictt_7367')).toBe('afaictt_7367')
    expect(getQuoteId('/multi/quickplay')).toBeUndefined()
  })

  it('labels the daily quote with its number', () => {
    expect(modeLabel('daily', 456)).toBe('Daily Quote #456')
    expect(modeLabel('daily')).toBe('Daily Quote')
    expect(modeLabel('quickplay')).toBe('Quickplay')
  })

  it('reads the source from a solo tab title', () => {
    expect(parseTabTitle('Solo - A Beautifully Foolish Endeavor by Hank Green | TypeGG'))
      .toEqual({ title: 'A Beautifully Foolish Endeavor', author: 'Hank Green' })
    // Only the last " by " splits, titles can contain the word too
    expect(parseTabTitle('Solo - Stand by Me by Stephen King | TypeGG'))
      .toEqual({ title: 'Stand by Me', author: 'Stephen King' })
    expect(parseTabTitle('Solo - Untitled | TypeGG')).toEqual({ title: 'Untitled' })
    expect(parseTabTitle('Quickplay | TypeGG')).toBeUndefined()
  })

  it('reads lobby counts', () => {
    expect(parseCount('(1/6)')).toEqual({ size: 1, max: 6 })
    expect(parseCount('Lobby ( 3 / 8 )')).toEqual({ size: 3, max: 8 })
    expect(parseCount('(7/6)')).toBeUndefined()
    expect(parseCount(undefined)).toBeUndefined()
  })

  it('asks TypeGG for image sizes it makes', () => {
    // No file extension, so pmd's asset check doesn't try to size it as a 512x512 asset
    const avatar = 'https://api.typegg.io/api/files/users/abc123/avatar'
    expect(thumbUrl(avatar, '256x256')).toBe(`${avatar}?thumb=256x256`)
    // A cover from a quote card already has a size on it
    expect(thumbUrl(`${avatar}?thumb=512x512f`)).toBe(avatar)
    expect(thumbUrl(`${avatar}?thumb=512x512f`, '256x256f')).toBe(`${avatar}?thumb=256x256f`)
  })

  it('uses the UTC date for the daily quote', () => {
    expect(utcDate(new Date('2026-12-20T23:30:00-05:00'))).toBe('2026-12-21')
  })
})

describe('placement', () => {
  const lanes = (typed: Record<string, number>, you = 'me') =>
    Object.entries(typed).map(([user, count]) => ({ user, typed: count, you: user === you }))

  it('ranks by progress while nobody has finished', () => {
    const order: string[] = []
    expect(getPlacement(lanes({ me: 50, a: 80, b: 20 }), 100, order)).toEqual({ place: 2, of: 3 })
    expect(order).toEqual([])
  })

  it('keeps the order people finished in', () => {
    const order: string[] = []
    getPlacement(lanes({ me: 60, a: 100, b: 90 }), 100, order)
    getPlacement(lanes({ me: 100, a: 100, b: 95 }), 100, order)
    expect(order).toEqual(['a', 'me'])
    // b finishing later doesn't push me down
    expect(getPlacement(lanes({ me: 100, a: 100, b: 100 }), 100, order)).toEqual({ place: 2, of: 3 })
  })

  it('places finished racers ahead of anyone still typing', () => {
    const order = ['a']
    expect(getPlacement(lanes({ me: 99, a: 100, b: 98 }), 100, order)).toEqual({ place: 2, of: 3 })
  })

  it('has no placement alone or without a quote', () => {
    expect(getPlacement(lanes({ me: 10 }), 100, [])).toBeUndefined()
    expect(getPlacement(lanes({ me: 10, a: 5 }), 0, [])).toBeUndefined()
  })
})

describe('race text', () => {
  it('writes a short racing line', () => {
    const text = 'As far as I can tell'
    expect(racingState({
      text,
      typed: 7,
      wpm: '71.4',
      placement: { place: 3, of: 3 },
    }))
      .toBe('Word 3 of 6 · 71 WPM · 3rd/3')
    expect(racingState({ text, typed: 7, wpm: '71.4' })).toBe('Word 3 of 6 · 71 WPM')
    expect(racingState({ text, typed: 0, wpm: '0' })).toBe('Word 1 of 6')
    expect(racingState({ text: '', typed: 0 })).toBe('')
  })

  it('only rewrites the racing line on a new word or placement', () => {
    const text = 'As far as I can tell'
    const at = (typed: number, place = 2) => racingKey({
      text,
      typed,
      placement: { place, of: 4 },
      hasStats: true,
    })
    expect(at(3)).toBe(at(5))
    expect(at(3)).not.toBe(at(7))
    expect(at(3)).not.toBe(at(3, 1))
    // Word 5 of 6 and word 6 of 6 are the same, the finish follows
    expect(at(13)).toBe(at(16))
    expect(racingKey({ text, typed: 0, hasStats: false })).not.toBe(racingKey({ text, typed: 0, hasStats: true }))
  })

  it('waits a few seconds between racing lines', () => {
    const line = (key: string, at: number, count = 2) => ({ key, text: '', at, count })
    expect(shouldRefreshRacing(undefined, 'a', 0)).toBe(true)
    expect(shouldRefreshRacing(line('a', 0), 'a', 60_000)).toBe(false)
    expect(shouldRefreshRacing(line('a', 0), 'b', RACING_REFRESH_MS - 1)).toBe(false)
    expect(shouldRefreshRacing(line('a', 0), 'b', RACING_REFRESH_MS)).toBe(true)
    // After the line from the start of the race, the next one comes sooner
    expect(shouldRefreshRacing(line('a', 0, 1), 'b', FIRST_REFRESH_MS - 1)).toBe(false)
    expect(shouldRefreshRacing(line('a', 0, 1), 'b', FIRST_REFRESH_MS)).toBe(true)
  })

  it('writes the finished line with whole numbers and pp', () => {
    expect(finishedState({
      wpm: '102.99 WPM',
      accuracy: '94.39%',
      placement: { place: 1, of: 3 },
      pp: 512.4,
    }))
      .toBe('Finished 1st/3 · 103 WPM · 94% acc · 512 pp')
    expect(finishedState({ wpm: '123.40', accuracy: '100.00%' }))
      .toBe('Finished · 123 WPM · 100% acc')
    expect(finishedState({
      wpm: '130',
      accuracy: '99',
      pp: 610,
      personalBest: true,
    }))
      .toBe('New PB · 130 WPM · 99% acc · 610 pp')
  })

  it('only calls a race a new PB when there was an earlier score to beat', () => {
    expect(isNewPersonalBest({ solo: true, best: true, hadScore: true })).toBe(true)
    // A first try on a quote is always its own best
    expect(isNewPersonalBest({ solo: true, best: true, hadScore: false })).toBe(false)
    // The check hadn't answered in time
    expect(isNewPersonalBest({ solo: true, best: true, hadScore: undefined })).toBe(false)
    expect(isNewPersonalBest({ solo: true, best: false, hadScore: true })).toBe(false)
    expect(isNewPersonalBest({ solo: false, best: true, hadScore: true })).toBe(false)
  })

  it('knows there was a score to beat, even before the API catches up', () => {
    expect(hadEarlierScore({
      finishedHereBefore: false,
      earlierBest: { raceId: 'r1' },
    })).toBe(true)
    expect(hadEarlierScore({ finishedHereBefore: false, earlierBest: null })).toBe(false)
    expect(hadEarlierScore({ finishedHereBefore: false, earlierBest: undefined })).toBeUndefined()
    // Finished on this page a moment ago, the API still says never raced
    expect(hadEarlierScore({ finishedHereBefore: true, earlierBest: null })).toBe(true)
  })

  it('only takes the newest race on a profile for the race that just finished', () => {
    const race = { raceId: 'r2', quoteId: 'q', wpm: 131.27 }
    expect(isSameRace(race, {
      quoteId: 'q',
      wpm: '131.27 WPM',
      skip: new Set(),
    })).toBe(true)
    expect(isSameRace(race, {
      quoteId: 'other',
      wpm: '131.27 WPM',
      skip: new Set(),
    })).toBe(false)
    // A different speed is a different race
    expect(isSameRace(race, {
      quoteId: 'q',
      wpm: '128.40 WPM',
      skip: new Set(),
    })).toBe(false)
    // Without a speed on screen it falls back to the skipped races
    expect(isSameRace(race, {
      quoteId: 'q',
      skip: new Set(),
    })).toBe(true)
  })

  it('reports two PBs in a row on the same quote with their own pp', () => {
    const matched = new Set<string>()
    const first = {
      raceId: 'r1',
      quoteId: 'q',
      wpm: 120.5,
      pp: 300,
    }
    const second = {
      raceId: 'r2',
      quoteId: 'q',
      wpm: 125.1,
      pp: 320,
    }
    // First PB: the API lists it, so it's matched
    expect(isSameRace(first, { quoteId: 'q', wpm: '120.50', skip: matched })).toBe(true)
    matched.add(first.raceId)
    // Second race finishes while the API still lists the first one: not taken for it
    expect(isSameRace(first, { quoteId: 'q', wpm: '125.10', skip: matched })).toBe(false)
    // A moment later the API lists the second one
    expect(isSameRace(second, { quoteId: 'q', wpm: '125.10', skip: matched })).toBe(true)
    expect(isNewPersonalBest({
      solo: true,
      best: true,
      hadScore: hadEarlierScore({ finishedHereBefore: true, earlierBest: null }),
    })).toBe(true)
  })

  it('counts words over the whole quote, not the lines on the page', () => {
    const whole = 'one two three four five six seven eight nine ten'
    const onPage = 'six seven eight nine ten'
    expect(quoteText(whole, onPage)).toBe(whole)
    // Until the API answers, the page stands in
    expect(quoteText(undefined, onPage)).toBe(onPage)
    // 30 typed counts from the start of the whole quote: word 7 of 10, not past the end of 5
    expect(wordProgress(quoteText(whole, onPage), 30)).toEqual({ word: 7, of: 10 })
  })

  it('only counts racers as finished at the end of the whole quote', () => {
    const you = { user: 'me', typed: 406, you: true }
    expect(finishLine(406, you, false)).toBe(406)
    // Without the whole quote, nobody is finished early...
    expect(finishLine(undefined, you, false)).toBe(Number.POSITIVE_INFINITY)
    // ...and at your own finish your typed count is the whole length
    expect(finishLine(undefined, you, true)).toBe(406)
    // A racer past the ten lines on the page isn't finished
    const lanes = [
      { user: 'a', typed: 360, you: false },
      { user: 'me', typed: 200, you: true },
    ]
    const order: string[] = []
    expect(getPlacement(lanes, finishLine(undefined, lanes[1], false), order)).toEqual({ place: 2, of: 2 })
    expect(order).toEqual([])
  })

  it('puts a racer who crosses the line in the same moment ahead of you', () => {
    const order: string[] = []
    const lanes = [
      { user: 'me', typed: 50, you: true },
      { user: 'b', typed: 50, you: false },
    ]
    expect(getPlacement(lanes, 50, order)).toEqual({ place: 2, of: 2 })
    expect(order).toEqual(['b', 'me'])
  })

  it('uses the tag on TypeGG\'s result card', () => {
    expect(cardLabel('New PB!')).toBe('New PB')
    expect(cardLabel('New Top Play!')).toBe('New Top Play')
    expect(cardLabel('')).toBeUndefined()
    expect(finishedState({
      wpm: '114.18 WPM',
      accuracy: '93.44%',
      pp: 426,
      label: 'New PB',
    }))
      .toBe('New PB · 114 WPM · 93% acc · 426 pp')
    // A place comes first in multiplayer
    expect(finishedState({
      wpm: '114',
      placement: { place: 2, of: 4 },
      label: 'New PB',
    }))
      .toBe('Finished 2nd/4 · 114 WPM')
  })

  it('skips a mid-race update when the finish is a few seconds away', () => {
    // 5.5 second race, 3 seconds in: about 2.5 seconds left
    expect(finishingSoon({ typed: 110, length: 200, elapsedMs: 3000 })).toBe(true)
    // 20 second race, 10 seconds in
    expect(finishingSoon({ typed: 100, length: 200, elapsedMs: 10_000 })).toBe(false)
    // Nothing typed yet, no speed to go on
    expect(finishingSoon({ typed: 0, length: 200, elapsedMs: 1000 })).toBe(false)
  })

  it('keys a result the same from the card and from the API', () => {
    expect(resultKey('q', '114.18 WPM')).toBe(resultKey('q', 114.18))
    expect(resultKey('q', '114.18 WPM')).not.toBe(resultKey('q', 114.2))
    expect(resultKey('q', undefined)).toBe('q:?')
  })

  it('skips an API race already read off the card, but not a later one at the same speed', () => {
    const readAt = Date.parse('2026-12-21T15:00:01Z')
    // The race the card showed, finished a moment before the card was read
    expect(readOffCard(readAt, '2026-12-21T15:00:00Z')).toBe(true)
    // A later race on the same quote at the same speed
    expect(readOffCard(readAt, '2026-12-21T15:00:40Z')).toBe(false)
    expect(readOffCard(undefined, '2026-12-21T15:00:00Z')).toBe(false)
  })

  it('reads the pp off the result card', () => {
    expect(parsePoints('1,069.88')).toBe(1069.88)
    expect(parsePoints('512')).toBe(512)
    expect(parsePoints(undefined)).toBeUndefined()
    expect(parsePoints('Log in to see your pp score')).toBeUndefined()
  })

  it('stays under Discord\'s limit even with every part', () => {
    const line = finishedState({
      wpm: '999.99',
      accuracy: '99.99',
      placement: { place: 12, of: 12 },
      pp: 1234.5,
    })
    expect(line.length).toBeLessThanOrEqual(128)
  })

  it('writes the source byline', () => {
    expect(sourceByline({
      title: 'Infinite Jest',
      author: 'David Foster Wallace',
      type: 'Book',
      year: 1996,
    }))
      .toBe('by David Foster Wallace · Book · 1996')
    expect(sourceByline({ title: 'Untitled' })).toBeUndefined()
    expect(sourceByline(undefined)).toBeUndefined()
  })

  it('summarises a profile', () => {
    expect(profileSummary({ globalRank: 1234, nWpm: 232.87, level: 47.84 })).toBe('#1,234 Global · 233 nWPM · Level 47')
    expect(profileSummary({ level: 3.2 })).toBe('Level 3')
    expect(profileSummary({})).toBeUndefined()
  })
})

describe('browsing', () => {
  it('describes each page', () => {
    expect(getBrowsingPage('/', {}).details).toBe('Idling')
    expect(getBrowsingPage('/quotes', {}).details).toBe('Browsing quotes')
    expect(getBrowsingPage('/multi', {}).details).toBe('Browsing multiplayer lobbies')
    expect(getBrowsingPage('/leaderboard/nwpm', { heading: 'nWPM Global · All Layouts' }))
      .toEqual({ details: 'Viewing leaderboards', state: 'nWPM Global · All Layouts' })
    expect(getBrowsingPage('/news', {}).details).toBe('Browsing news')
    expect(getBrowsingPage('/news/tggc26-results', { heading: 'joshu Wins' }))
      .toEqual({ details: 'Reading news', state: 'joshu Wins' })
    expect(getBrowsingPage('/championship/2026', { heading: 'TypeGG Championship 2026' }).details)
      .toBe('Viewing the TypeGG Championship 2026')
    expect(getBrowsingPage('/plus', {}).details).toBe('Viewing GG+')
    expect(getBrowsingPage('/settings', {}).details).toBe('Browsing TypeGG')
  })

  it('names the profile and links to it', () => {
    expect(getBrowsingPage('/user/joshu/stats', { tab: 'Stats' })).toEqual({
      details: 'Viewing joshu\'s profile',
      state: 'Stats',
      username: 'joshu',
      url: 'https://typegg.io/user/joshu',
    })
  })

  it('recognises your own profile whatever the case', () => {
    expect(getBrowsingPage('/user/Gov.Us', { ownUsername: 'gov.us' }).details).toBe('Viewing their own profile')
  })

  it('shows who is being spectated', () => {
    expect(getBrowsingPage('/multi/spectate/joshu', {})).toMatchObject({ details: 'Spectating joshu', username: 'joshu' })
  })
})
