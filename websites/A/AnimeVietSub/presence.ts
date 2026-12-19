import type { StoredPrivacy } from './privacy.js'
import { ActivityType, Assets, StatusDisplayType } from 'premid'
import {
  isPrivacyCommandMessage,
  migrateLegacyOverrides,
  parseStoredPrivacy,
  PRIVACY_MESSAGE_SOURCE,
  resolvePrivacy,
} from './privacy.js'
import { ensurePrivacyButton, removePrivacyButton } from './privacyUi.js'

const presence = new Presence({
  clientId: '1264754447276310599',
})

const privacyStorageKey = 'pmdAnimeVietSubPrivacy:v2'
const legacyPrivacyStorageKey = 'pmdAnimeVietSubPrivacyOverrides'
const privacyFrames = new Map<Window, string>()
let privateMode = false
let settingPrivacy = false
let privacyButtonShown = true
let lastBroadcastPrivacy: boolean | null = null
let lastBroadcastPrivacyButtonShown: boolean | null = null
let sessionPrivacyOverride: StoredPrivacy | null = null

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key)
  }
  catch {
    return null
  }
}

function storageSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value)
    return true
  }
  catch {
    return false
  }
}

function storageRemove(key: string): void {
  try {
    localStorage.removeItem(key)
  }
  catch {}
}

function readStoredPrivacy(): StoredPrivacy | null {
  if (sessionPrivacyOverride)
    return sessionPrivacyOverride
  const stored = parseStoredPrivacy(storageGet(privacyStorageKey))
  if (stored)
    return stored

  const migrated = migrateLegacyOverrides(storageGet(legacyPrivacyStorageKey))
  if (migrated && storageSet(privacyStorageKey, JSON.stringify(migrated)))
    storageRemove(legacyPrivacyStorageKey)
  return migrated
}

async function refreshPrivacy(): Promise<boolean> {
  const [setting, buttonShown] = await Promise.all([
    presence.getSetting<boolean>('privacy').catch(() => false),
    presence.getSetting<boolean>('privacy-shown').catch(() => true),
  ])
  settingPrivacy = setting ?? false
  privacyButtonShown = buttonShown ?? true

  const resolved = resolvePrivacy(settingPrivacy, readStoredPrivacy())
  if (!resolved.stored) {
    sessionPrivacyOverride = null
    storageRemove(privacyStorageKey)
  }
  privateMode = resolved.privateMode
  return privateMode
}

function sendPrivacyState(target: Window, origin: string): void {
  target.postMessage({
    source: PRIVACY_MESSAGE_SOURCE,
    type: 'state',
    privateMode,
    privacyButtonShown,
  }, origin)
}

function broadcastPrivacyState(force = false): void {
  const frameWindows = Array.from(document.querySelectorAll('iframe'))
    .map(frame => frame.contentWindow)
  const liveFrames = new Set(frameWindows)
  for (const frame of privacyFrames.keys()) {
    if (!liveFrames.has(frame))
      privacyFrames.delete(frame)
  }

  if (!force
    && lastBroadcastPrivacy === privateMode
    && lastBroadcastPrivacyButtonShown === privacyButtonShown) {
    return
  }

  lastBroadcastPrivacy = privateMode
  lastBroadcastPrivacyButtonShown = privacyButtonShown
  for (const [frame, origin] of privacyFrames) {
    try {
      sendPrivacyState(frame, origin)
    }
    catch {
      privacyFrames.delete(frame)
    }
  }
}

async function togglePrivacyMode(): Promise<void> {
  await refreshPrivacy()
  privateMode = !privateMode
  const override: StoredPrivacy = {
    privateMode,
    basedOnSetting: settingPrivacy,
  }
  if (!storageSet(privacyStorageKey, JSON.stringify(override)))
    sessionPrivacyOverride = override
  if (privacyButtonShown)
    ensurePrivacyButton(document, privateMode, () => void togglePrivacyMode())
  broadcastPrivacyState(true)
}

function isTrustedPlayerFrame(frame: HTMLIFrameElement): boolean {
  if (frame.closest('#player, #media-player, #video-player, .watch-player, .play-video'))
    return true
  const rect = frame.getBoundingClientRect()
  return frame.hasAttribute('allowfullscreen')
    && rect.width >= 300
    && rect.height >= 150
}

