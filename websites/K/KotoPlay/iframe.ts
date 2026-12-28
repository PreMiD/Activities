interface IFrameVideoData {
  currentTime?: number
  duration?: number
  paused?: boolean
  sampledAt?: number
}

const iframe = new iFrame()
const PARENT_MESSAGE_SOURCE = 'premid-kotoplay'
const POLL_INTERVAL_MS = 500
let lastSend = 0
let lastStateKey: string | undefined

function getKnownDuration(video: HTMLVideoElement): number {
  const { duration } = video
  if (Number.isFinite(duration) && duration > 0 && duration !== Number.POSITIVE_INFINITY)
    return duration

  try {
    if (video.seekable?.length) {
      const end = video.seekable.end(video.seekable.length - 1)
      if (Number.isFinite(end) && end > 0)
        return end
    }
  }
  catch {
    // Ignore unavailable seekable ranges while the stream initializes.
  }

  return Number.NaN
}

function getDomPlaybackState(video: HTMLVideoElement): boolean | undefined {
  const root = video.closest<HTMLElement>('.jwplayer, .plyr, .video-js, .art-video-player, #megaplay-player')
  if (!root)
    return undefined

  const classes = root.className.toLowerCase()
  if (/\b(?:jw-state-paused|vjs-paused|plyr--paused|art-paused)\b/.test(classes))
    return true
  if (/\b(?:jw-state-playing|vjs-playing|plyr--playing|art-playing)\b/.test(classes))
    return false

  return undefined
}

function pickVideo(): HTMLVideoElement | undefined {
  const videos = [
    ...document.querySelectorAll<HTMLVideoElement>('video'),
  ]
    .filter(video => video.readyState > 0 || video.currentTime > 0)

  if (!videos.length)
    return undefined

  return videos.reduce((best, candidate) => {
    const bestRect = best.getBoundingClientRect()
    const candRect = candidate.getBoundingClientRect()
    const bestArea = bestRect.width * bestRect.height
    const candArea = candRect.width * candRect.height
    return candArea > bestArea
      ? candidate
      : best
  })
}

function getVideoState(): IFrameVideoData | undefined {
  const video = pickVideo()
  if (!video)
    return undefined

  const duration = getKnownDuration(video)

  return {
    currentTime: Number.isFinite(video.currentTime)
      ? video.currentTime
      : undefined,
    duration: Number.isFinite(duration)
      ? duration
      : undefined,
    paused: getDomPlaybackState(video) ?? (video.paused || video.ended),
    sampledAt: Date.now(),
  }
}

function sendVideoState(): void {
  const state = getVideoState()
  if (!state)
    return

  iframe.send(state)

  try {
    if (window.parent !== window) {
      window.parent.postMessage({
        source: PARENT_MESSAGE_SOURCE,
        type: 'video-state',
        ...state,
      }, '*')
    }
  }
  catch {
    // Ignore if parent frame messaging is restricted.
  }
}

function sendThrottled(): void {
  const now = Date.now()
  if (now - lastSend < 250)
    return
  lastSend = now
  sendVideoState()
}

iframe.on('UpdateData', sendVideoState)

for (const eventName of [
  'loadedmetadata',
  'durationchange',
  'canplay',
  'playing',
  'play',
  'pause',
  'ended',
  'seeked',
])
  document.addEventListener(eventName, sendVideoState, true)

for (const eventName of ['timeupdate', 'progress'])
  document.addEventListener(eventName, sendThrottled, true)

window.setInterval(() => {
  const state = getVideoState()
  if (!state)
    return

  const key = `${state.paused}|${Math.floor((state.currentTime ?? 0) * 2)}|${Math.round(state.duration ?? 0)}`
  if (key !== lastStateKey) {
    lastStateKey = key
    sendVideoState()
  }
}, POLL_INTERVAL_MS)
