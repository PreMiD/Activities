import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1587087717123104841',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.ibb.co/wZWLsHgZ/logo.png',
}

// Polymarket prefixes translated pages with the language, e.g. /de/politics
const LOCALE_PREFIX = /^\/(?:bn|de|es|fr|hi|id|it|ja|pl|ru|th|tl|uk|vi|zh|zh-hant)(?=\/|$)/

const STATIC_PAGES: Record<string, string> = {
  '': 'Browsing the homepage',
  'activity': 'Viewing recent activity',
  'breaking': 'Viewing breaking news',
  'combos': 'Browsing combos',
  'leaderboard': 'Viewing the leaderboard',
  'live': 'Browsing live markets',
  'new': 'Browsing new markets',
  'portfolio': 'Viewing their portfolio',
  'profile': 'Viewing a profile',
  'rewards': 'Viewing rewards',
  'search': 'Searching for markets',
  'settings': 'Changing settings',
}

// After navigating, the previous page stays in the DOM but hidden, so it has to be ignored
function getVisibleElements(selector: string): Element[] {
  return [
    ...document.querySelectorAll(selector),
  ].filter(element => element.checkVisibility())
}

function getHeading(): string | undefined {
  return getVisibleElements('h1')[0]?.textContent?.trim() || undefined
}

function getOdds(): string | undefined {
  // Markets with multiple outcomes list them in the chart legend, not always leader first
  const [leader] = getVisibleElements('p > span.tabular-nums > span:not([aria-hidden])')
    .map((element) => {
      const value = element.textContent?.trim() ?? ''
      return {
        outcome: element.closest('p')?.firstChild?.textContent?.trim(),
        value,
        chance: Number.parseFloat(value.replace(/[^\d.,]/g, '').replace(',', '.')),
      }
    })
    .filter(({ outcome, chance }) => outcome && !Number.isNaN(chance))
    .sort((a, b) => b.chance - a.chance)
  if (leader)
    return `${leader.outcome}: ${leader.value}`

  // Yes/No markets show a single value, e.g. "8% chance"
  return getVisibleElements('.pk-animated-label__text')
    .map(label => label.textContent?.trim() ?? '')
    .find(text => /\d\s?%/.test(text))
}

function getMarketImage(title: string): string | undefined {
  const image = [
    ...document.querySelectorAll<HTMLImageElement>('img[alt]'),
  ]
    .find(({ alt }) => alt.endsWith(title))
  if (!image?.src)
    return

  // Next.js proxies images, the original is in the "url" parameter
  return new URL(image.src, document.location.origin).searchParams.get('url') ?? image.src
}

presence.on('UpdateData', async () => {
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }
  const [privacy, showOdds, showButtons] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('odds'),
    presence.getSetting<boolean>('buttons'),
  ])

  if (privacy) {
    presenceData.details = 'Browsing prediction markets'
    presence.setActivity(presenceData)
    return
  }

  const { origin, pathname } = document.location
  const path = pathname.replace(LOCALE_PREFIX, '')
  const [section = '', ...rest] = path.split('/').filter(Boolean)
  const heading = getHeading()

  // Match pages end with the date, e.g. /sports/nba/nba-lal-bos-2026-12-28
  const isMatch = /^e?sports$/.test(section) && /-\d{4}-\d{2}-\d{2}/.test(rest.at(-1) ?? '')

  if (section === 'event' || isMatch) {
    presenceData.details = heading ?? 'Viewing a market'
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = isMatch ? 'Viewing a match' : 'Viewing a market'

    if (heading)
      presenceData.largeImageKey = getMarketImage(heading) ?? ActivityAssets.Logo

    const odds = showOdds && !isMatch
      ? getOdds()
      : undefined
    if (odds)
      presenceData.state = odds

    if (showButtons) {
      presenceData.buttons = [
        {
          label: isMatch ? 'View Match' : 'View Market',
          url: `${origin}${pathname}`,
        },
      ]
    }
  }
  else if (section === 'perps') {
    presenceData.details = 'Browsing perpetual futures'
    if (rest[0] === 'asset' && rest[1]) {
      presenceData.details = 'Viewing a perpetual future'
      presenceData.state = rest[1].toUpperCase()
    }
  }
  else if (section.startsWith('@')) {
    presenceData.details = STATIC_PAGES.profile
  }
  else if (Object.hasOwn(STATIC_PAGES, section)) {
    presenceData.details = STATIC_PAGES[section]
    if (section === 'search')
      presenceData.smallImageKey = Assets.Search
  }
  else {
    presenceData.details = 'Browsing markets'
    // The page title is used as some category headings contain live prices
    const category = document.title.split(' | ')[0]?.trim()
    if (category)
      presenceData.state = category
  }

  presence.setActivity(presenceData)
})
