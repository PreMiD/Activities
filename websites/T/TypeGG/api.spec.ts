import { afterEach, describe, expect, it, vi } from 'vitest'
import { earlierBestSoFar, peekEarlierBest } from './api.js'

// TypeGG's answers to /users/{user}/quotes/{quote}, as seen from the real API
function answer(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))
}

// peek never waits: the first call starts the request, a later one reads the answer
async function settle<T>(read: () => T): Promise<T> {
  read()
  await new Promise(resolve => setTimeout(resolve, 0))
  return read()
}

describe('earlier best on a quote', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('gives the earlier best race when there is one', async () => {
    answer(200, {
      races: 4,
      globalRank: 40,
      bestRace: { raceId: 'r1' },
    })
    expect(await settle(() => peekEarlierBest('someone', 'afaictt_7367', 'a'))).toEqual({ raceId: 'r1' })
  })

  it('is null when TypeGG says the player has not raced the quote', async () => {
    answer(404, { data: {}, message: 'User has not raced this quote.', status: 404 })
    expect(await settle(() => peekEarlierBest('someone', 'afaictt_7367', 'b'))).toBeNull()
  })

  it('stays unknown when the request fails', async () => {
    answer(500, {})
    expect(await settle(() => peekEarlierBest('someone', 'afaictt_7367', 'c'))).toBeUndefined()
  })

  it('asks once per race', async () => {
    answer(200, { races: 1 })
    await settle(() => peekEarlierBest('someone', 'afaictt_7367', 'd'))
    await settle(() => peekEarlierBest('someone', 'afaictt_7367', 'd'))
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('reads the answer after the finish without asking again', async () => {
    answer(200, {
      races: 2,
      bestRace: { raceId: 'r9' },
    })
    expect(earlierBestSoFar('someone', 'afaictt_7367', 'e')).toEqual({ value: undefined, pending: false })
    peekEarlierBest('someone', 'afaictt_7367', 'e')
    expect(earlierBestSoFar('someone', 'afaictt_7367', 'e').pending).toBe(true)
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(earlierBestSoFar('someone', 'afaictt_7367', 'e')).toEqual({
      value: { raceId: 'r9' },
      pending: false,
    })
    // Never asked for this race: nothing, and no request
    expect(earlierBestSoFar('someone', 'afaictt_7367', 'never')).toEqual({ value: undefined, pending: false })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('tells a failed lookup apart from one still on its way', async () => {
    answer(500, {})
    await settle(() => peekEarlierBest('someone', 'afaictt_7367', 'f'))
    expect(earlierBestSoFar('someone', 'afaictt_7367', 'f')).toEqual({ value: undefined, pending: false })
  })
})
