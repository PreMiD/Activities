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
    playing: 'general.playing',
    progress: 'nyoru.progress',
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

function clock(seconds: number): string {
  const s = Math.floor(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h
    ? `${h}:${pad(m)}:${pad(s % 60)}`
    : `${m}:${pad(s % 60)}`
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
      const number = fill(episodes ? strings.episodeOf : strings.episode, episode, episodes)

      if (titleAsName)
        presenceData.name = title
      presenceData.details = title
      presenceData.statusDisplayType = StatusDisplayType.Details
      presenceData.state = episodeTitle
        ? `${number} - ${episodeTitle}`
        : number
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
        delete presenceData.startTimestamp
        // Discord shows no progress bar for a paused video, so the position goes into the text
        const position = fill(strings.progress, clock(playback.currentTime), clock(playback.duration))
        presenceData.state = presenceData.state
          ? `${presenceData.state} (${position})`
          : position
      }
      else {
        [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestamps(playback.currentTime, playback.duration)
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
