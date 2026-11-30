import { ActivityType, StatusDisplayType } from 'premid'

// UORealms (uorealms.com): the game a member is playing, every game by name, and otherwise which part of the site they are
// on. The site shows its pages inside one frame (#site-content-frame) and keeps the shown page in the address
// (/games/<game>/ for its own pages, /?view=camp|campfire&content=/<path> for account.uorealms.com pages). Every game page
// holds its player in a frame (Play <game>): DOS and Commodore games under /dos-games/, door games under /doors/.
// Private places (Codex, account settings, alerts, messages) never show more than "Browsing UORealms".

const presence = new Presence({ clientId: '1026588184747970650' })
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.imgur.com/onRW0Xh.png',
  Radio = 'https://i.imgur.com/Vf1dGgw.png',
}

const ACCOUNT = 'https://account.uorealms.com'
const SITE = 'https://uorealms.com/'
// Play Now on any status that isn't already on a game (Jason, 30 Nov 2026: bring people into the site)
const GAMES = 'https://uorealms.com/games/'

interface Shown {
  // the shown page's own address (its origin decides uorealms.com or account.uorealms.com)
  url: URL
  // the shown page's document when it can be read (uorealms.com pages); null for account.uorealms.com pages in the frame
  doc: Document | null
}

interface Game {
  key: string
  title: string
  kind: string
  page: string
  image?: string
  live: boolean
}

// the game being played and when it started, so the time keeps counting while the member stays in it
let playing: { key: string, since: number } | null = null

function shown(): Shown {
  const here = new URL(document.location.href)
  const frame = document.querySelector<HTMLIFrameElement>('#site-content-frame')
  if (!frame || frame.hidden)
    return { url: here, doc: document }
  try {
    const doc = frame.contentDocument
    if (doc && doc.location.origin === here.origin && doc.location.href !== 'about:blank') {
      return {
        url: new URL(doc.location.href),
        doc,
      }
    }
  }
  catch { /* a page from another site in the frame: read from the address below */ }
  // a page from account.uorealms.com in the frame: the address names it (?view=camp|campfire|support&content=/path)
  const view = here.searchParams.get('view') ?? ''
  const content = here.searchParams.get('content')
  if (content && ['camp', 'campfire', 'support'].includes(view)) {
    try {
      return {
        url: new URL(content, ACCOUNT),
        doc: null,
      }
    }
    catch { /* not a page address: the shown page stays the site itself */ }
  }
  if (view === 'bazaar') {
    return {
      url: new URL('/bazaar/', here.origin),
      doc: null,
    }
  }
  return { url: here, doc: document }
}

// is this player frame on screen (the game is in view, so it is being played)
function inView(frame: HTMLIFrameElement): boolean {
  const view = frame.ownerDocument.defaultView
  if (!view || !frame.getAttribute('src'))
    return false
  const box = frame.getBoundingClientRect()
  return box.height > 0 && box.bottom > 0 && box.top < view.innerHeight
}

// a DOS game is running once its screen is drawn and the player's loading spinner (#loader) is gone or hidden
function dosRunning(doc: Document): boolean {
  const loader = doc.getElementById('loader')
  return !!doc.querySelector('#dos canvas') && (!loader || loader.style.display === 'none')
}

