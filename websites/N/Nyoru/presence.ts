import { ActivityType, Assets, getTimestamps, StatusDisplayType } from 'premid'

const presence = new Presence({
  clientId: '1585094271646695521',
})

enum ActivityAssets {
  Logo = 'https://nyoru.pl/og/premid-logo.png',
}

interface Playback {
  currentTime: number
  duration: number
  paused: boolean
}

async function getStrings() {
  return presence.getStrings({
    paused: 'general.paused',
    pausedAt: 'nyoru.pausedAt',
    playing: 'general.playing',
    searchFor: 'general.searchFor',
    viewAnime: 'general.viewAnAnime',
    buttonEpisode: 'general.buttonViewEpisode',
    buttonAnime: 'general.buttonViewAnime',
    activity: 'nyoru.activity',
    adultAnime: 'nyoru.adultAnime',
    advent: 'nyoru.advent',
    announcements: 'nyoru.announcements',
    awards: 'nyoru.awards',
    browsing: 'nyoru.browsing',
    buttonGroup: 'nyoru.buttonGroup',
    buttonList: 'nyoru.buttonList',
    buttonProfile: 'nyoru.buttonProfile',
    by: 'nyoru.by',
    calendar: 'nyoru.calendar',
    catalog: 'nyoru.catalog',
    character: 'nyoru.character',
    clip: 'nyoru.clip',
    conventions: 'nyoru.conventions',
    cosmetics: 'nyoru.cosmetics',
    developers: 'nyoru.developers',
    discussion: 'nyoru.discussion',
    discussions: 'nyoru.discussions',
    episode: 'nyoru.episode',
    episodeOf: 'nyoru.episodeOf',
    episodeShort: 'nyoru.episodeShort',
    episodeShortOf: 'nyoru.episodeShortOf',
    fantasy: 'nyoru.fantasy',
    forYou: 'nyoru.forYou',
    group: 'nyoru.group',
    groups: 'nyoru.groups',
    help: 'nyoru.help',
    home: 'nyoru.home',
    ideas: 'nyoru.ideas',
    journal: 'nyoru.journal',
    list: 'nyoru.list',
    marathon: 'nyoru.marathon',
    profile: 'nyoru.profile',
    quests: 'nyoru.quests',
    rankings: 'nyoru.rankings',
    recruitment: 'nyoru.recruitment',
    rewind: 'nyoru.rewind',
    room: 'nyoru.room',
    seasons: 'nyoru.seasons',
    shop: 'nyoru.shop',
    staff: 'nyoru.staff',
    studio: 'nyoru.studio',
    tierlist: 'nyoru.tierlist',
    tierlistEdit: 'nyoru.tierlistEdit',
    tierlists: 'nyoru.tierlists',
    today: 'nyoru.today',
    together: 'nyoru.together',
    tv: 'nyoru.tv',
    updates: 'nyoru.updates',
  })
}

type StringName = keyof Awaited<ReturnType<typeof getStrings>>

// First path segment -> name of the section. Sections missing here are minor and show only "Browsing".
const sections: Record<string, StringName> = {
  'activity': 'activity',
  'advent': 'advent',
  'announcements': 'announcements',
  'awards': 'awards',
  'browse': 'catalog',
  'calendar': 'calendar',
  'catalog': 'catalog',
  'clip': 'clip',
  'conventions': 'conventions',
  'cosmetics': 'cosmetics',
  'developers': 'developers',
  'discover': 'forYou',
  'discussions': 'discussions',
  'fantasy': 'fantasy',
  'for-you': 'forYou',
  'groups': 'groups',
  'help': 'help',
  'ideas': 'ideas',
  'journal': 'journal',
  'quests': 'quests',
  'rankings': 'rankings',
  'recommendations': 'forYou',
  'recruitment': 'recruitment',
  'rewind': 'rewind',
  'season-plan': 'seasons',
  'seasons': 'seasons',
  'shop': 'shop',
  'tierlists': 'tierlists',
  'today': 'today',
  'together': 'together',
  'updates': 'updates',
  'wrapped': 'rewind',
}

