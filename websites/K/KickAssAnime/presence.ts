import { Assets, getTimestamps } from 'premid'

const presence = new Presence({
  clientId: '802964241179082822',
})

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/K/KickAssAnime/assets/logo.png',
}

async function getStrings() {
  return presence.getStrings({
    play: 'general.playing',
    pause: 'general.paused',
    viewAnime: 'general.viewAnime',
    buttonViewAnime: 'general.buttonViewAnime',
    watchEpisode: 'general.buttonViewEpisode',
    view: 'general.view',
    viewHome: 'general.viewHome',
    searching: 'general.searchFor',
    search: 'general.search',
    episode: 'general.episode',
    browse: 'general.browsing',
  })
}

interface IFrameVideo {
  duration: number
  currentTime: number
  paused: boolean
}

// Data sent by iframe.ts from the player iframe. It is considered stale after
// a few seconds so the presence stops showing "Playing" after leaving a page.
let video: IFrameVideo | null = null
let lastIframeUpdate = 0
const browsingTimestamp = Math.floor(Date.now() / 1000)
let strings: Awaited<ReturnType<typeof getStrings>>
let oldLang: string | null = null

presence.on('iFrameData', (data: unknown) => {
  video = data as IFrameVideo
  lastIframeUpdate = Date.now()
})

const STATIC_PAGES: Record<string, string> = {
  anime: 'All anime',
  schedule: 'The schedule',
  recent: 'Recently added anime',
  popular: 'Popular anime',
  trending: 'Trending anime',
}

/**
 * Returns the parts of the og:title without the site name.
 * Episode page: "KickAssAnime - <Show> - Episode 10" -> ["<Show>", "Episode 10"]
 * Show page:    "KickAssAnimes - <Show>"             -> ["<Show>"]
 * Show names that contain " - " are kept intact.
 */
function getTitleParts(): string[] {
  const title = document
    .querySelector('meta[name="og:title"], meta[property="og:title"]')
    ?.getAttribute('content')
    ?? document.title
  const parts = title.split(' - ').map(part => part.trim())
  if (/^kickassanimes?/i.test(parts[0] ?? ''))
    parts.shift()
  return parts
}

function getShowTitle(): string | undefined {
  // Fallback: title stored in the Nuxt state script.
  return document
    .evaluate(
      '//script[contains(., \'title_en:\')]',
      document,
      null,
      XPathResult.FIRST_ORDERED_NODE_TYPE,
      null,
    )
    .singleNodeValue
    ?.textContent
    ?.match(/title_en:"(.{1,256}?)"/)?.[1]
}

presence.on('UpdateData', async () => {
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }
  const [buttons, newLang, cover] = await Promise.all([
    presence.getSetting<boolean>('buttons'),
    presence.getSetting<string>('lang'),
    presence.getSetting<boolean>('episode-cover'),
  ])
  const { pathname, origin, href, search } = document.location

  if (oldLang !== newLang || !strings) {
    oldLang = newLang
    strings = await getStrings()
  }

  const segments = pathname.split('/').filter(Boolean)
  const ogImage = document
    .querySelector('meta[name="og:image"], meta[property="og:image"]')
    ?.getAttribute('content')
  const image = ogImage
    ? new URL(ogImage, origin).href
    : ActivityAssets.Logo

  if (segments.length >= 2 && /^ep-\d+/.test(segments[1]!)) {
    // Episode page: /:slug/:episode_slug
    // og:title: "KickAssAnime - <Show> - Episode 10[ - English Dub]"
    const parts = getTitleParts()
    // Use the last "Episode <number>" part, so show names that start with
    // "Episode" (e.g. "Episode Zero") stay in the show title.
    let episodeIndex = -1
    for (let i = parts.length - 1; i >= 0; i--) {
      if (/^episode\s+\d+/i.test(parts[i]!)) {
        episodeIndex = i
        break
      }
    }
    const episodeLabel = episodeIndex > 0
      ? parts.slice(episodeIndex).join(' · ')
      : undefined
    const showTitle = (episodeIndex > 0
      ? parts.slice(0, episodeIndex)
      : parts).join(' - ')
    || getShowTitle()
    || 'Anime'
    const episodeNumber = segments[1]!.match(/^ep-(\d+)/)?.[1]

    presenceData.details = showTitle
    presenceData.state = episodeLabel
      ?? (episodeNumber
        ? `${strings.episode} ${episodeNumber}`
        : undefined)
    presenceData.largeImageKey = image
    presenceData.buttons = [
      { label: strings.watchEpisode, url: href },
      { label: strings.buttonViewAnime, url: `${origin}/${segments[0]}` },
    ]

    const hasFreshVideo = video
      && Date.now() - lastIframeUpdate < 5000
      && Number.isFinite(video.duration)
      && video.duration > 0
    if (hasFreshVideo) {
      presenceData.smallImageKey = video!.paused ? Assets.Pause : Assets.Play
      presenceData.smallImageText = video!.paused ? strings.pause : strings.play
      if (video!.paused) {
        delete presenceData.startTimestamp
      }
      else {
        [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestamps(
          Math.floor(video!.currentTime),
          Math.floor(video!.duration),
        )
      }
    }
  }
  else if (segments[0] === 'search') {
    const query = new URLSearchParams(search).get('q')
    presenceData.details = query ? strings.searching : strings.search
    presenceData.state = query ?? undefined
    presenceData.smallImageKey = Assets.Search
  }
  else if (segments.length === 1 && STATIC_PAGES[segments[0]!]) {
    presenceData.details = strings.view
    presenceData.state = STATIC_PAGES[segments[0]!]
  }
  else if (segments.length === 1) {
    // Show page: /:slug
    const showTitle = getTitleParts().join(' - ') || getShowTitle()
    presenceData.details = strings.viewAnime
    presenceData.state = showTitle
    presenceData.largeImageKey = image
    presenceData.buttons = [
      { label: strings.buttonViewAnime, url: href },
    ]
  }
  else if (segments.length === 0) {
    presenceData.details = strings.viewHome
  }
  else {
    presenceData.details = strings.browse
  }

  if (!buttons)
    delete presenceData.buttons
  if (!cover)
    presenceData.largeImageKey = ActivityAssets.Logo

  presence.setActivity(presenceData)
})
