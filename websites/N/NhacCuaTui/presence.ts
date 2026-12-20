import { ActivityType, Assets, getTimestampsFromMedia } from 'premid'

const presence = new Presence({
  clientId: '1548362846558228500',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

const NCT_LOGO = 'https://cdn.rcd.gg/PreMiD/websites/N/NhacCuaTui/assets/logo.png'

const songCoverCache = new Map<string, string>()

interface NctStorageMusic {
  name?: unknown
  title?: unknown
  key?: unknown
  id?: unknown
  songId?: unknown
  artist?: unknown
  artists?: unknown
  artistName?: unknown
  image?: unknown
  thumbnail?: unknown
  cover?: unknown
  avatar?: unknown
  bgImage?: unknown
  album?: unknown
  songUrl?: unknown
  linkShare?: unknown
  url?: unknown
}

function toTrimmedString(value: unknown): string {
  return typeof value === 'string'
    ? value.trim()
    : ''
}

function getCurrentMusicFromStorage(): NctStorageMusic | null {
  try {
    const raw = localStorage.getItem('currentMusic')
    if (!raw)
      return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return null
    return parsed as NctStorageMusic
  }
  catch {
    return null
  }
}

function parseArtist(artistField: unknown): string {
  if (typeof artistField === 'string')
    return artistField.trim()
  if (Array.isArray(artistField)) {
    return artistField
      .map((item) => {
        if (typeof item === 'string')
          return item.trim()
        if (item && typeof item === 'object' && 'name' in item)
          return toTrimmedString((item as { name?: unknown }).name)
        return ''
      })
      .filter(Boolean)
      .join(', ')
  }
  return ''
}

function parseAlbum(albumField: unknown): string {
  if (typeof albumField === 'string')
    return albumField.trim()
  if (Array.isArray(albumField)) {
    for (const item of albumField) {
      const name = parseAlbum(item)
      if (name)
        return name
    }
    return ''
  }
  if (albumField && typeof albumField === 'object') {
    const record = albumField as { name?: unknown, title?: unknown }
    return toTrimmedString(record.name) || toTrimmedString(record.title)
  }
  return ''
}

function normalizeString(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}]/gu, '')
}

function isPlaceholder(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed)
    return true
  const norm = normalizeString(trimmed)
  return (
    norm.includes('chooseasong')
    || norm.includes('chonbaihat')
    || norm.includes('pilihlagu')
  )
}

function isExactSongNameMatch(nameA: string, nameB: string): boolean {
  const rawA = nameA.trim().toLowerCase()
  const rawB = nameB.trim().toLowerCase()
  if (!rawA || !rawB)
    return false
  if (rawA === rawB)
    return true
  const a = normalizeString(rawA)
  const b = normalizeString(rawB)
  return Boolean(a && b && a === b)
}

function isSongNameMatch(nameA: string, nameB: string): boolean {
  if (isExactSongNameMatch(nameA, nameB))
    return true
  const a = normalizeString(nameA)
  const b = normalizeString(nameB)
  if (!a || !b)
    return false
  return Math.min(a.length, b.length) >= 4 && (a.includes(b) || b.includes(a))
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0)
    return '0:00'
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.floor(seconds % 60)
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
}

function getPlayerElements(): Element[] {
  return [
    document.querySelector('.play-ctrl-wrap'),
    document.querySelector('.music-player-wrap'),
  ].filter((el): el is Element => Boolean(el))
}

function getPlayerTimes(players: Element[]): { currentTime: string, duration: string } {
  for (const player of players) {
    const timeEls = player.querySelectorAll('.progress-bar-wrap .time, .time-wrap .time')
    if (timeEls.length >= 2) {
      const cur = timeEls[0]?.textContent?.trim() || ''
      const dur = timeEls[1]?.textContent?.trim() || ''
      if (cur && dur && !cur.includes('--') && !dur.includes('--'))
        return { currentTime: cur, duration: dur }
    }
  }
  return { currentTime: '', duration: '' }
}

