interface IFrameVideoData {
  currentTime?: number
  duration?: number
  paused?: boolean
  readyState?: number
  sampledAt?: number
  frameUrl?: string
  mediaKey?: string
  empty?: boolean
}

const iframe = new iFrame()
const PARENT_MESSAGE_SOURCE = 'premid-1flow'
const POLL_INTERVAL_MS = 500
const PLAYING_REFRESH_INTERVAL_MS = 1_500
const PAUSED_REFRESH_INTERVAL_MS = 5_000
const SELECTED_VIDEO_SCORE_LEEWAY = 700
const PLAYER_SELECTOR = '.jwplayer, .plyr, .video-js, .art-video-player, #megaplay-player'

let lastSend = 0
let lastStateKey: string | undefined
let lastStateSentAt = 0
let selectedVideo: HTMLVideoElement | undefined

function getKnownDuration(video: HTMLVideoElement): number {
  const { duration } = video

  if (Number.isFinite(duration) && duration > 0)
    return duration

  // Infinite duration means a live stream; do not turn its seekable window into VOD timing.
  if (duration === Number.POSITIVE_INFINITY)
    return Number.NaN

  try {
    if (video.seekable?.length) {
      const end = video.seekable.end(video.seekable.length - 1)
      if (Number.isFinite(end) && end > 0)
        return end
    }
  }
  catch {
    // Ignore unavailable seekable ranges while the player initializes.
  }

  return Number.NaN
}

function collectVideos(root: Document | ShadowRoot): HTMLVideoElement[] {
  const videos = [
    ...root.querySelectorAll<HTMLVideoElement>('video'),
  ]

  for (const element of root.querySelectorAll<HTMLElement>('*')) {
    if (element.shadowRoot)
      videos.push(...collectVideos(element.shadowRoot))
  }

  return videos
}

function getVisibleArea(element: Element): number {
  const rect = element.getBoundingClientRect()
  return Math.max(0, rect.width) * Math.max(0, rect.height)
}

function isElementVisible(element: Element): boolean {
  const rect = element.getBoundingClientRect()

  if (rect.width <= 1 || rect.height <= 1)
    return false

  const style = window.getComputedStyle(element)

  return style.display !== 'none'
    && style.visibility !== 'hidden'
    && Number(style.opacity || 1) > 0
}

function getDomPlaybackState(video: HTMLVideoElement): boolean | undefined {
  const root = video.closest<HTMLElement>(PLAYER_SELECTOR)
  if (!root)
    return undefined

  const classes = root.className.toLowerCase()

  if (/\b(?:jw-state-paused|vjs-paused|plyr--paused|art-paused)\b/.test(classes))
    return true

  if (/\b(?:jw-state-playing|vjs-playing|plyr--playing|art-playing)\b/.test(classes))
    return false

  return undefined
}

function getMediaKey(): string | undefined {
  const match = document.location.pathname.match(/\/(movie|tv)\/(\d+)(?:\/(\d+)\/(\d+))?/)
  if (!match)
    return undefined

  const [, type, id, season, episode] = match

  if (!type || !id)
    return undefined

  if (type === 'movie')
    return `movie:${Number.parseInt(id, 10)}`

  if (!season || !episode)
    return undefined

  return `tv:${Number.parseInt(id, 10)}:${Number.parseInt(season, 10)}:${Number.parseInt(episode, 10)}`
}

function isVideoPlaying(video: HTMLVideoElement): boolean {
  const domPlaybackState = getDomPlaybackState(video)
  return domPlaybackState === false || (!video.paused && !video.ended)
}

function getVideoScore(video: HTMLVideoElement): number {
  const duration = getKnownDuration(video)
  const isPlaying = isVideoPlaying(video)

  return Math.min(getVisibleArea(video) / 40, 8000)
    + (isPlaying ? 250 : 0)
    + (video.currentTime > 0
      ? 1200
      : 0)
    + (Number.isFinite(duration) && duration > 0
      ? Math.min(duration, 1000)
      : 0)
    + (isElementVisible(video)
      ? 500
      : 0)
    + (selectedVideo === video && isPlaying
      ? 500
      : 0)
    + video.readyState
}