window.addEventListener('message', (event) => {
  if (!isPrivacyCommandMessage(event.data) || !event.source)
    return
  if (!event.origin || event.origin === 'null')
    return

  const pageFrames = Array.from(document.querySelectorAll('iframe'))
  const senderFrame = pageFrames
    .find(frame => frame.contentWindow === event.source)
  if (!senderFrame || !isTrustedPlayerFrame(senderFrame))
    return

  const target = event.source as Window
  privacyFrames.set(target, event.origin)

  void (async () => {
    if (event.data.type === 'toggle' && privacyButtonShown && isWatchPage())
      await togglePrivacyMode()
    else
      await refreshPrivacy()
    sendPrivacyState(target, event.origin)
  })()
})

function loadBrowsingTimestamp(): number {
  const now = Math.floor(Date.now() / 1000)
  try {
    const stored = Number.parseInt(
      sessionStorage.getItem('PMD_browsing_time') || '0',
      10,
    )
    if (stored > 0 && stored <= now)
      return stored
    sessionStorage.setItem('PMD_browsing_time', now.toString())
  }
  catch {}
  return now
}

const browsingTimestamp = loadBrowsingTimestamp()

interface IFrameData {
  currTime: number
  duration: number
  paused: boolean
  playbackRate: number
  receivedAt: number
}

let iFrameData: IFrameData | null = null

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/A/AnimeVietSub/assets/logo.png',
}

presence.on(
  'iFrameData',
  (data: {
    currTime: number
    duration: number
    paused: boolean
    playbackRate?: number
  }) => {
    if (Number.isFinite(data.duration) && data.duration > 0) {
      iFrameData = {
        currTime: data.currTime,
        duration: data.duration,
        paused: data.paused,
        playbackRate: data.playbackRate || 1,
        receivedAt: Date.now(),
      }
    }
  },
)

function getAnimeTitle(): string | null {
  const selectors = [
    'h1.Title',
    'h1.film-name',
    'h1.dynamic-name',
    'h1.title-detail',
    '.title-detail h1',
    '.film-info h1',
    '.anime-title h1',
    '.movie-detail h1',
    '.info h1',
    'h1',
  ]

  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector)
    if (el?.textContent?.trim())
      return el.textContent.trim()
  }

  const ogTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]')
  if (ogTitle?.content)
    return ogTitle.content.replace(/- AnimeVietsub.*$/i, '').trim()

  return null
}
function normalizeImageUrl(raw: string | null | undefined): string | undefined {
  if (!raw)
    return undefined
  try {
    const url = new URL(raw, document.location.href)
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : undefined
  }
  catch {
    return undefined
  }
}

function getAnimePoster(): string | undefined {
  const candidates: (string | null | undefined)[] = []

  const posterImages = document.querySelectorAll<HTMLImageElement>(
    'img[src*="/poster/"], img[data-src*="/poster/"]',
  )
  for (const img of posterImages)
    candidates.push(img.currentSrc || img.src, img.dataset.src)

  const imgSelectors = [
    '.Objf img',
    'figure.Objf img',
    '.Image img',
    'img.Image',
    '.film-poster img',
    '.poster img',
    '.detail-poster img',
    '#poster img',
  ]
  for (const selector of imgSelectors) {
    const img = document.querySelector<HTMLImageElement>(selector)
    if (img)
      candidates.push(img.currentSrc || img.src, img.dataset.src)
  }

  const metaSelectors = [
    'meta[property="og:image"]',
    'meta[itemprop="image"]',
    'meta[name="twitter:image"]',
    'link[rel="image_src"]',
  ]
  for (const selector of metaSelectors) {
    const meta = document.querySelector(selector)
    candidates.push(meta?.getAttribute('content') || meta?.getAttribute('href'))
  }

  for (const candidate of candidates) {
    const url = normalizeImageUrl(candidate)
    if (url)
      return url
  }
  return undefined
}

function getMainVideo(): HTMLVideoElement | null {
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video'))
    .filter(video => Number.isFinite(video.duration) && video.duration > 0)
  if (!videos.length)
    return null
  const sorted = videos.sort((a, b) => {
    const playingDiff = Number(!b.paused) - Number(!a.paused)
    const areaDiff = (b.offsetWidth * b.offsetHeight)
      - (a.offsetWidth * a.offsetHeight)
    return playingDiff || areaDiff
  })
  return sorted[0] ?? null
}