function cleanImageUrl(url: unknown): string | null {
  if (typeof url !== 'string')
    return null
  let trimmed = url.trim()
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:'))
    return null
  if (
    trimmed.includes('default-song-img')
    || trimmed.includes('default-topic-img')
    || trimmed.includes('default-artist-img')
    || trimmed.includes('default-video-img')
    || trimmed.includes('default-user-img')
    || trimmed.includes('nct-share.png')
    || trimmed.includes('1x1')
  ) {
    return null
  }
  if (trimmed.startsWith('//'))
    trimmed = `https:${trimmed}`
  else if (trimmed.startsWith('/'))
    trimmed = `https://www.nhaccuatui.com${trimmed}`
  return trimmed.startsWith('https://') || trimmed.startsWith('http://')
    ? trimmed
    : null
}

function getSongImage(
  players: Element[],
  songName: string,
  artists: string,
): string {
  const cacheKey = `${songName} - ${artists}`.trim()

  if (cacheKey && songCoverCache.has(cacheKey)) {
    const cached = songCoverCache.get(cacheKey)
    if (cached)
      return cached
  }

  // LocalStorage currentMusic (works in foreground, background tabs, and fullscreen)
  const storageMusic = getCurrentMusicFromStorage()
  if (storageMusic) {
    const rawCover
      = storageMusic.image
        || storageMusic.thumbnail
        || storageMusic.cover
        || storageMusic.avatar
        || storageMusic.bgImage
    const candidate = cleanImageUrl(rawCover)
    const storageName = toTrimmedString(storageMusic.name) || toTrimmedString(storageMusic.title)
    if (candidate && storageName && isExactSongNameMatch(storageName, songName)) {
      if (cacheKey)
        songCoverCache.set(cacheKey, candidate)
      return candidate
    }
  }

  // Player DOM image (handles immediate updates before throttled localStorage write)
  if (document.visibilityState === 'visible') {
    for (const player of players) {
      const playerImgs = player.querySelectorAll<HTMLImageElement>(
        '.music-cover img, .cover-wrap img, .nct-cover-img img, img.cover-media',
      )
      for (const img of Array.from(playerImgs)) {
        const candidate = cleanImageUrl(
          img.getAttribute('data-real-src')
          || img.currentSrc
          || img.src
          || img.getAttribute('data-src')
          || img.getAttribute('data-original'),
        )
        if (candidate) {
          if (cacheKey)
            songCoverCache.set(cacheKey, candidate)
          return candidate
        }
      }
    }
  }

  // MediaSession artwork
  if ('mediaSession' in navigator && navigator.mediaSession?.metadata) {
    const meta = navigator.mediaSession.metadata
    if (meta.title && isSongNameMatch(meta.title, songName) && meta.artwork?.length) {
      for (let i = meta.artwork.length - 1; i >= 0; i--) {
        const candidate = cleanImageUrl(meta.artwork[i]?.src)
        if (candidate) {
          if (cacheKey)
            songCoverCache.set(cacheKey, candidate)
          return candidate
        }
      }
    }
  }

  return NCT_LOGO
}

