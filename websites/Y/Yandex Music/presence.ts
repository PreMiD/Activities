import { ActivityType, Assets, getTimestamps, timestampFromFormat } from 'premid'

const presence = new Presence({
  clientId: '745261937092198532',
})

const logo = 'https://cdn.rcd.gg/PreMiD/websites/Y/Yandex%20Music/assets/logo.png'

const pauseSelectors = [
  '[data-test-id="PAUSE_BUTTON"]',
  '[data-test-id="MY_VIBE_PAUSE_BUTTON"]',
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

function parseTimecode(value?: string | null): number | undefined {
  const timecode = value?.trim()

  if (!timecode || !/^\d+(?::\d{1,2}(?::\d{1,2})?)?$/.test(timecode))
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

  for (const element of document.querySelectorAll('[data-test-id="VIBE_PLAYERBAR_TIMECODE"]')) {
    const [start, end] = (element.textContent ?? '').split('/').map(parseTimecode)

    if (start !== undefined && end !== undefined)
      return [current ?? start, total ?? end]
  }

  return [current, total]
}

function isPlaying(): boolean {
  if (pauseSelectors.some(selector => document.querySelector(selector)))
    return true

  if (Array.from(document.querySelectorAll('use')).some((icon) => {
    const href = icon.getAttribute('href')
      ?? icon.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
      ?? icon.getAttribute('xlink:href')

    return href?.includes('pause') ?? false
  })) {
    return true
  }

  return navigator.mediaSession?.playbackState === 'playing'
}

function getArtwork(metadata?: MediaMetadata | null): string {
  const artwork = metadata?.artwork ?? []

  for (let i = artwork.length - 1; i >= 0; i--) {
    const src = artwork[i]?.src

    if (src?.startsWith('https://'))
      return src
  }

  const cover = document.querySelector<HTMLImageElement>(
    '[data-test-id="PLAYERBAR_DESKTOP_COVER_CONTAINER"] img, [data-test-id="VIBE_ALBUM_COVER"] img',
  )
  const src = cover?.currentSrc || cover?.src

  if (src?.startsWith('https://'))
    return src

  return logo
}

function getVibeText(): string | undefined {
  const container = document.querySelector('[data-test-id="VIBE_PLAYERBAR_TRACK_NAME"]')

  if (!container)
    return undefined

  const content = [...container.children].find(child => child.getAttribute('aria-hidden') !== 'true')

  return (content ?? container).textContent?.trim() || undefined
}

function getDomTrackInfo(): { title?: string, artist?: string } {
  const desktopTitle = document.querySelector(
    '[data-test-id="PLAYERBAR_DESKTOP"] [data-test-id="TRACK_TITLE"]',
  )?.textContent?.trim()

  if (desktopTitle) {
    const artist = Array.from(
      document.querySelectorAll('[data-test-id="PLAYERBAR_DESKTOP"] [data-test-id="SEPARATED_ARTIST_TITLE"]'),
    )
      .map(element => element.textContent?.trim())
      .filter(Boolean)
      .join(', ')

    return { title: desktopTitle, artist: artist || undefined }
  }

  const vibe = getVibeText()

  if (!vibe)
    return {}

  const separator = vibe.indexOf('—')

  if (separator === -1)
    return { title: vibe }

  return {
    title: vibe.slice(separator + 1).trim() || undefined,
    artist: vibe.slice(0, separator).trim() || undefined,
  }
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