// what kind of game a player address is, and whether the game in it is running
function player(frame: HTMLIFrameElement): { kind: string, live: boolean } | null {
  let src: URL
  try {
    src = new URL(frame.getAttribute('src') ?? '', frame.ownerDocument.location.href)
  }
  catch {
    return null
  }
  let inner: Document | null = null
  try {
    inner = frame.contentDocument
  }
  catch { /* a player from another site: only whether it is on screen can be known */ }
  const path = src.pathname
  if (src.origin === ACCOUNT && path.startsWith('/play/')) {
    return {
      kind: 'UORealms Original',
      live: inView(frame),
    }
  }
  if (path.startsWith('/dos-games/c64-'))
    return { kind: 'Commodore 64', live: !!inner?.querySelector('.ejs_canvas_parent') }
  if (path.startsWith('/dos-games/vic20-'))
    return { kind: 'VIC 20', live: !!inner?.querySelector('.ejs_canvas_parent') }
  if (path.startsWith('/dos-games/bbs/')) {
    return {
      kind: 'BBS',
      live: inView(frame),
    }
  }
  if (path.startsWith('/dos-games/'))
    return { kind: 'DOS game', live: !!inner && dosRunning(inner) }
  if (path.startsWith('/doors/')) {
    const live = !!inner?.querySelector('.xterm') && inner?.querySelector<HTMLElement>('.door-note')?.hidden === true && !inner?.querySelector('.door-ended')
    return {
      kind: path.startsWith('/doors/super-nes-console/')
        ? 'Super NES'
        : 'Door game',
      live,
    }
  }
  if (path.startsWith('/games-web/')) {
    return {
      kind: 'Door game',
      live: inView(frame),
    }
  }
  if (path.startsWith('/fortune/')) {
    return {
      kind: 'UORealms Original',
      live: inView(frame),
    }
  }
  return null
}

// the game on the shown page: its title, kind, page and picture, and whether it is being played now
function gameOn(page: Shown): Game | null {
  const doc = page.doc
  if (!doc)
    return null
  const path = page.url.pathname
  // the Console Games page: the chosen game plays in a frame titled with its name (?title= in its address)
  if (/^\/games\/consoles\/?$/.test(path)) {
    const frame = doc.querySelector<HTMLIFrameElement>('iframe[src*="/doors/"]')
    const found = frame
      ? player(frame)
      : null
    if (!frame || !found)
      return null
    const src = new URL(frame.getAttribute('src') ?? '', doc.location.href)
    const title = src.searchParams.get('title') || frame.title
    const item = src.searchParams.get('item') ?? ''
    return {
      key: `console/${item}`,
      title,
      kind: found.kind,
      page: `https://uorealms.com/games/consoles/?game=${encodeURIComponent(item)}`,
      live: found.live,
    }
  }
  // a game's own page: its title and picture from the page, its player from the Play frame
  const own = path.match(/^\/games\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/)
  if (own && own[1] !== 'all') {
    const title = (doc.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content ?? doc.title).replace(/\s*\|\s*UORealms$/, '').trim()
    const frame = doc.querySelector<HTMLIFrameElement>('iframe[title^="Play "]')
    const found = frame
      ? player(frame)
      : null
    const image = doc.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content
    return {
      key: own[1]!,
      title,
      kind: found?.kind ?? '',
      page: `https://uorealms.com/games/${own[1]}/`,
      ...(image?.startsWith('https://')
        ? { image }
        : {}),
      live: !!found?.live,
    }
  }
  // a player opened on its own (/dos-games/<game>/, /doors/<game>/)
  if (/^\/(?:dos-games|doors)\/[^/]+\/?$/.test(path)) {
    const kind = path.startsWith('/dos-games/c64-')
      ? 'Commodore 64'
      : path.startsWith('/dos-games/vic20-')
        ? 'VIC 20'
        : path.startsWith('/doors/')
          ? 'Door game'
          : 'DOS game'
    const live = path.startsWith('/doors/')
      ? doc.querySelector<HTMLElement>('.door-note')?.hidden === true && !doc.querySelector('.door-ended')
      : kind === 'DOS game'
        ? dosRunning(doc)
        : !!doc.querySelector('.ejs_canvas_parent')
    return {
      key: path,
      title: doc.title.replace(/\s+at UORealms$/, '').trim(),
      kind,
      page: '',
      live,
    }
  }
  return null
}