function getSongInfo(
  players: Element[],
  audio: HTMLAudioElement | null,
): {
  songName: string
  artists: string
  album: string
} {
  let songName = ''
  let artists = ''
  let album = ''
  let domHasPlaceholder = false

  for (const player of players) {
    if (!songName) {
      const nameEl = player.querySelector('.music-info .name, .music-info .song-name')
      if (nameEl) {
        const text = nameEl.textContent?.trim() || ''
        if (text && !isPlaceholder(text))
          songName = text
        else if (text)
          domHasPlaceholder = true
      }
    }

    if (!artists) {
      let artistEls = player.querySelectorAll('.music-info .artist .name-text')
      if (artistEls.length === 0)
        artistEls = player.querySelectorAll('.music-info .artist a')
      if (artistEls.length === 0)
        artistEls = player.querySelectorAll('.music-info .artist .item-row')

      if (artistEls.length > 0) {
        const uniqueArtists = new Set<string>()
        for (const el of Array.from(artistEls)) {
          const name = el.textContent?.trim().replace(/^,\s*|\s*,$/g, '')
          if (name)
            uniqueArtists.add(name)
        }
        artists = Array.from(uniqueArtists).join(', ')
      }
      else {
        const artistContainer = player.querySelector('.music-info .artist')
        if (artistContainer)
          artists = artistContainer.textContent?.trim() || ''
      }
    }

    if (songName && artists)
      break
  }

  const audioIsActive = Boolean(audio && !audio.paused && !audio.ended)

  // If the player DOM explicitly shows the "Choose a song" placeholder and audio is not playing,
  // do not fall back to stale localStorage data from an earlier session.
  if (!songName && domHasPlaceholder && !audioIsActive)
    return { songName: '', artists: '', album: '' }

  const storageMusic = getCurrentMusicFromStorage()
  if (storageMusic) {
    const storageName = toTrimmedString(storageMusic.name) || toTrimmedString(storageMusic.title)
    const storageMatchesDom = !songName || !storageName || isSongNameMatch(storageName, songName)

    if (!songName && storageName && !isPlaceholder(storageName))
      songName = storageName

    if (storageMatchesDom) {
      if (!artists) {
        const parsed
          = parseArtist(storageMusic.artists || storageMusic.artist)
            || toTrimmedString(storageMusic.artistName)
        if (parsed)
          artists = parsed
      }
      if (!album)
        album = parseAlbum(storageMusic.album)
    }
  }

  if ('mediaSession' in navigator && navigator.mediaSession?.metadata) {
    const meta = navigator.mediaSession.metadata
    const metaTitle = toTrimmedString(meta.title)
    if (!songName && metaTitle && !isPlaceholder(metaTitle))
      songName = metaTitle
    if (!artists && meta.artist)
      artists = toTrimmedString(meta.artist)
    if (!album && meta.album)
      album = toTrimmedString(meta.album)
  }

  const isSongPage
    = typeof document !== 'undefined'
      && Boolean(document.location)
      && (document.location.pathname.includes('/bai-hat/') || document.location.pathname.includes('/song/'))

  if (!songName && isSongPage && document.title) {
    const cleanTitle = document.title
      .replace(/\s*\|\s*NhacCuaTui.*$/i, '')
      .replace(/\s*-\s*NhacCuaTui.*$/i, '')
      .trim()
    const normTitle = normalizeString(cleanTitle)
    if (cleanTitle && !normTitle.includes('nghenhac') && !isPlaceholder(cleanTitle)) {
      const parts = cleanTitle.split(/\s*-\s*/)
      if (parts.length >= 2 && parts[0]) {
        songName = parts[0].trim()
        if (!artists)
          artists = parts.slice(1).join(' - ').trim()
      }
      else {
        songName = cleanTitle
      }
    }
  }

  if (artists) {
    const list = artists.split(/[,;&]/).map(a => a.trim()).filter(Boolean)
    artists = Array.from(new Set(list)).join(', ')
  }

  return { songName, artists, album }
}

function checkIsPlaying(
  audio: HTMLAudioElement | null,
  players: Element[],
): boolean {
  if (audio && !audio.paused && !audio.ended)
    return true

  for (const player of players) {
    const playBtn = player.querySelector('.play-btn')
    if (playBtn) {
      const useTag = playBtn.querySelector('use')
      const iconHref = useTag?.getAttribute('xlink:href') || useTag?.getAttribute('href') || ''
      if (iconHref.includes('pause'))
        return true
      if (iconHref.includes('play'))
        return false
    }
  }

  if ('mediaSession' in navigator && navigator.mediaSession?.playbackState === 'playing')
    return true

  return false
}

