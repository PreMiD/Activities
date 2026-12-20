import type { ActivityHandle } from 'premid/test'
import { Assets, StatusDisplayType } from 'premid'
import { expect, test } from 'premid/test'

const LOGO = 'https://cdn.rcd.gg/PreMiD/websites/T/TypeGG/assets/logo.png'
const QUOTE = 'afaictt_7367'
const PLAYER = 'joshu'

// The activity updates every second, and images arrive a moment after the text.
// Waits for the first update that passes the check.
async function nextMatching(
  activity: ActivityHandle,
  isReady: (presence: PresenceData) => boolean,
  attempts = 25,
): Promise<PresenceData> {
  activity.clear()
  let last: PresenceData | undefined
  for (let attempt = 0; attempt < attempts; attempt++) {
    last = await activity.next()
    if (last && isReady(last))
      return last
  }
  throw new Error(`No matching presence arrived, last was ${JSON.stringify(last)}`)
}

const hasImage = (presence: PresenceData) => !!presence.largeImageKey && presence.largeImageKey !== LOGO

test('home page', async ({ page, activity }) => {
  await page.goto('https://typegg.io/')
  const presence = await nextMatching(activity, p => p.details === 'Idling')
  expect(presence.largeImageKey).toBe(LOGO)
  expect(presence.state).toBeUndefined()
  expect(presence.buttons).toBeUndefined()
})