// the part of the site the shown page belongs to (never a member's name, a message or a private page)
function area(page: Shown, game: Game | null): { details: string, state?: string } {
  const { origin, pathname: path } = page.url
  if (origin === ACCOUNT) {
    if (/^\/campfire\/(?:forums|threads|posts)(?:\/|$)/.test(path))
      return { details: 'In the Campfire', state: 'Forums' }
    if (path.startsWith('/campfire/groups'))
      return { details: 'In the Campfire', state: 'Groups' }
    if (path.startsWith('/campfire/events'))
      return { details: 'In the Campfire', state: 'Events' }
    if (path.startsWith('/campfire/media'))
      return { details: 'In the Campfire', state: 'Media library' }
    if (/^\/campfire\/members\/./.test(path))
      return { details: 'In the Campfire', state: 'Visiting a Camp Profile' }
    if (path.startsWith('/campfire/members'))
      return { details: 'In the Campfire', state: 'Members' }
    if (path.startsWith('/campfire/badges'))
      return { details: 'In the Campfire', state: 'Badges' }
    if (path === '/campfire' || path.startsWith('/campfire/'))
      return { details: 'In the Campfire' }
    if (path.startsWith('/camp/bazaar'))
      return { details: 'Browsing the Bazaar' }
    if (path === '/camp' || path.startsWith('/camp/'))
      return { details: 'At Camp' }
    if (path.startsWith('/support'))
      return { details: 'Browsing Support' }
    return { details: 'Browsing UORealms' }
  }
  if (path === '/' || path === '/index.html')
    return { details: 'Browsing UORealms', state: 'Homepage' }
  if (path.startsWith('/bazaar'))
    return { details: 'Browsing the Bazaar' }
  if (/^\/games\/all\/?$/.test(path))
    return { details: 'Browsing Games', state: 'All Games' }
  if (/^\/games\/consoles\/?$/.test(path))
    return { details: 'Browsing Games', state: 'Console Games' }
  if (game)
    return { details: 'Browsing Games', state: game.title }
  // the Games page itself is drawn from /game-experience-review/ (shown at /games/)
  if (path.startsWith('/games') || path.startsWith('/game-experience-review'))
    return { details: 'Browsing Games' }
  if (path.startsWith('/wiki'))
    return { details: 'Reading the Wiki' }
  if (path.startsWith('/care-hub'))
    return { details: 'In the Care Hub' }
  if (path.startsWith('/support'))
    return { details: 'Browsing Support' }
  return { details: 'Browsing UORealms' }
}

// a link anyone can open for the shown page (Jason, 30 Nov 2026: everything in the status clicks through): the page itself on
// uorealms.com; a Keystone page through the site (?view=...&content=...); a private place, or a member's own profile, only
// the part of the site it belongs to, never the member
function pageLink(page: Shown): string {
  const { origin, pathname: path } = page.url
  if (origin === ACCOUNT) {
    const through = (view: string, content: string): string => `${SITE}?view=${view}&content=${encodeURIComponent(content)}`
    if (/^\/campfire\/members\/./.test(path))
      return through('campfire', '/campfire/members')
    if (path === '/campfire' || path.startsWith('/campfire/'))
      return through('campfire', path)
    if (path === '/camp' || path.startsWith('/camp/'))
      return through('camp', '/camp')
    if (path.startsWith('/support'))
      return through('support', '/support')
    return SITE
  }
  if (path.startsWith('/bazaar'))
    return `${SITE}?view=bazaar&content=%2F`
  return SITE.replace(/\/$/, '') + (path || '/')
}

// the song on UORadio when it is playing (the site's own radio bar, #uoradio-pro)
function radioSong(): string | null {
  try {
    const radio = document.querySelector<HTMLIFrameElement>('#uoradio-pro')?.contentDocument
    const audio = radio?.querySelector('audio')
    if (!radio || !audio || audio.paused)
      return null
    return radio.querySelector('.radio-player-song-title')?.textContent?.trim() || 'UORadio'
  }
  catch {
    return null
  }
}

