import metadata from './metadata.json' with { type: 'json' }

const presence = new Presence({
  clientId: '1587480147831955498',
})

const browsingRoute = /^(?:\/|\/maps\/[^/]+|\/karaoke(?:\/(?:maps(?:\/[^/]+(?:\/(?:lyrics|preview))?)?|rankings|players\/[^/]+|profile|artists\/[^/]+|covers(?:\/[^/]+)?|requests(?:\/[^/]+)?|daily|weekly-challenge|vocals|(?:ja\/)?guides(?:\/[^/]+)?))?)$/
const soloPlayRoute = /^\/karaoke\/maps\/([^/]+)\/play$/
const roomRoute = /^\/karaoke\/multiplayer\/rooms\/[^/]+$/
const spectateRoute = /^\/karaoke\/spectate\/[^/]+$/
const editorRoute = /^\/karaoke\/(?:editor\/(?:project\/)?[^/]+|maps\/[^/]+\/edit)$/
const scoreRoute = /^\/karaoke\/scores\/[^/]+$/
const createRoutes = new Set(['/karaoke/create', '/karaoke/editor', '/karaoke/editor/new'])
const coverStorageKey = 'PMD_kstage_square_cover'
const coverRetryDelayMs = 5000
const titleTransitionMs = 1000

const strings = {
  en: {
    browsing: 'Browsing K-STAGE',
    searching: 'Searching songs',
    searchingFor: (query: string) => `Searching for “${displayLine(query, 128 - 'Searching for “”'.length)}”`,
    singing: 'Singing karaoke',
    singingOnStage: 'Singing on K-STAGE',
    singingTrack: (title: string) => `Singing ${title}`,
    paused: 'Karaoke paused',
    results: 'Viewing results',
    setup: 'Getting ready to sing',
    multiplayerResults: 'Viewing multiplayer results',
    inRoom: 'In a multiplayer room',
    spectating: 'Spectating karaoke',
    spectatingSinger: (name: string) => `Spectating ${name}`,
    browsingRooms: 'Browsing multiplayer rooms',
    settingUpRoom: 'Setting up a multiplayer room',
    joiningRoom: 'Joining multiplayer',
    creatingMap: 'Creating a karaoke map',
    editingMap: 'Editing a karaoke map',
    vocalStudio: 'In Vocal Studio',
  },
  ja: {
    browsing: 'K-STAGEを閲覧中',
    searching: '曲を検索中',
    searchingFor: (query: string) => `「${displayLine(query, 128 - '「」を検索中'.length)}」を検索中`,
    singing: 'カラオケで歌唱中',
    singingOnStage: 'K-STAGEで歌唱中',
    singingTrack: (title: string) => `「${title}」を歌唱中`,
    paused: 'カラオケを一時停止中',
    results: '結果を確認中',
    setup: '歌唱の準備中',
    multiplayerResults: 'マルチプレイの結果を確認中',
    inRoom: 'マルチプレイルームに参加中',
    spectating: 'カラオケを観戦中',
    spectatingSinger: (name: string) => `${name}さんを観戦中`,
    browsingRooms: 'マルチプレイルームを閲覧中',
    settingUpRoom: 'マルチプレイルームを作成中',
    joiningRoom: 'マルチプレイに参加中',
    creatingMap: 'カラオケ譜面を作成中',
    editingMap: 'カラオケ譜面を編集中',
    vocalStudio: 'ボーカルスタジオを利用中',
  },
}

type Status = Pick<PresenceData, 'name' | 'details' | 'state' | 'largeImageKey'>
type StatusStrings = (typeof strings)[keyof typeof strings]

interface SquareCoverRequest {
  url: string
  image?: Blob
}

let lastSoloSong: { path: string, title: string } | undefined
let soloTitleTransition: { path: string, startedAt: number } | undefined
let savedCoverUrl: string | null | undefined
let squareCoverRequest: SquareCoverRequest | undefined
let squareCoverRetry: { url: string, after: number } | undefined
let publishing = false

function visibleElement<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T | undefined {
  return [
    ...root.querySelectorAll<T>(selector),
  ].find(
    element => element.getClientRects().length > 0
      && !element.closest('[aria-hidden="true"], [hidden], [inert]')
      && getComputedStyle(element).visibility === 'visible',
  )
}

function displayLine(value: string, limit = 128): string {
  return value.slice(0, limit).replace(/[\uD800-\uDBFF]$/u, '')
}