test('profile shows the player\'s avatar and rank', async ({ page, activity }) => {
  await page.goto(`https://typegg.io/user/${PLAYER}`)
  const presence = await nextMatching(activity, p => hasImage(p) && /Global/.test(String(p.state)))
  expect(presence).toMatchObject({
    details: `Viewing ${PLAYER}'s profile`,
    detailsUrl: `https://typegg.io/user/${PLAYER}`,
    largeImageUrl: `https://typegg.io/user/${PLAYER}`,
    smallImageKey: Assets.Viewing,
  })
  expect(presence.state).toMatch(/^#[\d,]+ Global · \d+ nWPM · Level \d+$/)
})

test('profile keeps the logo with images off', {
  settings: { showImages: false },
}, async ({ page, activity }) => {
  await page.goto(`https://typegg.io/user/${PLAYER}`)
  const presence = await nextMatching(activity, p => /Global/.test(String(p.state)))
  expect(presence.largeImageKey).toBe(LOGO)
})

test('browsing can be hidden', {
  settings: { showBrowsing: false },
}, async ({ page, activity }) => {
  await page.goto(`https://typegg.io/user/${PLAYER}`)
  const presence = await nextMatching(activity, p => !!p.details)
  expect(presence).toMatchObject({ details: 'Browsing TypeGG', largeImageKey: LOGO })
  expect(presence.state).toBeUndefined()
  expect(presence.detailsUrl).toBeUndefined()
})

test('leaderboards name the board', async ({ page, activity }) => {
  await page.goto('https://typegg.io/leaderboard')
  await page.waitFor('main h1, main h2')
  const presence = await nextMatching(activity, p => p.details === 'Viewing leaderboards' && !!p.state)
  expect(presence.smallImageKey).toBe(Assets.Viewing)
})

test('solo quote shows its source, cover and a button', async ({ page, activity }) => {
  await page.goto(`https://typegg.io/solo/${QUOTE}`)
  const quote = await page.evaluate(async (id: string) => {
    const response = await fetch(`https://api.typegg.io/v1/quotes/${id}`)
    return (await response.json()) as { source: { title: string, author: string, type: string, publicationYear?: number } }
  }, QUOTE)
  const presence = await nextMatching(activity, p => hasImage(p) && String(p.state).startsWith('by '))
  const { title, author, type, publicationYear } = quote.source
  expect(presence).toMatchObject({
    details: `Solo · ${title}`,
    state: [`by ${author}`, type, publicationYear && `${publicationYear}`].filter(Boolean).join(' · '),
    detailsUrl: `https://typegg.io/solo/${QUOTE}`,
    largeImageUrl: `https://typegg.io/solo/${QUOTE}`,
    smallImageKey: Assets.Writing,
    buttons: [
      { label: 'Race This Quote', url: `https://typegg.io/solo/${QUOTE}` },
    ],
  })
})

test('buttons can be turned off', {
  settings: { showButtons: false },
}, async ({ page, activity }) => {
  await page.goto(`https://typegg.io/solo/${QUOTE}`)
  const presence = await nextMatching(activity, p => String(p.details).startsWith('Solo · '))
  expect(presence.buttons).toBeUndefined()
})

test('member list can show what I\'m doing', {
  settings: { statusText: 1 },
}, async ({ page, activity }) => {
  await page.goto(`https://typegg.io/solo/${QUOTE}`)
  const presence = await nextMatching(activity, p => String(p.details).startsWith('Solo · '))
  expect(presence.statusDisplayType).toBe(StatusDisplayType.Details)
})

test('the daily quote is named', async ({ page, activity }) => {
  await page.goto('https://typegg.io/')
  const daily = await page.evaluate(async () => {
    const date = new Date().toISOString().slice(0, 10)
    const response = await fetch(`https://api.typegg.io/v1/daily?date=${date}&results=1`)
    return (await response.json()) as { dayNumber: number, quote: { quoteId: string } }
  })
  await page.goto(`https://typegg.io/solo/${daily.quote.quoteId}`)
  const presence = await nextMatching(activity, p => String(p.details).startsWith('Daily Quote'))
  expect(presence.details).toMatch(new RegExp(`^Daily Quote #${daily.dayNumber} · .+`))
})

test('scrolling to a quote\'s leaderboard', async ({ page, activity }) => {
  await page.goto(`https://typegg.io/solo/${QUOTE}`)
  await page.waitFor('#typegame-view')
  await nextMatching(activity, p => String(p.details).startsWith('Solo · '))
  // TypeGG slides from the typing area to the leaderboards on a mouse wheel
  await page.evaluate(() => {
    document.querySelector('main')?.dispatchEvent(new WheelEvent('wheel', { deltaY: 600, bubbles: true, cancelable: true }))
  })
  const presence = await nextMatching(activity, p => p.details === 'Viewing a quote leaderboard')
  expect(presence.state).toBeTruthy()
})

test('a private lobby shows how full it is', async ({ page, activity }) => {
  await page.goto('https://typegg.io/multi')
  // The button only works once the page has hydrated, so keep clicking until the form opens
  const opened = await page.evaluate(async () => {
    for (let attempt = 0; attempt < 20 && !document.querySelector('#public'); attempt++) {
      Array.from(document.querySelectorAll('button')).find(button => button.textContent?.trim().toLowerCase() === 'create lobby')?.click()
      await new Promise(resolve => setTimeout(resolve, 500))
    }
    return !!document.querySelector('#public')
  })
  expect(opened).toBe(true)
  // Private, so nobody stumbles into a test lobby
  const created = await page.evaluate(async () => {
    const dialog = document.querySelector('#public')!.closest('[role="dialog"]')!
    dialog.querySelector<HTMLElement>('#public[aria-checked="true"]')?.click()
    await new Promise(resolve => setTimeout(resolve, 300))
    if (dialog.querySelector('#public')?.getAttribute('aria-checked') !== 'false')
      return false
    // A private lobby needs a password
    const password = dialog.querySelector<HTMLInputElement>('input[placeholder="Enter password"]')
    if (!password)
      return false
    password.value = Math.random().toString(36).slice(2)
    password.dispatchEvent(new Event('input', { bubbles: true }))
    await new Promise(resolve => setTimeout(resolve, 300))
    const submit = Array.from(dialog.querySelectorAll('button')).find(button => button.textContent?.trim().toLowerCase() === 'create lobby')
    if (!submit || submit.disabled)
      return false
    submit.click()
    return true
  })
  expect(created).toBe(true)
  await page.waitFor('.lounge-page')
  try {
    const presence = await nextMatching(activity, p => !!p.party)
    expect(presence).toMatchObject({
      state: 'Waiting in the lobby',
      party: { partySize: 1, maxPartySize: 6 },
    })
    expect(String(presence.details)).toMatch(/^Lobby/)
    expect(presence.buttons ?? []).not.toContainEqual(expect.objectContaining({ label: 'Join Lobby' }))
  }
  finally {
    await page.evaluate(() => {
      Array.from(document.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Leave')?.click()
    })
  }
})

test('a solo race, from typing to the result', { timeout: 300_000 }, async ({ page, activity }) => {
  await page.goto(`https://typegg.io/solo/${QUOTE}`)
  await page.waitFor('#typegame-input')
  await page.waitForUser('Type this quote to the end', {
    until: () => !!document.querySelector('.hud'),
  })

  const racing = await nextMatching(activity, p => /^Word \d+ of \d+ · \d+ WPM/.test(String(p.state)), 60)
  expect(racing.state).toMatch(/^Word \d+ of \d+ · \d+ WPM$/)

  await page.waitForUser('Finish the race', {
    until: () => !!document.querySelector('.rt-row'),
  })
  const finished = await nextMatching(activity, p => String(p.state).startsWith('Finished') || String(p.state).startsWith('New PB'), 60)
  expect(finished.state).toMatch(/^(?:Finished|New PB) · \d+ WPM · \d+% acc(?: · \d+ pp)?$/)
  expect(finished.details).toMatch(/^(?:Solo|Daily Quote #\d+) · /)
})

// Needs a real account, so it waits for you to log in (pmd shows a bar on the page)
test('logged in, my avatar sits in the corner', { timeout: 300_000 }, async ({ page, activity }) => {
  await page.goto('https://typegg.io/')
  await page.waitForUser('Log in to TypeGG', {
    until: () => !!document.querySelector('nav.navbar-v2.is-loggedin'),
  })
  const username = await page.evaluate(() => document.querySelector<HTMLImageElement>('nav.navbar-v2 .avatar-cluster img.photo')?.alt ?? '')
  expect(username).not.toBe('')

  await page.goto('https://typegg.io/')
  const presence = await nextMatching(activity, p => String(p.smallImageText).startsWith(username))
  const profile = `https://typegg.io/user/${encodeURIComponent(username)}`
  expect(presence).toMatchObject({
    details: 'Idling',
    smallImageUrl: profile,
    buttons: [
      { label: 'View Profile', url: profile },
    ],
  })
  expect(presence.smallImageKey).not.toMatch(/^https:\/\/cdn\.rcd\.gg\/PreMiD\/resources\//)

  await page.goto(`https://typegg.io/user/${encodeURIComponent(username)}`)
  const own = await nextMatching(activity, p => !!p.details && p.details !== 'Idling')
  expect(own.details).toBe('Viewing their own profile')
})
