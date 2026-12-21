// TypeGG's public API (https://api.typegg.io/v1/docs) and the images the activity draws.
// Every request is cached, and `peek` never waits: it returns what has arrived and starts
// the request otherwise, so a slow network never holds up a status update.

import { thumbUrl } from './typegg.js'

const API = 'https://api.typegg.io/v1'
const TIMEOUT_MS = 8000
const RETRY_MS = 30_000

export interface ApiUser {
  username: string
  avatarUrl?: string | null
  globalRank?: number | null
  stats?: { nWpm?: number, level?: number } | null
}

export interface ApiQuote {
  quoteId: string
  text?: string
  source?: {
    title?: string
    author?: string
    type?: string
    publicationYear?: number
    thumbnailUrl?: string | null
  }
}

export interface ApiDaily {
  dayNumber: number
  quote?: { quoteId?: string }
}

export interface ApiRace {
  raceId: string
  quoteId: string
  timestamp: string
  gamemode: string
  pp?: number
  wpm?: number
  accuracy?: number
}

interface Entry<T> {
  value?: T
  pending?: Promise<void>
  expires: number
}

const cache = new Map<string, Entry<unknown>>()

// Returns the cached value, or undefined while it loads. A failed request is retried
// after `ttl`, the same as a stale one.
export function peek<T>(key: string, ttl: number, load: () => Promise<T | undefined>): T | undefined {
  const entry = cache.get(key) as Entry<T> | undefined
  const now = Date.now()
  if (entry && (entry.pending || entry.expires > now))
    return entry.value

  const next: Entry<T> = { value: entry?.value, expires: now + ttl }
  let failed = false
  next.pending = load()
    .then((value) => {
      next.value = value
      failed = value === undefined
    })
    .catch(() => {
      failed = true
    })
    .finally(() => {
      next.pending = undefined
      next.expires = Date.now() + (failed
        ? Math.min(ttl, RETRY_MS)
        : ttl)
    })
  cache.set(key, next)
  return next.value
}

// What an earlier peek got, without asking again, and whether it's still on its way
function cached<T>(key: string): { value: T | undefined, pending: boolean } {
  const entry = cache.get(key) as Entry<T> | undefined
  return { value: entry?.value, pending: !!entry?.pending }
}

// True while any request is still on its way
export function isLoading(): boolean {
  for (const entry of cache.values()) {
    if (entry.pending)
      return true
  }
  return false
}

async function getJson<T>(path: string): Promise<T | undefined> {
  const response = await fetch(`${API}${path}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  return response.ok
    ? await response.json() as T
    : undefined
}

const MINUTE = 60_000

export function peekUser(username: string): ApiUser | undefined {
  return peek(`user:${username.toLowerCase()}`, 5 * MINUTE, () => getJson<ApiUser>(`/users/${encodeURIComponent(username)}`))
}

export function peekQuote(quoteId: string): ApiQuote | undefined {
  return peek(`quote:${quoteId}`, 60 * MINUTE, () => getJson<ApiQuote>(`/quotes/${encodeURIComponent(quoteId)}`))
}

export function peekDaily(date: string): ApiDaily | undefined {
  return peek(`daily:${date}`, 30 * MINUTE, () => getJson<ApiDaily>(`/daily?date=${date}&results=1`))
}

// The player's best on a quote before this race, asked as a solo race starts, before the
// new one counts. null when they hadn't raced it: TypeGG answers 404 "User has not raced
// this quote." undefined while it isn't known.
export interface EarlierBest {
  raceId?: string
}

function earlierBestKey(username: string, quoteId: string, key: string): string {
  return `best:${username.toLowerCase()}:${quoteId}:${key}`
}

export function peekEarlierBest(username: string, quoteId: string, key: string): EarlierBest | null | undefined {
  return peek<EarlierBest | null>(earlierBestKey(username, quoteId, key), 30 * MINUTE, async () => {
    const response = await fetch(`${API}/users/${encodeURIComponent(username)}/quotes/${encodeURIComponent(quoteId)}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.status === 404)
      return null
    if (!response.ok)
      return undefined
    const best = await response.json() as { races?: number, bestRace?: { raceId?: string } }
    return (best.races ?? 0) > 0
      ? { raceId: best.bestRace?.raceId }
      : null
  })
}

