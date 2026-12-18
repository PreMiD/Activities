import { ActivityType, Assets, getTimestamps, timestampFromFormat } from 'premid'

const presence = new Presence({
  clientId: '745261937092198532',
})

const logo = 'https://cdn.rcd.gg/PreMiD/websites/Y/Yandex%20Music/assets/logo.png'

const pauseSelectors = [
  '[data-test-id="PAUSE_BUTTON"]',
  '[data-test-id="MY_VIBE_PAUSE_BUTTON"]',
]

const playerBarSelectors = [
  '[class*="PlayerBarDesktopWithBackgroundProgressBar_root"]',
  '[class*="PlayerBarMobile_root"]',
  '[class*="VibePlayerBar_root"]',
  '[class^="PlayerBar_root"], [class*=" PlayerBar_root"]',
  '[class*="SonataFullscreenControlsDesktop_root"]',
  '[class*="SonataFullscreenControlsMobile_root"]',
  '[data-test-id="PLAYERBAR_DESKTOP"]',
  '[data-test-id="MOBILE_PLAYERBAR"]',
  '[data-test-id="VIBE_PLAYERBAR"]',
  '[data-test-id="FULLSCREEN_PLAYER_MODAL"]',
]

const desktopRootSelectors = [
  '[class*="PlayerBarDesktopWithBackgroundProgressBar_root"]',
  '[class*="PlayerBarMobile_root"]',
  '[class^="PlayerBar_root"], [class*=" PlayerBar_root"]',
  '[class*="SonataFullscreenControlsDesktop_root"]',
  '[class*="SonataFullscreenControlsMobile_root"]',
  '[data-test-id="PLAYERBAR_DESKTOP"]',
  '[data-test-id="MOBILE_PLAYERBAR"]',
  '[data-test-id="FULLSCREEN_PLAYER_MODAL"]',
]

const timecodeSelectors = {
  current: [
    '[data-test-id="TIMECODE_TIME_START"]',
    '[class*="TimecodeGroup_timecode_current"]',
    '[class*="ProgressTimecode_timecodeGroupCurrent"]',
    '[class*="Timecode_root_start"]',
  ],
  total: [
    '[data-test-id="TIMECODE_TIME_END"]',
    '[class*="TimecodeGroup_timecode_end"]',
    '[class*="Timecode_root_end"]',
  ],
}

const combinedTimecodeSelectors = [
  '[class*="ProgressTimecode_timecodeTooltip"]',
  '[class*="TimecodeTooltip_timecode"]',
  '[class*="VibePlayerbarTimecodeWithOverlay_timecode"]',
  '[class*="VibePlayerbarTimecodeWithTooltip_timecode"]',
  '[data-test-id="VIBE_PLAYERBAR_TIMECODE"]',
]

const coverSelectors = [
  '[class*="PlayerBarDesktopWithBackgroundProgressBar_coverContainer"] img',
  '[class*="PlayerBarMobile_coverContainer"] img',
  '[class*="AlbumCover_coverContainer"] img',
  '[data-test-id="PLAYERBAR_DESKTOP_COVER_CONTAINER"] img',
  '[data-test-id="VIBE_ALBUM_COVER"] img',
  'img[class*="PlayerBarDesktopWithBackgroundProgressBar_cover__"]',
  'img[class*="PlayerBarMobile_cover__"]',
  'img[class*="AlbumCover_cover__"]',
]

function isHiddenOrInert(element: Element): boolean {
  return Boolean(element.closest('[hidden], [inert]'))
}

function isConcealed(element: Element): boolean {
  let node: Element | null = element

  while (node) {
    if (node.hasAttribute('hidden') || node.hasAttribute('inert'))
      return true

    if (!node.closest('svg') && node.getAttribute('aria-hidden') === 'true')
      return true

    node = node.parentElement
  }

  return false
}

function parseTimecode(value?: string | null): number | undefined {
  const timecode = value?.trim()

  if (!timecode || !/^\d+(?::\d{1,2}(?::\d{1,2})?)?$/.test(timecode))
    return undefined

  const parts = timecode.split(':').map(part => Number.parseInt(part, 10))

  while (parts.length < 3) parts.unshift(0)

  const minutes = parts[parts.length - 2] ?? 0
  const seconds = parts[parts.length - 1] ?? 0

  if (minutes >= 60 || seconds >= 60)
    return undefined

  return timestampFromFormat(timecode)
}

function getTimecode(selectors: string[]): number | undefined {
  for (const selector of selectors) {
    const timecode = parseTimecode(document.querySelector(selector)?.textContent)

    if (timecode !== undefined)
      return timecode
  }
}

function getTimecodes(): [number | undefined, number | undefined] {
  const current = getTimecode(timecodeSelectors.current)
  const total = getTimecode(timecodeSelectors.total)

  if (current !== undefined && total !== undefined)
    return [current, total]

  for (const selector of combinedTimecodeSelectors) {
    for (const element of document.querySelectorAll(selector)) {
      const [start, end] = (element.textContent ?? '').split('/').map(parseTimecode)

      if (start !== undefined && end !== undefined)
        return [current ?? start, total ?? end]
    }
  }

  return [current, total]
}