function mediaTimestamps(
  currTime: number,
  duration: number,
  playbackRate = 1,
): [number, number] {
  const now = Date.now() / 1000
  let rate = 1
  if (playbackRate > 0)
    rate = playbackRate
  return [
    Math.floor(now - currTime / rate),
    Math.floor(now + (duration - currTime) / rate),
  ]
}

function getEpisodeName(): string | null {
  const selectors = [
    '.episode.playing',
    '.episode-name',
    '.ep-name',
    '.episode.active',
    '.episodes a.active',
    '.server-item .btn.active',
    '.ep-item.active a',
    '#episode_page a.active',
  ]

  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector)
    if (el?.textContent?.trim())
      return el.textContent.trim()
  }

  const urlMatch = document.location.pathname.match(/(?:tap|ep|episode)-?(\d+)/i)
  if (urlMatch && urlMatch[1]) {
    return `Tập ${urlMatch[1]}`
  }

  return null
}

function isMovieAnime(title: string | null, episode: string | null): boolean {
  const ep = (episode ?? '').trim()
  if (/^(?:xem\s+)?(?:tập\s*)?(?:full|movie)$/i.test(ep) || /\bxem\s+full\b/i.test(ep) || /\bmovie\b/i.test(ep))
    return true
  if (/tap-full|\/full[-.]/i.test(document.location.pathname))
    return true
  const singleEpisode = !ep || /^(?:tập\s*)?0*1$/i.test(ep) || /^(?:xem\s+)?(?:tập\s*)?full$/i.test(ep)
  return singleEpisode
    && /\bthe movie\b|\bmovie\b|phim điện ảnh/i.test(title ?? '')
}