function squareCoverUrl(source: string, mapId: string): string | undefined {
  const { origin } = document.location
  if (!URL.canParse(source, origin))
    return undefined

  const url = new URL(source, origin)
  if (
    url.origin !== origin
    || !url.pathname.startsWith(`/api/karaoke/maps/${mapId}/assets/`)
    || !/\.(?:avif|gif|jpe?g|png|webp)$/i.test(url.pathname)
  ) {
    return undefined
  }

  url.searchParams.set('artwork', 'square')
  return url.href
}

function pageCoverUrl(mapId: string): string | undefined {
  const images = [
    ...document.querySelectorAll<HTMLImageElement>('img.k-deck-disc-art'),
    ...document.querySelectorAll<HTMLImageElement>('img.karaoke-dynamic-backdrop__img'),
  ]
  for (const image of images) {
    const url = squareCoverUrl(image.currentSrc || image.src, mapId)
    if (url)
      return url
  }

  return undefined
}

function rememberCover(url: string) {
  if (url === savedCoverUrl)
    return

  savedCoverUrl = url
  try {
    sessionStorage.setItem(coverStorageKey, url)
  }
  catch {

  }
}

function storedCoverUrl(mapId: string): string | undefined {
  if (savedCoverUrl === undefined) {
    try {
      savedCoverUrl = sessionStorage.getItem(coverStorageKey)
    }
    catch {
      savedCoverUrl = null
    }
  }

  return savedCoverUrl
    ? squareCoverUrl(savedCoverUrl, mapId)
    : undefined
}

async function loadSquareCover(url: string): Promise<Blob | undefined> {
  try {
    const response = await fetch(url, { redirect: 'error' })
    if (response.ok && response.headers.get('content-type')?.startsWith('image/'))
      return await response.blob()
  }
  catch {
    // fallback to K-STAGE logo
  }

  return undefined
}

function soloCover(mapId: string): Blob | undefined {
  const url = pageCoverUrl(mapId) ?? storedCoverUrl(mapId)
  if (!url)
    return undefined

  if (squareCoverRequest?.url !== url) {
    if (squareCoverRetry?.url === url && performance.now() < squareCoverRetry.after)
      return undefined

    const request: SquareCoverRequest = { url }
    squareCoverRequest = request
    rememberCover(url)
    void loadSquareCover(url).then((image) => {
      if (squareCoverRequest !== request)
        return

      if (image?.size)
        request.image = image
      else
        retrySquareCover(url)
    })
  }

  return squareCoverRequest.image
}

function retrySquareCover(url: string) {
  squareCoverRequest = undefined
  squareCoverRetry = { url, after: performance.now() + coverRetryDelayMs }
}

function soloStatus(path: string, mapId: string, text: StatusStrings, privacy: boolean): Status {
  const player = visibleElement('[data-play-phase]')
  switch (player?.getAttribute('data-play-phase')) {
    case 'playing': {
      if (privacy)
        return { details: text.singing }

      const largeImageKey = soloCover(mapId) ?? metadata.logo
      const title = /^(.*) \| utau\.link$/.exec(document.title)?.[1]?.trim()
      if (!title)
        return { details: text.singing, largeImageKey }

      if (lastSoloSong?.title === title && lastSoloSong.path !== path) {
        const now = performance.now()
        if (soloTitleTransition?.path !== path)
          soloTitleTransition = { path, startedAt: now }
        // A new map can legitimately have the same title as the previous map.
        if (now - soloTitleTransition.startedAt < titleTransitionMs)
          return { details: text.singing, largeImageKey }
      }

      soloTitleTransition = undefined
      lastSoloSong = { path, title }
      return {
        name: displayLine(title),
        details: text.singingOnStage,
        largeImageKey,
      }
    }
    case 'paused':
      return { details: text.paused }
    case 'results':
      return { details: text.results }
    default: {
      if (!privacy) {
        const title = player?.querySelector('.k-play-setup__title')?.textContent?.trim()
        if (title)
          lastSoloSong = { path, title }
      }

      return { details: text.setup }
    }
  }
}

function multiplayerStatus(text: StatusStrings, privacy: boolean): Status {
  if (visibleElement('.k-match-results'))
    return { details: text.multiplayerResults }

  const player = visibleElement('[data-multiplayer-run-content]')?.closest('[data-play-phase]')
  if (player?.getAttribute('data-play-phase') === 'playing') {
    if (privacy)
      return { details: text.singing }

    const track = visibleElement('[data-testid="room-queue-item"][data-current="true"] .k-room-playlist-item__title')?.textContent?.trim()
    return {
      details: track
        ? displayLine(text.singingTrack(track))
        : text.singing,
    }
  }

  return { details: text.inRoom }
}