// Pages about one thing, which the site describes in #nyoru-presence
const subjects: Record<string, { text: StringName, button?: StringName }> = {
  anime: { text: 'viewAnime', button: 'buttonAnime' },
  awards: { text: 'awards' },
  character: { text: 'character' },
  group: { text: 'group', button: 'buttonGroup' },
  list: { text: 'list', button: 'buttonList' },
  marathon: { text: 'marathon' },
  profile: { text: 'profile', button: 'buttonProfile' },
  recruitment: { text: 'recruitment' },
  staff: { text: 'staff' },
  studio: { text: 'studio' },
  tierlist: { text: 'tierlist', button: 'buttonList' },
  wrapped: { text: 'rewind' },
}

// Private pages and staff tools: nothing is shown there, not even "Browsing"
const hidden = /^\/(?:access-blocked|admin|appeals|authorize|chat|discord-relink|forgot-password|help\/(?:admin|tickets)|login|maintenance|messages|notifications|oauth|offline|proposals|register|reset-password|room|screen|settings|support|verify-email)(?:\/|$)/

// About as many characters as fit on the first line of the activity card, together with the episode number
const TITLE_LENGTH = 24

function clock(seconds: number): string {
  const total = Math.floor(seconds)
  const pad = (n: number) => String(n).padStart(2, '0')
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  return hours
    ? `${hours}:${pad(minutes)}:${pad(total % 60)}`
    : `${minutes}:${pad(total % 60)}`
}

let startTimestamp = Math.floor(Date.now() / 1000)
let currentKey = ''
let iframePlayback: Playback | null = null

presence.on('iFrameData', (data: Playback) => {
  iframePlayback = data
})

function getPlayback(player?: string): Playback | null {
  if (player === 'embed')
    return iframePlayback

  const video = document.querySelector<HTMLVideoElement>('video[data-nyoru-player]')
  return video && Number.isFinite(video.duration)
    ? video
    : null
}

function fill(text: string, ...values: (string | undefined)[]): string {
  return text.replace(/\{(\d)\}/g, (_, index) => values[Number(index)] ?? '')
}