function getHref(icon: Element): string | null {
  return icon.getAttribute('href')
    ?? icon.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
    ?? icon.getAttribute('xlink:href')
}

function isDomPlaying(): boolean {
  for (const root of document.querySelectorAll(playerBarSelectors.join(', '))) {
    if (isConcealed(root))
      continue

    for (const control of root.querySelectorAll(pauseSelectors.join(', '))) {
      if (!isConcealed(control))
        return true
    }

    for (const icon of root.querySelectorAll('use')) {
      if (!isConcealed(icon) && getHref(icon)?.includes('pause'))
        return true
    }
  }

  return false
}

function isPlaying(): boolean {
  const playbackState = navigator.mediaSession?.playbackState

  if (playbackState === 'playing' || playbackState === 'paused')
    return playbackState === 'playing'

  return isDomPlaying()
}

function getArtwork(metadata?: MediaMetadata | null): string {
  const artwork = metadata?.artwork ?? []

  for (let i = artwork.length - 1; i >= 0; i--) {
    const src = artwork[i]?.src

    if (src?.startsWith('https://'))
      return src
  }

  for (const selector of coverSelectors) {
    for (const cover of document.querySelectorAll<HTMLImageElement>(selector)) {
      if (isHiddenOrInert(cover))
        continue

      const src = cover.currentSrc || cover.src

      if (src?.startsWith('https://'))
        return src
    }
  }

  return logo
}

function getDomTrackInfo(): { title?: string, artist?: string } {
  for (const root of document.querySelectorAll(desktopRootSelectors.join(', '))) {
    if (isConcealed(root))
      continue

    const titleElement = root.querySelector(
      '[class*="Meta_title__"], [class*="EntityMeta_title__"], [data-test-id="TRACK_TITLE"]',
    )
    const title = titleElement && !isConcealed(titleElement)
      ? titleElement.textContent?.trim()
      : undefined

    if (!title)
      continue

    const artists: string[] = []
    const artistElements = root.querySelectorAll(
      '[class*="Meta_link__"], [class*="EntityMeta_artistLink__"], [data-test-id="SEPARATED_ARTIST_TITLE"]',
    )

    for (const element of artistElements) {
      if (isConcealed(element))
        continue

      const text = element.textContent?.trim()

      if (text && !artists.includes(text))
        artists.push(text)
    }

    if (artists.length === 0) {
      const caption = root.querySelector(
        '[class*="Meta_artistCaption__"], [class*="EntityMeta_artistCaption__"]',
      )

      if (caption && !isConcealed(caption)) {
        const text = caption.textContent?.trim()

        if (text)
          artists.push(text)
      }
    }

    return { title, artist: artists.join(', ') || undefined }
  }

  for (const root of document.querySelectorAll('[class*="VibePlayerBar_root"], [data-test-id="VIBE_PLAYERBAR"]')) {
    if (isConcealed(root))
      continue

    const textElements = root.querySelectorAll(
      '[class*="VibePlayerbarTrackName_trackNameText"], [class*="VibePlayerbarTimecodeContent_trackName"], [data-test-id="VIBE_PLAYERBAR_TRACK_NAME"]',
    )

    for (const element of textElements) {
      if (isConcealed(element))
        continue

      const content = Array.from(element.children).find(child => child.getAttribute('aria-hidden') !== 'true')
      const text = (content ?? element).textContent?.trim()

      if (!text)
        continue

      const separator = text.indexOf('—')

      if (separator === -1)
        return { title: text }

      return {
        title: text.slice(separator + 1).trim() || undefined,
        artist: text.slice(0, separator).trim() || undefined,
      }
    }
  }

  return {}
}

function getTrackInfo(metadata?: MediaMetadata | null): { title?: string, artist?: string } {
  let title = metadata?.title?.trim() || undefined
  let artist = metadata?.artist?.trim() || metadata?.album?.trim() || undefined

  if (!title || !artist) {
    const dom = getDomTrackInfo()
    title ||= dom.title
    artist ||= dom.artist
  }

  return { title, artist }
}

presence.on('UpdateData', async () => {
  if (!isPlaying())
    return presence.clearActivity()

  const metadata = navigator.mediaSession?.metadata
  const { title, artist } = getTrackInfo(metadata)

  if (!title)
    return presence.clearActivity()

  const presenceData: PresenceData = {
    type: ActivityType.Listening,
    smallImageKey: Assets.Play,
    largeImageKey: getArtwork(metadata),
    details: title,
  }

  if (artist)
    presenceData.state = artist

  const [currentTime, duration] = getTimecodes()

  if (currentTime !== undefined && duration) {
    const [startTimestamp, endTimestamp] = getTimestamps(
      currentTime,
      duration,
    )

    presenceData.startTimestamp = startTimestamp
    presenceData.endTimestamp = endTimestamp
  }

  presence.setActivity(presenceData)
})
