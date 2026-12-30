import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyTriumphsPrivacy, getTriumphsData, isTriumphsHost, triumphsSelection } from './triumphs.js'

function mockPage({
  path = '/4CVIT',
  title = '4CVIT | MCC Triumphs',
  counter = '1 / 26',
}: {
  path?: string
  title?: string
  counter?: string
} = {}): void {
  const url = new URL(path, 'https://triumphs.mcc.live')
  const counterNode = {
    textContent: counter,
    getClientRects: () => counter
      ? [{}]
      : [],
  }
  const page = {
    title,
    location: url,
    querySelector: () => null,
    querySelectorAll: (selector: string) => selector === 'p'
      ? [counterNode]
      : [],
  }
  vi.stubGlobal('document', page as unknown as Document)
}

afterEach(() => vi.unstubAllGlobals())

describe('mcc triumphs activity state', () => {
  it('shows a player and the currently visible card', () => {
    mockPage({ path: '/4CVIT?ignored=private', counter: '3 / 26' })

    expect(getTriumphsData(false, true)).toMatchObject({
      name: 'MCC Triumphs',
      details: 'Looking at player triumphs',
      state: '4CVIT · Card 3/26',
      smallImageKey: 'https://cdn.rcd.gg/PreMiD/websites/M/MCC%20%2B%20Island/assets/20.png',
      smallImageText: '4CVIT',
      buttons: [
        { label: 'View Player Triumphs', url: 'https://triumphs.mcc.live/4CVIT' },
      ],
      largeImageUrl: 'https://triumphs.mcc.live/4CVIT',
      smallImageUrl: 'https://triumphs.mcc.live/4CVIT',
    })
  })

  it('keeps the player list generic and never links to the homepage', () => {
    mockPage({ path: '/', title: 'MCC Triumphs', counter: '' })

    expect(getTriumphsData(false, true)).toMatchObject({
      details: 'Choosing a player',
      smallImageText: 'MCC Triumphs',
    })
    expect(getTriumphsData(false, true).buttons).toBeUndefined()
  })

  it('hides player details in Privacy Mode', () => {
    mockPage({ path: '/4CVIT', counter: '3 / 26' })

    expect(getTriumphsData(true, true)).toMatchObject({
      details: 'Browsing MCC Triumphs',
      smallImageText: 'MCC Triumphs',
    })
    expect(getTriumphsData(true, true).state).toBeUndefined()
    expect(getTriumphsData(true, true).buttons).toBeUndefined()
    expect(getTriumphsData(true, true).smallImageUrl).toBeUndefined()
  })

  it('scrubs an in-flight public payload when Privacy Mode turns on', () => {
    mockPage()
    const data = getTriumphsData(false, true)

    applyTriumphsPrivacy(data, true)

    expect(data).toMatchObject({
      details: 'Browsing MCC Triumphs',
      smallImageText: 'MCC Triumphs',
    })
    expect(data.state).toBeUndefined()
    expect(data.buttons).toBeUndefined()
    expect(data.largeImageUrl).toBeUndefined()
    expect(data.smallImageUrl).toBeUndefined()
    expect(data.smallImageKey).not.toContain('mc-heads.net')
  })

  it('uses the verified profile name for the head image', () => {
    mockPage({ path: '/Player_Name', title: 'Player_Name | MCC Triumphs' })

    expect(getTriumphsData(false, false).smallImageKey).toBe('https://cdn.rcd.gg/PreMiD/websites/M/MCC%20%2B%20Island/assets/21.png')
  })

  it('only enables buttons for a specific profile when the setting is on', () => {
    mockPage()
    expect(getTriumphsData(false, false).buttons).toBeUndefined()
    expect(getTriumphsData(false, true).buttons).toEqual([
      { label: 'View Player Triumphs', url: 'https://triumphs.mcc.live/4CVIT' },
    ])
  })

  it('recognizes only the Triumphs subdomain', () => {
    expect(isTriumphsHost('triumphs.mcc.live')).toBe(true)
    expect(isTriumphsHost('mcc.live')).toBe(false)
  })

  it('tracks visible card changes without exposing them in Privacy Mode', () => {
    mockPage({ counter: '1 / 26' })
    const first = triumphsSelection(false)
    mockPage({ counter: '2 / 26' })
    const second = triumphsSelection(false)

    expect(first).not.toBe(second)
    expect(triumphsSelection(true)).toContain('private')
  })
})
