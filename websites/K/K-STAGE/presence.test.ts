import type { ActivityHandle, Page } from 'premid/test'
import { expect, test } from 'premid/test'

const home = 'https://utau.link/karaoke'
const logo = 'https://i.imgur.com/QqV2kKP.png'

async function expectStatus(activity: ActivityHandle, details: string, name?: string) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const data = await activity.next({ timeout: 5000 })
    if (data?.details === details && (name === undefined || data.name === name))
      return data
  }
  throw new Error(`Expected presence details: ${details}`)
}

async function showFixture(page: Page, path: string, title: string, markup = '') {
  await page.evaluate((url, pageTitle, html) => {
    document.documentElement.lang = 'en'
    history.replaceState(history.state, '', url)
    document.title = pageTitle
    document.getElementById('premid-test-fixture')?.remove()
    const fixture = document.createElement('div')
    fixture.id = 'premid-test-fixture'
    fixture.innerHTML = html
    document.body.append(fixture)
  }, path, title, markup)
}

test('song selection and opted-in search use a single browsing line', {
  settings: { shareSearchQuery: true },
}, async ({ page, activity }) => {
  await page.goto(`${home}?map=400`)
  await page.waitFor('input.k-search-input')
  await page.evaluate(() => {
    document.documentElement.lang = 'en'
  })
  expect((await expectStatus(activity, 'Browsing K-STAGE')).state).toBeUndefined()

  await page.fill('input.k-search-input', 'karaoke')
  expect((await expectStatus(activity, 'Searching for “karaoke”')).state).toBeUndefined()

  await page.fill('input.k-search-input', '')
  expect((await expectStatus(activity, 'Browsing K-STAGE')).state).toBeUndefined()
})

test('search terms are hidden by default and Japanese follows the page language', async ({ page, activity }) => {
  await page.goto(home)
  await page.waitFor('input.k-search-input')
  await page.evaluate(() => {
    document.documentElement.lang = 'ja'
  })
  await page.fill('input.k-search-input', 'karaoke')
  expect((await expectStatus(activity, '曲を検索中')).state).toBeUndefined()

  await page.fill('input.k-search-input', '')
  await expectStatus(activity, 'K-STAGEを閲覧中')
})

test('privacy mode shows activity without song, singer, or search details', {
  settings: { privacy: true, shareSearchQuery: true },
}, async ({ page, activity }) => {
  await page.goto(home)
  await page.waitFor('input.k-search-input')
  await page.evaluate(() => {
    document.documentElement.lang = 'en'
  })
  await page.fill('input.k-search-input', 'private query')
  expect((await expectStatus(activity, 'Searching songs')).state).toBeUndefined()

  async function expectGenericStatus(details: string) {
    const status = await expectStatus(activity, details)
    expect(status.name ?? 'K-STAGE').toBe('K-STAGE')
    expect(status.state).toBeUndefined()
    expect(status.largeImageKey).toBe(logo)
  }

  await showFixture(page, '/karaoke/maps/test-song/play', 'Practice Song | utau.link', '<main data-play-phase="playing"></main>')
  await expectGenericStatus('Singing karaoke')

  await showFixture(page, '/karaoke/spectate/123', 'utau.link', `
    <div data-testid="solo-spectator-screen" data-has-gameplay="true">
      <span class="k-social-spectator-singer__text"><b>Practice Singer</b><span>Singing Practice Song</span></span>
    </div>`)
  await expectGenericStatus('Spectating karaoke')

  await showFixture(page, '/karaoke/multiplayer/rooms/test-room', 'utau.link', `
    <main data-play-phase="playing"><div data-multiplayer-run-content>Round</div></main>
    <div data-testid="room-queue-item" data-current="true"><span class="k-room-playlist-item__title">Current Song</span></div>`)
  await expectGenericStatus('Singing karaoke')
})

test('solo play shifts through setup, playing, pause, and results', async ({ page, activity }) => {
  await page.goto(home)
  const play = '/karaoke/maps/test-song/play'
  const title = 'Practice Song | utau.link'
  await showFixture(page, play, title, '<main data-play-phase="setup"></main>')
  await expectStatus(activity, 'Getting ready to sing')

  await showFixture(page, play, title, '<main data-play-phase="playing"></main>')
  expect((await expectStatus(activity, 'Singing on K-STAGE', 'Practice Song')).largeImageKey).toBe(logo)

  await showFixture(page, play, title, '<main data-play-phase="paused"></main>')
  expect((await expectStatus(activity, 'Karaoke paused')).largeImageKey).toBe(logo)

  await showFixture(page, play, title, '<main data-play-phase="results"></main>')
  expect((await expectStatus(activity, 'Viewing results')).largeImageKey).toBe(logo)

  const nextPlay = '/karaoke/maps/another-song/play'
  await showFixture(page, nextPlay, title, '<main data-play-phase="playing"></main>')
  expect((await expectStatus(activity, 'Singing karaoke')).largeImageKey).toBe(logo)

  await showFixture(page, nextPlay, '歌の名前 | utau.link', '<main data-play-phase="playing"></main>')
  await expectStatus(activity, 'Singing on K-STAGE', '歌の名前')

  await showFixture(page, '/karaoke/maps/another-difficulty/play', '歌の名前 | utau.link', '<main data-play-phase="playing"></main>')
  await expectStatus(activity, 'Singing karaoke')
  await expectStatus(activity, 'Singing on K-STAGE', '歌の名前')
})

test('spectating uses visible names and drops them on navigation', async ({ page, activity }) => {
  await page.goto(home)
  const spectate = '/karaoke/spectate/123'
  await showFixture(page, spectate, 'utau.link')
  expect((await expectStatus(activity, 'Spectating karaoke')).state).toBeUndefined()

  await showFixture(page, spectate, 'utau.link', `
    <div data-testid="solo-spectator-screen" data-has-gameplay="true">
      <span class="k-social-spectator-singer__text"><b>Practice Singer</b><span>Singing Practice Song</span></span>
    </div>`)
  expect((await expectStatus(activity, 'Spectating Practice Singer')).state).toBe('Singing Practice Song')

  await showFixture(page, '/karaoke/multiplayer/rooms/test-room', 'utau.link')
  expect((await expectStatus(activity, 'In a multiplayer room')).state).toBeUndefined()

  activity.clear()
  await showFixture(page, '/karaoke?settings=profile', 'utau.link')
  const deadline = performance.now() + 5000
  for (let remaining = deadline - performance.now(); remaining > 0; remaining = deadline - performance.now()) {
    if (await activity.next({ timeout: remaining }) === undefined)
      return
  }
  throw new Error('Expected presence to clear after opening settings')
})

test('multiplayer uses only the current track during an active round', async ({ page, activity }) => {
  await page.goto(home)
  const room = '/karaoke/multiplayer/rooms/test-room'
  const queue = `
    <div data-testid="room-queue-item"><span class="k-room-playlist-item__title">Queued Song</span></div>
    <div data-testid="room-queue-item" data-current="true"><span class="k-room-playlist-item__title">Current Song</span></div>`
  await showFixture(page, room, 'utau.link', queue)
  await expectStatus(activity, 'In a multiplayer room')

  await showFixture(page, room, 'utau.link', `
    <main data-play-phase="playing"><div data-multiplayer-run-content>Round</div></main>${queue}`)
  await expectStatus(activity, 'Singing Current Song')

  await showFixture(page, room, 'utau.link', '<div class="k-match-results">Results</div>')
  await expectStatus(activity, 'Viewing multiplayer results')
})
