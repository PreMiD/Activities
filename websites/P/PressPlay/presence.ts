import { ActivityType, Assets, getTimestamps, StatusDisplayType } from 'premid'

const presence = new Presence({
  clientId: '1570463278058962964',
})

const LOGO = 'https://cdn.rcd.gg/PreMiD/websites/P/PressPlay/assets/logo.png'
// Shown when Privacy Mode and Hide Website Name enabled
const HIDDEN_LOGO = 'https://cdn.rcd.gg/PreMiD/websites/P/PressPlay/assets/0.png'

interface IFramePayload {
  active?: boolean
  currentTime?: number
  duration?: number
  paused?: boolean
}

interface StoredVideo {
  currentTime: number
  duration: number
  paused: boolean
  receivedAt: number
}

const MAX_DATA_AGE_MS = 5000
const REQUEST_TIMEOUT_MS = 10000
const RETRY_DELAY_MS = 30000
const browsingTimestamp = Math.floor(Date.now() / 1000)

let video: StoredVideo | null = null
let wasProgressOn = true

presence.on('iFrameData', (data: unknown) => {
  const payload = data as IFramePayload | null

  if (
    !payload?.active
    || typeof payload.currentTime !== 'number'
    || typeof payload.duration !== 'number'
  ) {
    video = null
    return
  }

  video = {
    currentTime: payload.currentTime,
    duration: payload.duration,
    paused: !!payload.paused,
    receivedAt: Date.now(),
  }
})

function titleCase(text: string): string {
  return text.replace(/\b\w/g, c => c.toUpperCase())
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '')
}

// Slugs end in a 5-character ID, e.g. "blade-runner-2049-zjjzp"
function titleFromSlug(rawSlug: string): string {
  let slug = rawSlug
  try {
    slug = decodeURIComponent(rawSlug)
  }
  catch {}

  const parts = slug
    .replace(/-(?:eng|english)-sub(?:bed)?$/i, '')
    .split('-')
    .filter(Boolean)

  const last = parts[parts.length - 1]
  if (parts.length > 1 && last && /^[a-z0-9]{5}$/i.test(last))
    parts.pop()

  return titleCase(parts.join(' ').trim())
}

function cleanPageTitle(text: string | null | undefined): string {
  return (text ?? '')
    .split(/\s[|–—-]\s/)[0]!
    .replace(/^watch\s+/i, '')
    .replace(/\s+(?:online|free|full movie)$/i, '')
    .replace(/\s*\(\d{4}\)$/, '')
    .trim()
}

function getTitle(slugTitle: string): string {
  const candidates = [
    document.querySelector('h1')?.textContent,
    document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content,
    document.title,
  ].map(cleanPageTitle)

  const key = normalize(slugTitle)
  return candidates.find(c => c && normalize(c) === key) || slugTitle || 'Unknown title'
}

function getInfo() {
  const match = /^\/watch\/(movie|film|tv|series|show)-([^/]+)/i.exec(document.location.pathname)
  if (!match)
    return null

  const kind = (match[1] ?? '').toLowerCase()
  const slugTitle = titleFromSlug(match[2] ?? '')

  return {
    title: getTitle(slugTitle),
    isSeries: ['tv', 'series', 'show'].includes(kind),
  }
}

const canvas = document.createElement('canvas')
canvas.width = 512
canvas.height = 512
const ctx = canvas.getContext('2d')

const squareImageCache = new Map<string, string>()
const squareImagePending = new Map<string, Promise<void>>()
const squareImageRetryAt = new Map<string, number>()

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = document.createElement('img')
    const timer = setTimeout(() => reject(new Error('Image load timed out')), REQUEST_TIMEOUT_MS)
    image.crossOrigin = 'anonymous'
    image.addEventListener('load', () => {
      clearTimeout(timer)
      resolve(image)
    })
    image.addEventListener('error', () => {
      clearTimeout(timer)
      reject(new Error('Failed to load image'))
    })
    image.src = url
  })
}

