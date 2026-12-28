import { ActivityType, Assets } from 'premid'
import { expect, test } from 'premid/test'

const LOGO = 'https://cdn.rcd.gg/PreMiD/websites/A/AniWorld/assets/logo.png'
const EPISODE = 'https://aniworld.to/anime/one-piece/staffel-1/episode-1'

async function nextPresence(
  next: () => Promise<PresenceData | undefined>,
  isReady: (presence: PresenceData) => boolean,
  attempts = 20,
): Promise<PresenceData> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const presence = await next()
    if (presence !== undefined && isReady(presence))
      return presence
  }
  throw new Error('No presence matching the condition arrived')
}

test('home page', async ({ page, activity }) => {
  await page.goto('https://aniworld.to/')
  const presence = await nextPresence(() => activity.next(), p => !!p.details)
  expect(presence).toMatchObject({
    largeImageKey: LOGO,
    smallImageKey: Assets.Reading,
  })
})

test('series page', async ({ page, activity }) => {
  await page.goto('https://aniworld.to/anime/one-piece')
  await page.waitFor('.series-hero__title')
  const presence = await nextPresence(() => activity.next(), p => p.details === 'One Piece')
  expect(presence).toMatchObject({
    type: ActivityType.Watching,
    name: 'One Piece',
    largeImageText: 'One Piece',
    smallImageKey: Assets.Reading,
    buttons: [
      { url: 'https://aniworld.to/anime/one-piece' },
    ],
  })
})

test('season page lists episodes', async ({ page, activity }) => {
  await page.goto('https://aniworld.to/anime/one-piece/staffel-2')
  const presence = await nextPresence(() => activity.next(), p => p.details === 'One Piece')
  expect(presence.smallImageKey).toBe(Assets.Reading)
})

test('episode page before playback', async ({ page, activity }) => {
  await page.goto(EPISODE)
  await page.waitFor('.episode-title__main')
  const presence = await nextPresence(() => activity.next(), p => p.details === 'One Piece')
  expect(presence).toMatchObject({
    type: ActivityType.Watching,
    name: 'One Piece',
    state: 'Hier kommt Ruffy, der künftige König der Piraten!',
    largeImageText: 'Season 1, Episode 1',
    smallImageKey: Assets.Pause,
    buttons: [
      { url: EPISODE },
      { url: 'https://aniworld.to/anime/one-piece' },
    ],
  })
  expect(presence.endTimestamp).toBeUndefined()
})

test('movie page', async ({ page, activity }) => {
  await page.goto('https://aniworld.to/anime/one-piece/staffel-0/episode-1')
  await page.waitFor('.episode-title__main')
  const presence = await nextPresence(() => activity.next(), p => p.largeImageText === 'Movie 1')
  expect(presence).toMatchObject({
    details: 'One Piece',
    state: 'One Piece – Der Film',
  })
})

test('progress and pause while watching', { timeout: 600_000 }, async ({ page, activity }) => {
  await page.goto(EPISODE)
  await page.waitFor('#player-iframe')
  await page.waitForUser('Start the video in the player (close any ads), then click continue.')

  activity.clear()
  const playing = await nextPresence(
    () => activity.next(),
    p => p.smallImageKey === Assets.Play && typeof p.endTimestamp === 'number',
    60,
  )
  expect(playing.endTimestamp).toBeGreaterThan(playing.startTimestamp as number)
  expect(playing.details).toBe('One Piece')

  await page.waitForUser('Pause the video, then click continue.')

  activity.clear()
  const paused = await nextPresence(() => activity.next(), p => p.smallImageKey === Assets.Pause, 60)
  expect(paused.endTimestamp).toBeUndefined()
})

test('profile page shows the avatar', async ({ page, activity }) => {
  await page.goto('https://aniworld.to/user/katora')
  await page.waitFor('.pf2-avatar img')
  const presence = await nextPresence(
    () => activity.next(),
    p => p.state === 'Katora' && !!p.largeImageKey && p.largeImageKey !== LOGO,
  )
  expect(presence.smallImageKey).toBe(Assets.Reading)
})

test('search shows the query', async ({ page, activity }) => {
  await page.goto('https://aniworld.to/suche?q=naruto')
  const presence = await nextPresence(() => activity.next(), p => p.state === 'naruto')
  expect(presence.smallImageKey).toBe(Assets.Search)
})

test('own account as small image', {
  settings: { showAccount: true },
  timeout: 600_000,
}, async ({ page, activity }) => {
  await page.goto('https://aniworld.to/')
  await page.waitForUser('Log in to AniWorld if you are not logged in yet, then click continue.', {
    until: () => !!document.querySelector('.mnav-me'),
  })

  activity.clear()
  const presence = await nextPresence(
    () => activity.next(),
    p => !!p.smallImageText && p.smallImageKey !== Assets.Reading,
  )
  expect(presence.smallImageKey).toBeTruthy()
})

test('privacy mode hides everything', {
  settings: { privacy: true },
}, async ({ page, activity }) => {
  await page.goto(EPISODE)
  const presence = await nextPresence(() => activity.next(), p => !!p.details)
  expect(presence).toMatchObject({
    largeImageKey: LOGO,
    smallImageKey: Assets.Reading,
  })
  expect(presence.state).toBeUndefined()
  expect(presence.buttons).toBeUndefined()
})
