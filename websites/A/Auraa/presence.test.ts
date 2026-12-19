import { Assets } from 'premid'
import { expect, test } from 'premid/test'

const LOGO = 'https://images.weserv.nl/?url=auraa.lol/icon.svg&w=512&h=512&fit=contain&output=png&filename=logo.png'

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
  await page.goto('https://auraa.lol/')
  const presence = await nextPresence(() => activity.next(), p => p.details === 'Browsing Auraa')
  expect(presence).toMatchObject({
    largeImageKey: LOGO,
    state: 'Customizable link-in-bio profiles',
  })
  expect(typeof presence.startTimestamp).toBe('number')
})

test('explorer page', async ({ page, activity }) => {
  await page.goto('https://auraa.lol/explorer')
  await page.waitFor('h1')
  const presence = await nextPresence(() => activity.next(), p => p.details === 'Exploring community profiles')
  expect(presence.smallImageKey).toBe(Assets.Search)
})

test('public profile page', async ({ page, activity }) => {
  await page.goto('https://auraa.lol/saku')
  await page.waitFor('h1.name')
  const presence = await nextPresence(
    () => activity.next(),
    p => p.details === 'Viewing a profile' && !!p.state && p.largeImageKey !== LOGO,
  )
  expect(presence).toMatchObject({
    smallImageKey: Assets.Viewing,
    buttons: [
      { label: 'View Profile', url: 'https://auraa.lol/saku' },
    ],
  })
})

test('privacy mode hides the profile', {
  settings: { privacy: true },
}, async ({ page, activity }) => {
  await page.goto('https://auraa.lol/saku')
  await page.waitFor('h1.name')
  const presence = await nextPresence(() => activity.next(), p => p.details === 'Viewing a profile')
  expect(presence.largeImageKey).toBe(LOGO)
  expect(presence.state).toBeUndefined()
  expect(presence.buttons).toBeUndefined()
})

test('timestamps can be hidden', {
  settings: { timestamps: false },
}, async ({ page, activity }) => {
  await page.goto('https://auraa.lol/')
  const presence = await nextPresence(() => activity.next(), p => p.details === 'Browsing Auraa')
  expect(presence.startTimestamp).toBeUndefined()
})

test('template page', async ({ page, activity }) => {
  await page.goto('https://auraa.lol/modeles/FfnGDBUcMg')
  await page.waitFor('.tpl-info h1')
  const presence = await nextPresence(() => activity.next(), p => p.details === 'Viewing a template')
  expect(presence).toMatchObject({
    smallImageKey: Assets.Viewing,
    buttons: [
      { label: 'View Template', url: 'https://auraa.lol/modeles/FfnGDBUcMg' },
    ],
  })
  expect(presence.state).toBeTruthy()
})

test('editor stays generic', {
  timeout: 600_000,
}, async ({ page, activity }) => {
  await page.goto('https://auraa.lol/edit')
  await page.waitForUser('Log in to Auraa if you are not logged in yet, then click continue.', {
    until: () => document.location.pathname.startsWith('/edit'),
  })

  activity.clear()
  const presence = await nextPresence(() => activity.next(), p => p.details === 'Customizing a profile')
  expect(presence.largeImageKey).toBe(LOGO)
  expect(presence.state).toBeUndefined()
  expect(presence.buttons).toBeUndefined()
})
