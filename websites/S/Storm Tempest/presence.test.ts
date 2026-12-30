import { ActivityType } from 'premid'
import { expect, test } from 'premid/test'

const HOME = 'https://stormy.rest'
const LOGO = 'https://i.imgur.com/1RVb7Ke.png'

async function nextActivity(
  activity: { next: () => Promise<PresenceData | undefined> },
  matches: (presence: PresenceData) => boolean,
): Promise<PresenceData> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const presence = await activity.next()

    if (presence && matches(presence)) {
      return presence
    }
  }

  throw new Error('No matching activity update arrived')
}

test('browsing the home page', async ({ page, activity }) => {
  activity.clear()
  await page.goto(`${HOME}/`)

  expect(await nextActivity(activity, presence => presence.details === 'Browsing Home')).toMatchObject({
    type: ActivityType.Watching,
    details: 'Browsing Home',
    state: 'Storm Tempest',
    largeImageKey: LOGO,
  })
})

test('searching the anime catalog', {
  settings: { showDetails: true },
}, async ({ page, activity }) => {
  activity.clear()
  await page.goto(`${HOME}/anisto/search?q=naruto`)

  expect(await nextActivity(activity, presence => presence.details === 'Searching Anime')).toMatchObject({
    type: ActivityType.Watching,
    details: 'Searching Anime',
    state: '"naruto"',
    largeImageKey: LOGO,
  })
})

test('search details stay hidden by default', async ({ page, activity }) => {
  activity.clear()
  await page.goto(`${HOME}/anisto/search?q=naruto`)

  expect(await nextActivity(activity, presence => presence.details === 'Searching Storm Tempest')).toMatchObject({
    type: ActivityType.Watching,
    details: 'Searching Storm Tempest',
    state: 'Storm Tempest',
    largeImageKey: LOGO,
  })
})

test('opening a series page', async ({ page, activity }) => {
  activity.clear()
  await page.goto(`${HOME}/anisto/title/source/series`)

  expect(await nextActivity(activity, presence => presence.state === 'Anime • Source')).toMatchObject({
    type: ActivityType.Playing,
    details: 'Viewing Series',
    state: 'Anime • Source',
  })
})

test('using an image tool', async ({ page, activity }) => {
  activity.clear()
  await page.goto(`${HOME}/toolsto/images/compress-image`)

  expect(await nextActivity(activity, presence => presence.details === 'Using Compress image')).toMatchObject({
    type: ActivityType.Playing,
    details: 'Using Compress image',
    state: 'Toolsto • Images',
  })
})

test('reading a manga chapter', async ({ page, activity }) => {
  activity.clear()
  await page.goto(`${HOME}/mangasto/read/source/series/chapter-1`)

  expect(await nextActivity(activity, presence => typeof presence.details === 'string' && presence.details.startsWith('Reading '))).toMatchObject({
    type: ActivityType.Playing,
    details: expect.stringMatching(/^Reading /),
    state: expect.stringContaining('Manga'),
  })
})

test('watching an episode', async ({ page, activity }) => {
  activity.clear()
  await page.goto(`${HOME}/anisto/watch/s/example?ep=2`)

  expect(await nextActivity(activity, presence => presence.state === 'Episode 2 • S')).toMatchObject({
    type: ActivityType.Watching,
    details: expect.any(String),
    state: 'Episode 2 • S',
  })
})

test('privacy mode hides the episode details', {
  settings: { privacy: true },
}, async ({ page, activity }) => {
  activity.clear()
  await page.goto(`${HOME}/anisto/watch/s/example?ep=2`)

  const presence = await nextActivity(activity, presence => presence.details === 'Watching an anime')

  expect(presence).toMatchObject({
    type: ActivityType.Watching,
    details: 'Watching an anime',
    largeImageKey: LOGO,
  })
  expect(presence).not.toHaveProperty('state')
})