function getCanvasBlob(): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob)
        return reject(new Error('Failed to create blob'))
      resolve(blob)
    }, 'image/png')
  })
}

async function createSquareImage(url: string): Promise<string> {
  if (!ctx)
    throw new Error('Canvas is not supported')

  const image = await loadImage(url)
  const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale

  // Draw and take the blob without awaiting in between, since the canvas is shared
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height)

  const formData = new FormData()
  formData.append('file', await getCanvasBlob(), 'file')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const resultURL = await fetch('https://pd.premid.app/create/image', {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    }).then(r => r.text())

    if (!resultURL.startsWith('http'))
      throw new Error('Invalid upload response')
    return resultURL
  }
  finally {
    clearTimeout(timer)
  }
}

function squareImage(url: string): string | undefined {
  const cached = squareImageCache.get(url)
  if (cached)
    return cached

  if (squareImagePending.has(url) || Date.now() < (squareImageRetryAt.get(url) ?? 0))
    return undefined

  const conversion = createSquareImage(url)
    .then((result) => {
      squareImageCache.set(url, result)
      squareImageRetryAt.delete(url)
    })
    .catch(() => {
      squareImageRetryAt.set(url, Date.now() + RETRY_DELAY_MS)
    })
    .finally(() => squareImagePending.delete(url))
  squareImagePending.set(url, conversion)
  return undefined
}

function getBackdrop(): string | undefined {
  const og = document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content
  return og?.startsWith('http')
    ? squareImage(og)
    : undefined
}

function getPoster(): string | undefined {
  const src = document.querySelector<HTMLImageElement>('.watch-sidebar-poster img')?.src
  return src?.startsWith('http')
    ? squareImage(src.replace('/w300/', '/w500/'))
    : undefined
}

presence.on('UpdateData', async () => {
  const [privacy, hideWebsite, progressSetting, largeImage] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('hideWebsite'),
    presence.getSetting<boolean>('progress'),
    presence.getSetting<number>('largeImage'),
  ])

  const showProgress = progressSetting && !privacy

  // Clear activity to remove progress bar
  if (wasProgressOn && !showProgress) {
    wasProgressOn = false
    presence.clearActivity()
    return
  }
  wasProgressOn = showProgress

  const info = getInfo()
  const mediaWord = info?.isSeries
    ? 'series'
    : 'movie'

  const logoImage = privacy && hideWebsite
    ? HIDDEN_LOGO
    : LOGO

  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    name: hideWebsite
      ? `a ${mediaWord}`
      : 'PressPlay',
    statusDisplayType: StatusDisplayType.Details,
    largeImageKey: logoImage,
  }

  if (!hideWebsite)
    presenceData.largeImageText = 'PressPlay'

  if (!info) {
    video = null
    presenceData.details = 'Browsing...'
    presence.setActivity(presenceData)
    return
  }

  if (!privacy) {
    if (largeImage === 0)
      presenceData.largeImageKey = getPoster() ?? logoImage
    else if (largeImage === 1)
      presenceData.largeImageKey = getBackdrop() ?? logoImage
  }

  const fresh = video && Date.now() - video.receivedAt < MAX_DATA_AGE_MS
    ? video
    : null

  presenceData.details = privacy
    ? `Watching a ${mediaWord}`
    : info.title

  if (fresh) {
    if (fresh.paused) {
      presenceData.smallImageKey = Assets.Pause
      presenceData.smallImageText = 'Paused'
    }
    else {
      presenceData.smallImageKey = Assets.Play
      presenceData.smallImageText = 'Playing'

      if (showProgress) {
        const elapsed = (Date.now() - fresh.receivedAt) / 1000
        const current = Math.min(fresh.currentTime + elapsed, fresh.duration)
        const [start, end] = getTimestamps(Math.floor(current), Math.floor(fresh.duration))
        presenceData.startTimestamp = start
        presenceData.endTimestamp = end
      }
    }
  }
  else if (!privacy) {
    presenceData.startTimestamp = browsingTimestamp
  }

  presence.setActivity(presenceData)
})
