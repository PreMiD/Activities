import { ActivityType, Assets, getTimestamps } from 'premid'

const presence = new Presence({
  // Discord application used by this activity. The application name (not this ID)
  // is what Discord displays next to "Listening to".
  clientId: '1397683262050013194',
})

const LOGO = 'https://music.octavestreaming.com/brand/android-chrome-512x512.png'
const MAX_TEXT_LENGTH = 128

async function getStrings() {
  return presence.getStrings({
    play: 'general.playing',
    pause: 'general.paused',
    listening: 'octave.listening',
    viewArtist: 'octave.viewArtist',
    live: 'octave.live',
  })
}

let lastTrack = ''
let lastRawTime = 0
let lastTime = 0
let lastDuration = 0
let lastStamp = 0
let lastPaused = false
let updateGeneration = 0

function truncate(text: string | null | undefined): string | undefined {
  if (!text)
    return undefined

  const trimmed = text.trim()
  if (!trimmed)
    return undefined

  return trimmed.length > MAX_TEXT_LENGTH
    ? `${trimmed.slice(0, MAX_TEXT_LENGTH - 1)}…`
    : trimmed
}

function getPlaybackState(): 'playing' | 'paused' | 'unknown' {
  const state = navigator.mediaSession?.playbackState
  if (state === 'playing' || state === 'paused')
    return state

  const playerBar = document.querySelector('div[class*="glass-bar"]')
  if (playerBar?.querySelector('button[aria-label="Pause"]'))
    return 'playing'
  if (playerBar?.querySelector('button[aria-label="Play"]'))
    return 'paused'

  return 'unknown'
}

function getSeekInput(): HTMLInputElement | undefined {
  const inputs = [
    ...document.querySelectorAll<HTMLInputElement>('input[aria-label="Seek"]'),
  ]

  return inputs.find(input => Number(input.max) > 0) ?? inputs[0]
}

function getMediaTime(): { currentTime: number, duration: number } | undefined {
  let best: { currentTime: number, duration: number } | undefined

  for (const el of document.querySelectorAll<HTMLMediaElement>('audio, video')) {
    const { currentTime, duration } = el
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(currentTime))
      continue

    if (!best || duration > best.duration)
      best = { currentTime, duration }
  }

  return best
}

function getArtistUrl(): string | undefined {
  const playerBar = document.querySelector('div[class*="glass-bar"]')
  const link = playerBar?.querySelector<HTMLAnchorElement>('a[href^="/artist/"]')
  return link?.href
}

presence.on('UpdateData', async () => {
  const generation = ++updateGeneration
  const [timestamps, cover, buttons, showAlbum, hidePaused, privacy]
    = await Promise.all([
      presence.getSetting<boolean>('timestamps'),
      presence.getSetting<boolean>('cover'),
      presence.getSetting<boolean>('buttons'),
      presence.getSetting<boolean>('showAlbum'),
      presence.getSetting<boolean>('hidePaused'),
      presence.getSetting<boolean>('privacy'),
    ])

  const strings = await getStrings()

  if (generation !== updateGeneration)
    return

  const metadata = navigator.mediaSession?.metadata
  const title = truncate(metadata?.title)

  if (!title) {
    presence.clearActivity()
    return
  }

  const artist = truncate(metadata?.artist)
  const album = truncate(metadata?.album)
  const playbackState = getPlaybackState()
  const paused = playbackState === 'paused'

  const seek = getSeekInput()
  const mediaTime = getMediaTime()
  const seekDuration = seek
    ? Number(seek.max)
    : 0
  const seekCurrentTime = seek
    ? Number(seek.value)
    : 0
  const useMedia = (!Number.isFinite(seekDuration) || seekDuration <= 0) && !!mediaTime
  const rawDuration = useMedia ? mediaTime.duration : seekDuration
  const rawCurrentTime = useMedia ? mediaTime.currentTime : seekCurrentTime

  const trackKey = `${title}|${artist ?? ''}|${album ?? ''}`
  const now = Date.now()

  if (trackKey !== lastTrack) {
    lastTrack = trackKey
    lastRawTime = rawCurrentTime
    lastTime = rawCurrentTime
    lastDuration = rawDuration
    lastStamp = now
  }

  const isLive = rawDuration === Infinity
  let currentTime = rawCurrentTime
  let duration = rawDuration

  if (!isLive && Number.isFinite(rawCurrentTime)) {
    const rawChanged = Math.abs(rawCurrentTime - lastRawTime) >= 0.5
    lastRawTime = rawCurrentTime

    if (rawChanged || lastStamp === 0) {
      lastTime = rawCurrentTime
      lastDuration = rawDuration
      lastStamp = now
      currentTime = rawCurrentTime
    }
    else if (paused) {
      if (!lastPaused)
        lastTime = Math.min(lastTime + (now - lastStamp) / 1000, rawDuration)

      lastStamp = now
      currentTime = lastTime
    }
    else {
      if (lastPaused)
        lastStamp = now

      currentTime = Math.min(lastTime + (now - lastStamp) / 1000, rawDuration)
      duration = lastDuration > 0
        ? lastDuration
        : rawDuration
    }
  }

  lastPaused = paused

  if (paused && hidePaused) {
    presence.clearActivity()
    return
  }

  const hasProgress
    = !isLive
      && Number.isFinite(currentTime)
      && currentTime >= 0
      && currentTime < duration

  const stateParts = [
    artist,
    showAlbum ? album : undefined,
  ].filter(
    (part): part is string => Boolean(part),
  )

  const presenceData: PresenceData = {
    type: ActivityType.Listening,
    details: privacy ? strings.listening : title,
    state: privacy
      ? undefined
      : truncate(stateParts.join(' • ')) ?? strings.listening,
    largeImageKey: LOGO,
    largeImageText: privacy
      ? undefined
      : album ?? 'Octave',
    smallImageKey: isLive
      ? Assets.Live
      : paused
        ? Assets.Pause
        : Assets.Play,
    smallImageText: isLive
      ? strings.live
      : paused
        ? strings.pause
        : strings.play,
  }

  if (cover && !privacy && metadata?.artwork?.length) {
    const artwork = metadata.artwork[metadata.artwork.length - 1]
    if (artwork?.src)
      presenceData.largeImageKey = artwork.src
  }

  if (timestamps && !paused && hasProgress) {
    [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestamps(
      currentTime,
      duration,
    )
  }

  if (buttons) {
    const artistUrl = getArtistUrl()
    if (artistUrl && !privacy) {
      presenceData.buttons = [
        {
          label: strings.viewArtist,
          url: artistUrl,
        },
      ]
    }
  }

  presence.setActivity(presenceData)
})