function pickBestVideo(): HTMLVideoElement | undefined {
  const videos = collectVideos(document).filter(video => video.readyState > 0 || video.currentTime > 0)

  if (!videos.length)
    return undefined

  const best = videos.reduce((best, candidate) => {
    return getVideoScore(candidate) > getVideoScore(best)
      ? candidate
      : best
  })

  if (selectedVideo?.isConnected && videos.includes(selectedVideo)) {
    const selectedScore = getVideoScore(selectedVideo)
    const bestScore = getVideoScore(best)
    const selectedIsPlaying = isVideoPlaying(selectedVideo)
    const bestIsPlaying = isVideoPlaying(best)

    if (selectedScore + SELECTED_VIDEO_SCORE_LEEWAY >= bestScore && (selectedIsPlaying || !bestIsPlaying))
      return selectedVideo
  }

  selectedVideo = best
  return best
}

function getVideoState(): IFrameVideoData | undefined {
  const video = pickBestVideo()
  if (!video)
    return undefined

  const duration = getKnownDuration(video)
  const paused = getDomPlaybackState(video) ?? (video.paused || video.ended)

  return {
    currentTime: Number.isFinite(video.currentTime)
      ? video.currentTime
      : undefined,
    duration: Number.isFinite(duration)
      ? duration
      : undefined,
    paused,
    readyState: video.readyState,
    sampledAt: Date.now(),
    frameUrl: document.location.href,
    mediaKey: getMediaKey(),
  }
}

function getInactiveVideoState(): IFrameVideoData {
  return {
    empty: true,
    sampledAt: Date.now(),
    frameUrl: document.location.href,
    mediaKey: getMediaKey(),
  }
}

function postVideoState(state: IFrameVideoData): void {
  try {
    if (window.top && window.top !== window) {
      window.top.postMessage({
        source: PARENT_MESSAGE_SOURCE,
        type: 'video-state',
        ...state,
      }, '*')
    }
  }
  catch {
    // Ignore pages where parent frame messaging is restricted.
  }
}

function sendVideoState(): void {
  const state = getVideoState() ?? getInactiveVideoState()

  iframe.send(state)
  postVideoState(state)
}

function sendVideoStateThrottled(): void {
  const now = Date.now()

  if (now - lastSend < 250)
    return

  lastSend = now
  sendVideoState()
}

function getStateKey(video: IFrameVideoData | undefined): string {
  if (!video)
    return 'no-video'

  return [
    video.paused === true
      ? 'paused'
      : video.paused === false
        ? 'playing'
        : 'unknown',
    Number.isFinite(video.currentTime)
      ? Math.floor((video.currentTime ?? 0) * 2) / 2
      : '',
    Number.isFinite(video.duration)
      ? Math.round(video.duration ?? 0)
      : '',
    video.readyState ?? '',
    video.frameUrl ?? '',
    video.mediaKey ?? '',
  ].join('|')
}

function sendVideoStateOnChange(): void {
  const video = getVideoState()
  const stateKey = getStateKey(video)
  const now = Date.now()
  const refreshInterval = video?.paused ? PAUSED_REFRESH_INTERVAL_MS : PLAYING_REFRESH_INTERVAL_MS

  if (stateKey === lastStateKey && now - lastStateSentAt < refreshInterval)
    return

  lastStateKey = stateKey
  lastStateSentAt = now

  const nextState = video ?? getInactiveVideoState()
  iframe.send(nextState)
  postVideoState(nextState)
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
  document.addEventListener(eventName, sendVideoStateThrottled, true)

window.setInterval(sendVideoStateOnChange, POLL_INTERVAL_MS)