presence.on('UpdateData', async () => {
  // if the settings cannot be read, show the private status rather than keep the last one
  const [privacy, gameAsName, showButtons, showRadio] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('gameAsName'),
    presence.getSetting<boolean>('buttons'),
    presence.getSetting<boolean>('radio'),
  ]).catch(() => [true, false, false, false])

  const page = shown()
  const game = gameOn(page)

  if (game?.live) {
    if (!playing || playing.key !== game.key) {
      playing = {
        key: game.key,
        since: Math.floor(Date.now() / 1000),
      }
    }
  }
  else {
    playing = null
  }

  if (privacy) {
    presence.setActivity({
      name: 'UORealms',
      type: ActivityType.Playing,
      details: playing ? 'Playing a game' : 'Browsing UORealms',
      largeImageKey: ActivityAssets.Logo,
      largeImageUrl: SITE,
      startTimestamp: playing ? playing.since : browsingTimestamp,
    })
    return
  }

  if (game && playing) {
    const gamePage = game.page || pageLink(page)
    presence.setActivity({
      // "Show game as activity name" (on to start): the member list and the profile read "Playing The Oregon Trail"
      name: gameAsName ? game.title : 'UORealms',
      type: ActivityType.Playing,
      statusDisplayType: gameAsName ? StatusDisplayType.Name : StatusDisplayType.Details,
      details: gameAsName
        ? (game.kind || 'Playing in the browser')
        : game.title,
      detailsUrl: gamePage,
      ...(gameAsName
        ? { state: 'on UORealms', stateUrl: SITE }
        : game.kind
          ? { state: game.kind, stateUrl: gamePage }
          : {}),
      largeImageKey: game.image ?? ActivityAssets.Logo,
      largeImageUrl: gamePage,
      smallImageKey: ActivityAssets.Logo,
      smallImageText: 'UORealms',
      smallImageUrl: SITE,
      startTimestamp: playing.since,
      ...(showButtons
        ? {
            buttons: [
              { label: 'Play Now', url: gamePage },
              { label: 'Visit UORealms', url: SITE },
            ],
          }
        : {}),
    })
    return
  }

  const song = showRadio
    ? radioSong()
    : null
  if (song) {
    presence.setActivity({
      name: 'UORadio',
      type: ActivityType.Listening,
      statusDisplayType: StatusDisplayType.Details,
      details: song,
      detailsUrl: SITE,
      state: 'UORadio on UORealms',
      stateUrl: SITE,
      largeImageKey: ActivityAssets.Radio,
      largeImageText: 'UORadio',
      largeImageUrl: SITE,
      smallImageKey: ActivityAssets.Logo,
      smallImageText: 'UORealms',
      smallImageUrl: SITE,
      startTimestamp: browsingTimestamp,
      ...(showButtons
        ? {
            buttons: [
              { label: 'Listen on UORealms', url: SITE },
              { label: 'Play Now', url: GAMES },
            ],
          }
        : {}),
    })
    return
  }

  const where = area(page, game)
  const here = game?.page || pageLink(page)
  presence.setActivity({
    name: 'UORealms',
    type: ActivityType.Playing,
    details: where.details,
    detailsUrl: here,
    ...(where.state
      ? { state: where.state, stateUrl: here }
      : {}),
    largeImageKey: game?.image ?? ActivityAssets.Logo,
    largeImageUrl: here,
    ...(game?.image
      ? { smallImageKey: ActivityAssets.Logo, smallImageText: 'UORealms', smallImageUrl: SITE }
      : {}),
    startTimestamp: browsingTimestamp,
    ...(showButtons
      ? {
          buttons: game?.page
            ? [
                { label: 'Play Now', url: game.page },
                { label: 'Visit UORealms', url: SITE },
              ]
            : here === SITE
              ? [
                  { label: 'Play Now', url: GAMES },
                  { label: 'Visit UORealms', url: SITE },
                ]
              : [
                  { label: 'View Page', url: here },
                  { label: 'Play Now', url: GAMES },
                ],
        }
      : {}),
  })
})