function isWatchPage(): boolean {
  const { pathname, href } = document.location

  if (/\/xem-phim\//i.test(pathname))
    return true
  if (/\/xem\//i.test(pathname))
    return true
  if (/\/tap-\d+/i.test(pathname))
    return true
  if (/[?&]tap=/i.test(href))
    return true

  if (document.querySelector('.watch-player, #media-player, #player, .play-video, #video-player')) {
    return true
  }

  return false
}

function isDetailPage(): boolean {
  const { pathname } = document.location
  return /^\/phim\//.test(pathname)
}

async function updateData(): Promise<void> {
  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  const [buttonsSetting, displayTypeSetting] = await Promise.all([
    presence.getSetting<boolean>('buttons').catch(() => true),
    presence.getSetting<number>('displayType').catch(() => 1),
    refreshPrivacy(),
  ])
  const buttons = buttonsSetting ?? true
  const displayType = displayTypeSetting ?? 1
  const { pathname, href } = document.location
  const watchPage = isWatchPage()
  const detailPage = isDetailPage()

  presenceData.name = 'AnimeVietSub'
  presenceData.statusDisplayType = displayType === 0
    ? StatusDisplayType.Name
    : StatusDisplayType.Details

  if (!watchPage)
    removePrivacyButton(document)

  if (watchPage) {
    delete presenceData.startTimestamp

    if (privacyButtonShown)
      ensurePrivacyButton(document, privateMode, () => void togglePrivacyMode())
    else
      removePrivacyButton(document)
    broadcastPrivacyState()

    const title = getAnimeTitle()
    const episode = getEpisodeName()
    const poster = getAnimePoster()

    presenceData.largeImageKey = poster ?? ActivityAssets.Logo

    if (title)
      presenceData.details = title

    let stateText = ''
    if (isMovieAnime(title, episode)) {
      stateText = 'Movie'
    }
    else if (episode) {
      const epStr = episode.trim()
      let epFormatted = ''
      if (/^\d+$/.test(epStr)) {
        epFormatted = `Tập: ${epStr}`
      }
      else if (/^tập\s+/i.test(epStr)) {
        epFormatted = epStr.replace(/^tập\s*/i, 'Tập: ')
      }
      else if (/^tập/i.test(epStr)) {
        epFormatted = epStr.replace(/^tập/i, 'Tập: ')
      }
      else {
        epFormatted = `Tập: ${epStr}`
      }

      const seasonMatch = (title || '').match(/season\s*(\d+)|\b(\d+)(?:st|nd|rd|th)\s*season/i)
        || document.querySelector<HTMLImageElement>('.Objf img')?.alt.match(/season\s*(\d+)|\b(\d+)(?:st|nd|rd|th)\s*season/i)

      if (seasonMatch) {
        const seasonNum = seasonMatch[1] || seasonMatch[2]
        stateText = `Mùa: ${seasonNum} ${epFormatted}`
      }
      else {
        stateText = epFormatted
      }
    }

    if (stateText)
      presenceData.state = stateText

    const video = getMainVideo()
    const freshIFrameData = iFrameData
      && Date.now() - iFrameData.receivedAt < 5000
      ? iFrameData
      : null

    if (video) {
      if (!video.paused) {
        [presenceData.startTimestamp, presenceData.endTimestamp] = mediaTimestamps(
          video.currentTime,
          video.duration,
          video.playbackRate,
        )
        presenceData.smallImageKey = Assets.Play
        presenceData.smallImageText = 'Đang phát'
      }
      else {
        presenceData.smallImageKey = Assets.Pause
        presenceData.smallImageText = 'Tạm dừng'
        presenceData.startTimestamp = browsingTimestamp
        delete presenceData.endTimestamp
      }
    }
    else if (freshIFrameData) {
      if (!freshIFrameData.paused) {
        [presenceData.startTimestamp, presenceData.endTimestamp] = mediaTimestamps(
          freshIFrameData.currTime,
          freshIFrameData.duration,
          freshIFrameData.playbackRate,
        )
        presenceData.smallImageKey = Assets.Play
        presenceData.smallImageText = 'Đang phát'
      }
      else {
        presenceData.smallImageKey = Assets.Pause
        presenceData.smallImageText = 'Tạm dừng'
        presenceData.startTimestamp = browsingTimestamp
        delete presenceData.endTimestamp
      }
    }

    if (buttons) {
      presenceData.buttons = [
        {
          label: 'Xem Anime',
          url: href,
        },
      ]
    }
  }
  else if (detailPage) {
    const title = getAnimeTitle()
    const poster = getAnimePoster()

    presenceData.largeImageKey = poster ?? ActivityAssets.Logo
    if (title) {
      presenceData.details = title
      if (isMovieAnime(title, null))
        presenceData.state = 'Movie'
      else
        presenceData.state = 'Đang xem'
    }
    else {
      presenceData.details = 'Đang xem'
    }

    if (buttons) {
      presenceData.buttons = [
        {
          label: 'Xem anime',
          url: href,
        },
      ]
    }
  }
  else {
    const pathMap: Record<string, string> = {
      'the-loai': 'Đang xem Thể loại',
      'danh-sach': 'Đang xem Danh sách',
      'bang-xep-hang': 'Đang xem Bảng xếp hạng',
      'lich-chieu': 'Đang xem Lịch chiếu',
      'tim-kiem': 'Đang tìm kiếm',
    }

    const firstSegment = pathname.split('/').filter(Boolean)[0] ?? ''

    if (!firstSegment) {
      presenceData.details = 'Trang Chủ'
      presenceData.state = 'Đang tìm anime'
    }
    else {
      presenceData.details = pathMap[firstSegment] ?? 'Đang lướt web'
    }

    if (firstSegment === 'tim-kiem') {
      presenceData.smallImageKey = Assets.Search
      presenceData.smallImageText = 'Tìm kiếm'

      const searchInput = document.querySelector<HTMLInputElement>('input[type="text"], input[name="q"], input.search-input, #search-input')
      if (searchInput?.value)
        presenceData.state = searchInput.value
    }
  }

  if (privateMode) {
    presenceData.details = 'Đang xem Anime'
    delete presenceData.state
    presenceData.largeImageKey = ActivityAssets.Logo
    delete presenceData.smallImageKey
    delete presenceData.smallImageText
    delete presenceData.startTimestamp
    delete presenceData.endTimestamp
    delete presenceData.buttons
  }

  if (typeof presenceData.details === 'string')
    presenceData.details = presenceData.details.slice(0, 128)
  if (typeof presenceData.state === 'string')
    presenceData.state = presenceData.state.slice(0, 128)

  if (presenceData.details)
    presence.setActivity(presenceData)
  else
    presence.clearActivity()
}

presence.on('UpdateData', async () => {
  try {
    await updateData()
  }
  catch {}
})