presence.on('UpdateData', async () => {
  const { hostname, pathname, search } = document.location
  // The site leaves out titles of private lists, so whatever is here can be shown
  const data = document.querySelector<HTMLElement>('#nyoru-presence')?.dataset ?? {}
  const strings = await getStrings()
  const [privacy, showBrowsing, showPaused, titleAsName, showCovers, showRoom, showTimestamps, showButtons] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('browsing'),
    presence.getSetting<boolean>('paused'),
    presence.getSetting<boolean>('titleAsName'),
    presence.getSetting<boolean>('covers'),
    presence.getSetting<boolean>('room'),
    presence.getSetting<boolean>('timestamps'),
    presence.getSetting<boolean>('buttons'),
  ])

  // The site is a single page app, so opening another page or episode does not reload this script
  const key = `${pathname}:${data.episode}:${data.player}`
  if (key !== currentKey) {
    currentKey = key
    iframePlayback = null
    startTimestamp = Math.floor(Date.now() / 1000)
  }

  if (hidden.test(pathname))
    return presence.clearActivity()

  const isTv = hostname.startsWith('tv.') || /^\/tv(?:\/|$)/.test(pathname)
  const isRecruitment = hostname.startsWith('rekrutacja.')
  // TV mode does not expose the age rating, so it is treated like anime rated 18+
  const showDetails = !privacy && !isTv && data.adult !== '1'
  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
    startTimestamp,
  }

  if (data.page === 'watch') {
    const { title, slug, episode, episodes, episodeTitle, player, room } = data
    const playback = getPlayback(player)

    if (playback?.paused && !showPaused)
      return presence.clearActivity()

    if (showDetails && title) {
      const number = fill(episodes ? strings.episodeShortOf : strings.episodeShort, episode, episodes)
      // Discord cuts the end of a long line, so the title is shortened and the episode number stays visible
      const shortTitle = title.length > TITLE_LENGTH
        ? `${title.slice(0, TITLE_LENGTH - 1).trimEnd()}…`
        : title
      if (shortTitle !== title)
        presenceData.largeImageText = title

      if (titleAsName)
        presenceData.name = title
      // Name and episode stay on the first line, so it does not change between playing and paused
      presenceData.details = `${shortTitle} · ${number}`
      presenceData.statusDisplayType = StatusDisplayType.Details
      presenceData.state = episodeTitle
      presenceData.detailsUrl = `https://nyoru.pl/anime/${slug}`
      // Built by hand, because the current address may contain the code of a private room
      presenceData.buttons = [
        { label: strings.buttonEpisode, url: `https://nyoru.pl/anime/${slug}/watch?ep=${episode}` },
        { label: strings.buttonAnime, url: `https://nyoru.pl/anime/${slug}` },
      ]
    }
    else {
      presenceData.details = isTv ? strings.tv : strings.adultAnime
    }

    if (showRoom && Number(room) > 1)
      presenceData.largeImageText = fill(strings.room, room)

    if (playback) {
      presenceData.smallImageKey = playback.paused ? Assets.Pause : Assets.Play
      presenceData.smallImageText = playback.paused ? strings.paused : strings.playing

      if (playback.paused) {
        // Discord cannot stop a progress bar, so a paused episode gets its position as plain text instead
        delete presenceData.startTimestamp
        if (presenceData.state)
          presenceData.largeImageText ??= presenceData.state
        presenceData.state = fill(strings.pausedAt, clock(playback.currentTime), clock(playback.duration))
      }
      else {
        const [start, end] = getTimestamps(playback.currentTime, playback.duration)
        presenceData.startTimestamp = start
        presenceData.endTimestamp = end
      }
    }
  }
  else if (!showBrowsing) {
    return presence.clearActivity()
  }
  else {
    const [section = ''] = pathname.split('/').filter(Boolean)
    const subject = subjects[data.page ?? '']
    const query = section === 'browse' && !privacy && new URLSearchParams(search).get('search')

    if (data.page === 'discussion' && showDetails) {
      presenceData.details = fill(strings.discussion, data.subtitle)
      presenceData.state = data.title
      presenceData.smallImageKey = Assets.Reading
    }
    else if (subject) {
      presenceData.details = strings[subject.text]

      if (showDetails && data.title) {
        const hasAuthor = data.subtitle && ['list', 'tierlist'].includes(data.page ?? '')

        presenceData.state = hasAuthor
          ? fill(strings.by, data.title, data.subtitle)
          : data.title
        if (subject.button) {
          presenceData.buttons = [
            { label: strings[subject.button], url: `https://nyoru.pl${pathname}` },
          ]
        }
      }
    }
    else if (/^\/tierlists\/(?:new|[^/]+\/edit)$/.test(pathname)) {
      presenceData.details = strings.tierlistEdit
      presenceData.smallImageKey = Assets.Writing
    }
    else if (query) {
      presenceData.details = strings.searchFor
      presenceData.state = query
      presenceData.smallImageKey = Assets.Search
    }
    else if (pathname === '/' && !isTv && !isRecruitment) {
      presenceData.details = strings.home
    }
    else {
      const name = isRecruitment ? 'recruitment' : sections[section]

      presenceData.details = strings.browsing
      if (name)
        presenceData.state = strings[name]
    }
  }

  if (showCovers && showDetails && data.image)
    presenceData.largeImageKey = new URL(data.image, document.location.origin).href
  if (!showButtons)
    delete presenceData.buttons
  if (!showTimestamps) {
    delete presenceData.startTimestamp
    delete presenceData.endTimestamp
  }

  presence.setActivity(presenceData)
})