function spectatorStatus(text: StatusStrings, privacy: boolean): Status {
  if (privacy)
    return { details: text.spectating }

  const screen = visibleElement('[data-testid="solo-spectator-screen"]')
  if (!screen)
    return { details: text.spectating }

  const singer = visibleElement('.k-social-spectator-singer__text', screen)
  const name = singer?.querySelector('b')?.textContent?.trim()
    || visibleElement('[data-testid="solo-spectator-between"] b', screen)?.textContent?.trim()
  if (!name)
    return { details: text.spectating }

  const activityText = singer?.querySelector('span')?.textContent?.trim() ?? ''
  const song = /^(?:Singing (.+)|(.+) を歌唱中)$/.exec(activityText)
  const title = song?.[1] || song?.[2]

  return {
    details: displayLine(text.spectatingSinger(name)),
    ...(screen.dataset.hasGameplay === 'true' && title && {
      state: displayLine(text.singingTrack(title)),
    }),
  }
}

async function privacyEnabled(): Promise<boolean> {
  return (await presence.getSetting<boolean>('privacy').catch(() => true)) !== false
}

function currentStatus(privacy: boolean, shareSearchQuery?: boolean): Status | undefined | Promise<Status | undefined> {
  const { hostname, pathname, search } = document.location
  const path = pathname.replace(/\/+$/, '') || '/'
  const params = new URLSearchParams(search)
  if (hostname !== 'utau.link' || params.has('settings'))
    return undefined

  const language = document.documentElement.lang.toLowerCase().split('-')[0]
  const text = language === 'ja'
    ? strings.ja
    : strings.en
  const playMapId = soloPlayRoute.exec(path)?.[1]
  if (playMapId)
    return soloStatus(path, playMapId, text, privacy)
  squareCoverRequest = undefined
  soloTitleTransition = undefined

  if (roomRoute.test(path))
    return multiplayerStatus(text, privacy)
  if (spectateRoute.test(path))
    return spectatorStatus(text, privacy)
  if (path === '/karaoke/multiplayer')
    return { details: text.browsingRooms }
  if (path === '/karaoke/multiplayer/create')
    return { details: text.settingUpRoom }
  if (path === '/karaoke/join' || path === '/join')
    return { details: text.joiningRoom }
  if (createRoutes.has(path) || (path === '/karaoke' && params.get('create') === '1'))
    return { details: text.creatingMap }
  if (editorRoute.test(path))
    return { details: text.editingMap }
  if (scoreRoute.test(path))
    return { details: text.results }
  if (path === '/karaoke/vocals/studio' || (path === '/karaoke' && params.get('studio') === '1'))
    return { details: text.vocalStudio }
  if (!browsingRoute.test(path))
    return undefined

  const selectedMapId = !privacy && path === '/karaoke'
    ? params.get('map')
    : undefined
  const selectedCover = selectedMapId
    ? pageCoverUrl(selectedMapId)
    : undefined
  if (selectedCover)
    rememberCover(selectedCover)

  const query = visibleElement<HTMLInputElement>('input.k-search-input')?.value.trim()
  if (!query)
    return { details: text.browsing }
  if (privacy)
    return { details: text.searching }
  if (shareSearchQuery === undefined) {
    return presence.getSetting<boolean>('shareSearchQuery')
      .catch(() => false)
      // Privacy, the route, and the query can change while the setting loads.
      .then(async share => currentStatus(await privacyEnabled(), share === true))
  }

  return {
    details: shareSearchQuery
      ? text.searchingFor(query)
      : text.searching,
  }
}

presence.on('UpdateData', async () => {
  // A cover upload can take longer than an update tick. Keep updates in order.
  if (publishing)
    return

  publishing = true
  try {
    const status = await currentStatus(await privacyEnabled())
    if (!status) {
      presence.clearActivity()
      return
    }

    try {
      await presence.setActivity({ largeImageKey: metadata.logo, ...status })
    }
    catch (error) {
      if (!squareCoverRequest?.image || squareCoverRequest.image !== status.largeImageKey)
        throw error

      retrySquareCover(squareCoverRequest.url)
    }
  }
  finally {
    publishing = false
  }
})