// The answer to a peekEarlierBest made during the race, if it has arrived, and whether it's
// still on its way. Never asks again: after the finish TypeGG would answer with the race
// that just counted.
export function earlierBestSoFar(username: string, quoteId: string, key: string): { value: EarlierBest | null | undefined, pending: boolean } {
  return cached<EarlierBest | null>(earlierBestKey(username, quoteId, key))
}

// The newest race on a profile. Public requests list every multiplayer race but only the
// best solo race per quote, so a fresh solo race showing up here is a new personal best.
export function peekLatestRace(username: string, key: string): ApiRace | undefined {
  return peek(`race:${username.toLowerCase()}:${key}`, 3000, async () => {
    const page = await getJson<{ races?: ApiRace[] }>(`/users/${encodeURIComponent(username)}/races?perPage=1`)
    return page?.races?.[0]
  })
}

// ---- Images ---------------------------------------------------------------------------
//
// Images go to Discord as links. Handing PreMiD a Blob makes it upload the image before
// every update until the first upload finishes, so a slow upload held up everything.

// Avatars come back from TypeGG already cropped square at this size. Other sizes return
// the original file, which can be a multi megabyte GIF.
export function avatarImage(avatarUrl: string): string {
  return thumbUrl(avatarUrl, '256x256')
}

async function loadBitmap(url: string): Promise<ImageBitmap> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok)
    throw new Error(`Image request failed: ${response.status}`)
  const blob = await response.blob()
  if (!blob.type.startsWith('image/'))
    throw new Error('Not an image')
  return createImageBitmap(blob)
}

const SIZE = 512

// Discord shows the large image as a square. A book cover is taller than it is wide, so it
// would lose its top and bottom. This draws it whole on a blurred, darkened copy of itself,
// the way TypeGG shows covers on its own quote cards.
export async function drawCover(url: string): Promise<Blob | undefined> {
  const bitmap = await loadBitmap(url)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    const context = canvas.getContext('2d')
    if (!context)
      return undefined

    context.fillStyle = '#00031b'
    context.fillRect(0, 0, SIZE, SIZE)
    const fill = Math.max(SIZE / bitmap.width, SIZE / bitmap.height) * 1.15
    context.filter = 'blur(24px) brightness(0.55)'
    context.drawImage(bitmap, (SIZE - bitmap.width * fill) / 2, (SIZE - bitmap.height * fill) / 2, bitmap.width * fill, bitmap.height * fill)
    context.filter = 'none'

    const fit = Math.min(440 / bitmap.width, 440 / bitmap.height)
    const width = bitmap.width * fit
    const height = bitmap.height * fit
    const x = (SIZE - width) / 2
    const y = (SIZE - height) / 2
    context.shadowColor = 'rgba(0, 0, 0, 0.55)'
    context.shadowBlur = 28
    context.shadowOffsetY = 8
    context.beginPath()
    context.roundRect(x, y, width, height, 14)
    context.fill()
    context.shadowColor = 'transparent'
    context.save()
    context.clip()
    context.drawImage(bitmap, x, y, width, height)
    context.restore()
    // JPEG keeps it around 40 KB, a PNG of the same cover was close to 400 KB
    return await new Promise(resolve => canvas.toBlob(blob => resolve(blob ?? undefined), 'image/jpeg', 0.88))
  }
  finally {
    bitmap.close()
  }
}

// PreMiD's image host, the same one the extension uploads Blobs to
async function upload(blob: Blob): Promise<string | undefined> {
  const form = new FormData()
  form.append('file', blob, 'cover.jpg')
  const response = await fetch('https://pd.premid.app/create/image', {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const link = (await response.text()).trim()
  return response.ok && link.startsWith('https://')
    ? link
    : undefined
}

// The cover is drawn and uploaded once per quote, in the background. Until that's done
// (or if it fails) Discord gets TypeGG's own thumbnail of the cover.
export function coverImage(coverUrl: string): string {
  const original = thumbUrl(coverUrl)
  const drawn = peek(`cover:${original}`, 60 * MINUTE, async () => {
    const blob = await drawCover(original)
    return blob && upload(blob)
  })
  return drawn ?? thumbUrl(coverUrl, '256x256f')
}
