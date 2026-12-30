import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildPageActivity, countLibraryItems } from '../pages/browsing.js'
import { buildCodestoActivity } from '../pages/codesto.js'
import { getPomodoroState } from '../pages/pomodoro.js'
import { extractChapter, parseCount } from '../pages/reader.js'
import { buildRoomActivity } from '../pages/rooms.js'
import { getSectionState } from '../pages/section.js'
import { extractEpisode, getAnimeTitle, getChannelLogo, getEpisode, stripEpisode } from '../pages/watch.js'
import { distinctParts } from './activity.js'
import { latinDigits, prettify, safeDecode, safely, titleName } from './dom.js'

describe('numbers in any language', () => {
  it('converts Arabic digits and the decimal separator', () => {
    expect(latinDigits('الحلقة ١٢')).toBe('الحلقة 12')
    expect(latinDigits('٣٫٥')).toBe('3.5')
  })

  it('reads episodes, including decimals and Arabic text', () => {
    expect(extractEpisode('Episode 12.5')).toBe('12.5')
    expect(extractEpisode('الحلقة ٥')).toBe('5')
    expect(extractEpisode('S1E7')).toBe('7')
    expect(extractEpisode('Series')).toBeUndefined()
  })

  it('ignores empty or invalid episode query values', () => {
    vi.stubGlobal('document', {
      location: {
        pathname: '/anisto/watch/test/show',
        search: '?ep=&episode=3',
      },
      title: 'Storm Tempest',
      querySelector: () => null,
    })

    expect(getEpisode()).toBe('3')
  })

  it('reads chapters', () => {
    expect(extractChapter('Chapter 3.5')).toBe('3.5')
    expect(extractChapter('الفصل ٣')).toBe('3')
  })

  it('reads "3 of 10" counts', () => {
    expect(parseCount('12 of 340')).toEqual({ partySize: 12, maxPartySize: 340 })
    expect(parseCount('١٢ من ٣٤٠')).toEqual({ partySize: 12, maxPartySize: 340 })
    expect(parseCount('0 of 10')).toBeUndefined()
    expect(parseCount('Chapter 5')).toBeUndefined()
  })
})

describe('titles and text', () => {
  it('removes the episode suffix from a title', () => {
    expect(stripEpisode('Series - Episode 12.5')).toBe('Series')
    expect(stripEpisode('Naruto - الحلقة ٥')).toBe('Naruto')
    expect(stripEpisode('Series - storm')).toBe('Series')
  })

  it('turns slugs into names and decodes URL text safely', () => {
    expect(prettify('kaoru-hana-wa-rin-to-saku')).toBe('Kaoru Hana Wa Rin To Saku')
    expect(safeDecode('caf%C3%A9')).toBe('café')
    expect(safeDecode('%E0%A4%A')).toBe('%E0%A4%A')
  })

  it('does not repeat the show title in a status line', () => {
    expect(distinctParts('Marrow', [
      'Marrow',
      'Episode 2',
      'episode 2',
      'Room',
    ])).toBe('Episode 2 • Room')
    expect(distinctParts(undefined, [undefined, 'A'])).toBe('A')
  })
})

describe('optional workspace and browsing details', () => {
  it('hides identifying details without removing buttons', () => {
    const codesto = buildCodestoActivity(
      {
        project: 'Secret Project',
        file: 'private.ts',
        running: false,
        url: 'https://stormy.rest/codesto/p/123',
      },
      false,
      false,
    )
    const search = buildPageActivity(
      {
        name: 'Anime',
        url: 'https://stormy.rest/anisto/search?q=private&query=secret&search=other&page=2',
        kind: 'search',
        subject: 'private',
      },
      false,
      false,
    )
    const room = buildRoomActivity(
      {
        joined: false,
        name: 'Private Room',
        title: 'Private Show',
        members: 8,
        url: 'https://stormy.rest/r/12345678',
      },
      false,
      false,
    )

    expect(codesto).toMatchObject({
      details: 'Editing a file',
      state: 'Codesto',
      buttons: [
        { label: 'Open Project' },
      ],
    })
    expect(search).toMatchObject({
      details: 'Searching Storm Tempest',
      state: 'Storm Tempest',
      buttons: [
        { label: 'View Results' },
      ],
    })
    expect(search.buttons?.[0]?.url).toBe('https://stormy.rest/anisto/search?page=2')
    expect(room).toMatchObject({
      details: 'Joining a watch party',
      state: 'Roomsto',
      buttons: [
        { label: 'Join Room' },
      ],
    })
    expect(room).not.toHaveProperty('party')
  })

  it('keeps search terms in the results link when details are enabled', () => {
    const search = buildPageActivity(
      {
        name: 'Anime',
        url: 'https://stormy.rest/anisto/search?q=private',
        kind: 'search',
        subject: 'private',
      },
      false,
      true,
    )

    expect(search.buttons?.[0]?.url).toBe('https://stormy.rest/anisto/search?q=private')
  })

  it('removes search terms from library links while details are hidden', () => {
    const library = buildPageActivity(
      {
        name: 'Anime',
        url: 'https://stormy.rest/anisto/library?q=private&page=2',
        kind: 'library',
        subject: '3 titles',
      },
      false,
      false,
    )
    const detailedLibrary = buildPageActivity(
      {
        name: 'Anime',
        url: 'https://stormy.rest/anisto/library?q=private&page=2',
        kind: 'library',
        subject: '3 titles',
      },
      false,
      true,
    )
    const plainLibrary = buildPageActivity(
      {
        name: 'Anime',
        url: 'https://stormy.rest/anisto/library',
        kind: 'library',
      },
      false,
      false,
    )

    expect(library.buttons?.[0]?.url).toBe('https://stormy.rest/anisto/library?page=2')
    expect(detailedLibrary.buttons?.[0]?.url).toBe('https://stormy.rest/anisto/library?q=private&page=2')
    expect(plainLibrary.buttons?.[0]?.url).toBe('https://stormy.rest/anisto/library')
  })

  it('does not publish room member counts with privacy mode enabled', () => {
    const room = buildRoomActivity(
      {
        joined: true,
        name: 'Private Room',
        members: 8,
        url: 'https://stormy.rest/r/12345678',
      },
      true,
      true,
    )

    expect(room).not.toHaveProperty('party')
  })
})

