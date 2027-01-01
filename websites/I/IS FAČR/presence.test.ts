import { expect, test } from 'premid/test'

test('shows only a generic section or the outage on the home page', { timeout: 35000 }, async ({ page, activity }) => {
  await page.goto('https://is.fotbal.cz/public/home/?sport=fotbal')
  const outage = await page.evaluate(() => {
    if (document.querySelector('main .notice h1')?.textContent?.trim() !== 'Odstávka aplikace')
      return null

    const label = Array.from(document.querySelectorAll('main dl.period dt'))
      .find(item => item.textContent?.trim() === 'Do')
    return {
      end: label?.nextElementSibling?.querySelector('time')?.dateTime ?? '',
      openedAt: Math.floor(performance.timeOrigin / 1000),
    }
  })

  const data = await activity.next({ timeout: 15000 })
  if (outage === null) {
    const path = new URL(await page.url()).pathname
    if (path === '/public/home/' || path === '/public/' || path === '/home') {
      expect(data?.details).toBe('Prohlíží úvodní stránku')
      expect([undefined, 'Utkání a rychlé odkazy']).toContain(data?.state)
      expect(data?.buttons).toBeUndefined()
    }
    else {
      expect(data?.details).toBe('Prochází IS FAČR')
      expect(data?.state).toBeUndefined()
    }
    return
  }

  expect(data).toMatchObject({ details: 'Čeká na konec odstávky' })
  expect(data?.buttons).toBeUndefined()
  expect(data?.largeImageKey).toMatch(/^https:\/\//u)
  expect(data?.endTimestamp).toBeUndefined()
  expect(data?.startTimestamp).toBe(outage.openedAt)
  if (Date.parse(outage.end) > Date.now())
    expect(data?.state).toMatch(/^Odhadovaný konec /u)
  else
    expect(data?.state).toBeUndefined()
})

test('shows the match list without personal data', { timeout: 300_000 }, async ({ page, activity }) => {
  const listPath = '/public/rozhodci/zapasy-rozhodciho/'
  await page.goto(`https://is.fotbal.cz${listPath}?sport=fotbal`)
  const outage = await page.evaluate(() =>
    document.location.pathname === '/maintenance'
    || document.querySelector('main .notice h1')?.textContent?.trim() === 'Odstávka aplikace',
  )
  if (!outage && new URL(await page.url()).pathname !== listPath) {
    await page.waitForUser('Sign in with a referee account and open the referee match list in this tab.', {
      until: () => document.location.pathname === '/public/rozhodci/zapasy-rozhodciho/',
    })
    activity.clear()
  }

  const data = await activity.next({ timeout: 15000 })
  expect(data?.buttons).toBeUndefined()
  expect(data?.endTimestamp).toBeUndefined()
  if (outage) {
    expect(data?.details).toBe('Čeká na konec odstávky')
    if (data?.state)
      expect(data.state).toMatch(/^Odhadovaný konec /u)
    return
  }
  expect(new URL(await page.url()).pathname).toBe(listPath)
  expect(data?.details).toBe('Přehled mých utkání')
  if (data?.state)
    expect(data.state).toMatch(/^Ročník 20\d{2}$/u)
})