function getSongUrl(songName: string): string | null {
  const music = getCurrentMusicFromStorage()
  if (music) {
    const storageName = toTrimmedString(music.name) || toTrimmedString(music.title)
    if (!storageName || isSongNameMatch(storageName, songName)) {
      const rawKey = music.key ?? music.songId ?? music.id
      const key = typeof rawKey === 'string'
        ? rawKey.trim()
        : typeof rawKey === 'number'
          ? String(rawKey)
          : ''
      if (key)
        return `https://www.nhaccuatui.com/song/${encodeURIComponent(key)}`

      const directUrl = toTrimmedString(music.songUrl) || toTrimmedString(music.linkShare)
      if (directUrl.startsWith('https://') || directUrl.startsWith('http://'))
        return directUrl.split('?')[0] || directUrl
    }
  }

  if (typeof document !== 'undefined' && document.location) {
    const path = document.location.pathname
    if (path.includes('/bai-hat/') || path.includes('/song/'))
      return document.location.href
  }

  return null
}

function getBrowsingPresence(): PresenceData {
  return {
    type: ActivityType.Listening,
    name: 'NhacCuaTui',
    details: 'Browsing NhacCuaTui',
    largeImageKey: NCT_LOGO,
    largeImageText: 'NhacCuaTui',
    startTimestamp: browsingTimestamp,
  }
}

presence.on('UpdateData', async () => {
  const [privacy, showCover, showTimestamps, showButtons, showBrowsing]
    = await Promise.all([
      presence.getSetting<boolean>('privacy').catch(() => false),
      presence.getSetting<boolean>('showCover').catch(() => true),
      presence.getSetting<boolean>('showTimestamps').catch(() => true),
      presence.getSetting<boolean>('showButtons').catch(() => true),
      presence.getSetting<boolean>('showBrowsing').catch(() => true),
    ])

  const players = getPlayerElements()
  const audio
    = document.querySelector<HTMLAudioElement>('audio.audio')
      ?? document.querySelector<HTMLAudioElement>('audio')

  const { songName, artists, album } = getSongInfo(players, audio)

  if (!songName) {
    if (showBrowsing)
      presence.setActivity(getBrowsingPresence())
    else
      presence.clearActivity()
    return
  }

  const isPlaying = checkIsPlaying(audio, players)
  const isPaused = !isPlaying
  const hasValidDuration = Boolean(audio) && Number.isFinite(audio!.duration) && audio!.duration > 0
  const domTimes = getPlayerTimes(players)
  const currentTime = (audio && Number.isFinite(audio.currentTime) && (audio.currentTime > 0 || hasValidDuration)
    ? formatTime(audio.currentTime)
    : '') || domTimes.currentTime || '0:00'
  const duration = (hasValidDuration
    ? formatTime(audio!.duration)
    : '') || domTimes.duration || '0:00'

  const songImage = !privacy && showCover
    ? getSongImage(players, songName, artists)
    : NCT_LOGO

  const presenceData: PresenceData = {
    type: ActivityType.Listening,
    name: 'NhacCuaTui',
    details: privacy ? 'Listening to music' : songName,
    largeImageKey: songImage,
    smallImageKey: isPaused ? Assets.Pause : Assets.Play,
    smallImageText: isPaused
      ? `Paused at ${currentTime}`
      : 'Listening',
  }

  if (!privacy) {
    presenceData.state = isPaused
      ? `${artists || 'Unknown artist'} • ⏸️ ${currentTime} / ${duration}`
      : artists || 'Unknown artist'
  }

  if (!privacy && album.length >= 2 && album.toLowerCase() !== songName.toLowerCase())
    presenceData.largeImageText = album

  const songUrl = getSongUrl(songName)
  if (!privacy && songUrl) {
    presenceData.largeImageUrl = songUrl
    if (showButtons) {
      presenceData.buttons = [
        { label: 'Listen on NhacCuaTui', url: songUrl },
      ]
    }
  }

  if (!isPaused && hasValidDuration && showTimestamps && !privacy)
    [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestampsFromMedia(audio!)

  presence.setActivity(presenceData)
})