describe('title section artwork', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps the cover on a title page', () => {
    const pageUrl = 'https://stormy.rest/anisto/title/source/series'
    const cover = '/covers/series.jpg'

    vi.stubGlobal('document', {
      location: {
        pathname: '/anisto/title/source/series',
        href: pageUrl,
      },
      title: 'Storm Tempest',
      querySelector: (selector: string) => {
        if (selector === 'meta[property="og:image"]') {
          return {
            getAttribute: () => cover,
          }
        }

        return null
      },
    })

    expect(getSectionState()).toMatchObject({
      details: 'Viewing Series',
      state: 'Anime • Source',
      image: new URL(cover, pageUrl).href,
    })
  })
})

describe('name from the page title', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps the spaces of a name and ignores generic titles', () => {
    vi.stubGlobal('document', { title: 'حيدر عبد الائمه · الرياضيات · storm' })
    expect(titleName()).toBe('حيدر عبد الائمه')

    vi.stubGlobal('document', { title: 'storm' })
    expect(titleName()).toBeUndefined()
    vi.stubGlobal('document', { title: 'Storm Tempest' })
    expect(titleName()).toBeUndefined()
  })

  it('rejects missing-source titles', () => {
    vi.stubGlobal('document', {
      title: 'Storm Tempest',
      querySelector: (selector: string) => {
        if (selector === 'meta[property="og:title"]') {
          return {
            getAttribute: () => 'This source isn\'t here anymore',
          }
        }
        return null
      },
      querySelectorAll: () => [],
    })

    expect(getAnimeTitle()).toBeUndefined()
  })
})

describe('study timer', () => {
  afterEach(() => vi.unstubAllGlobals())

  /** Pretends to be a page at `path` whose tab remembers `timer`. */
  function openPage(path: string, timer: unknown): void {
    vi.stubGlobal('document', {
      location: { pathname: path, href: `https://stormy.rest${path}` },
    })
    vi.stubGlobal('sessionStorage', {
      getItem: () => JSON.stringify(timer),
    })
  }

  it('ignores a paused or finished timer and other pages', () => {
    openPage('/plansto/study', { phase: 'focus', endsAt: null, round: 0 })
    expect(getPomodoroState()).toBeUndefined()

    openPage('/plansto/study', { phase: 'focus', endsAt: Date.now() - 1000, round: 0 })
    expect(getPomodoroState()).toBeUndefined()

    openPage('/anisto', { phase: 'focus', endsAt: Date.now() + 600_000, round: 0 })
    expect(getPomodoroState()).toBeUndefined()
  })

  it('names the break phases and Plansto', () => {
    openPage('/plansto/study', { phase: 'long', endsAt: Date.now() + 600_000, round: 0 })

    expect(getPomodoroState()).toMatchObject({
      phase: 'long',
      area: 'Plansto',
      session: undefined,
      length: 900,
    })
  })
})

describe('robustness', () => {
  it('returns undefined instead of throwing', () => {
    expect(safely(() => 5)).toBe(5)
    expect(safely(() => {
      throw new Error('page changed')
    })).toBeUndefined()
  })
})

describe('library and channel pages', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('counts the saved titles, preferring the saved section', () => {
    const list = (n: number): unknown => ({
      querySelectorAll: () => ({ length: n }),
    })

    vi.stubGlobal('document', {
      querySelector: (selector: string) => selector.includes('saved-title')
        ? list(12)
        : list(3),
    })
    expect(countLibraryItems()).toBe(12)

    vi.stubGlobal('document', {
      querySelector: (selector: string) => selector.includes('saved-title')
        ? null
        : list(3),
    })
    expect(countLibraryItems()).toBe(3)

    vi.stubGlobal('document', {
      querySelector: () => null,
    })
    expect(countLibraryItems()).toBe(0)
  })

  it('finds no channel logo when the page has none', async () => {
    vi.stubGlobal('document', {
      location: { href: 'https://stormy.rest/tvsto/watch/s/c' },
      querySelectorAll: () => [],
    })
    await expect(getChannelLogo()).resolves.toBeUndefined()
  })
})
