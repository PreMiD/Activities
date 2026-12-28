export interface FramePlayback {
  url: string
  documentStartedAt: number
  sampledAt: number
  currentTime: number
  duration: number | null
  paused: boolean
  ended: boolean
  readyState: number
  buffering: boolean
  mediaId: string
  seeks: number
  resumes: number
  rate: number
}

const iframe = new iFrame()
let currentVideo: HTMLVideoElement | undefined
let listeners: AbortController | undefined
let seeks = 0
let resumes = 0
let mediaRevision = 0
let mediaSource = ''
let waiting = false
let hasPlayed = false
let wasPaused = false
let lastPosition = 0
let seekStart: number | undefined
let lastSentAt = 0
let retryTimer: number | undefined
let waitingTimer: number | undefined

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

function findPlayerVideo(): HTMLVideoElement | undefined {
  const primarySelector = document.location.hostname === 'aniembed.se'
    ? 'video-player video, video[slot="media"]'
    : '#megaplay-player video, video.jw-video'
  const primary = [
    ...document.querySelectorAll<HTMLVideoElement>(primarySelector),
  ]
    .filter(video => video.isConnected && !video.error)
  if (primary.length === 1)
    return primary[0]

  const candidates = collectVideos(document).filter(video => video.isConnected && !video.error)
  if (candidates.length === 1)
    return candidates[0]

  const active = candidates.filter((video) => {
    const rect = video.getBoundingClientRect()
    return rect.width > 1
      && rect.height > 1
      && (video.readyState > 0 || video.currentTime > 0 || Boolean(video.currentSrc || video.src))
  })
  return active.length === 1
    ? active[0]
    : undefined
}

function clearWaitingTimer(): void {
  if (waitingTimer !== undefined) {
    window.clearTimeout(waitingTimer)
    waitingTimer = undefined
  }
}

function shouldPublishStateChange(video: HTMLVideoElement): boolean {
  return hasPlayed || !video.paused
}

function publishSample(video: HTMLVideoElement, retrySameMs = false): void {
  if (window.parent === window || window.parent !== window.top)
    return
  if (currentVideo !== video || !video.isConnected || video.error)
    return

  if (mediaSource !== video.currentSrc) {
    mediaSource = video.currentSrc
    mediaRevision++
    hasPlayed = false
    wasPaused = false
  }

  const { currentTime, duration, paused, ended, readyState, seeking, playbackRate } = video
  if (!Number.isFinite(currentTime) || currentTime < 0 || !Number.isFinite(playbackRate))
    return

  const sampledAt = Date.now()
  if (sampledAt <= lastSentAt) {
    if (retrySameMs && retryTimer === undefined) {
      retryTimer = window.setTimeout(() => {
        retryTimer = undefined
        if (currentVideo === video && video.isConnected && !video.error)
          publishSample(video, true)
      }, 2)
    }
    return
  }

  if (retryTimer !== undefined) {
    window.clearTimeout(retryTimer)
    retryTimer = undefined
  }
  clearWaitingTimer()
  lastSentAt = sampledAt

  const sample: FramePlayback = {
    url: document.location.href,
    documentStartedAt: performance.timeOrigin,
    sampledAt,
    currentTime,
    duration: Number.isFinite(duration) && duration > 0
      ? duration
      : null,
    paused,
    ended,
    readyState,
    buffering: seeking || waiting || (!paused && readyState < 2),
    mediaId: String(mediaRevision),
    seeks,
    resumes,
    rate: playbackRate,
  }

  window.parent.postMessage({
    source: 'voxani-iframe',
    type: 'playback',
    sample,
  }, '*')
  iframe.send(sample)
}

function bindVideo(video: HTMLVideoElement | undefined): void {
  if (video === currentVideo)
    return

  listeners?.abort()
  if (retryTimer !== undefined) {
    window.clearTimeout(retryTimer)
    retryTimer = undefined
  }
  clearWaitingTimer()
  currentVideo = video
  mediaRevision++
  seeks = 0
  resumes = 0
  seekStart = undefined
  mediaSource = video?.currentSrc ?? ''
  waiting = false
  hasPlayed = Boolean(video && ((!video.paused && video.readyState > 0) || video.currentTime > 0))
  wasPaused = Boolean(video && hasPlayed && video.paused)
  if (!video)
    return

  listeners = new AbortController()
  const options = { signal: listeners.signal }
  lastPosition = video.currentTime
  video.addEventListener('timeupdate', () => {
    const prevPosition = lastPosition
    const advanced = video.currentTime !== prevPosition
    if (!video.seeking && seekStart === undefined)
      lastPosition = video.currentTime
    if (!video.paused && !video.seeking && video.readyState >= 2 && advanced) {
      hasPlayed = true
      clearWaitingTimer()
      if (waiting || Math.abs(video.currentTime - prevPosition) >= 3) {
        waiting = false
        publishSample(video, true)
      }
    }
  }, options)
  video.addEventListener('loadedmetadata', () => {
    if (shouldPublishStateChange(video))
      publishSample(video, true)
  }, options)
  video.addEventListener('durationchange', () => {
    if (shouldPublishStateChange(video))
      publishSample(video, true)
  }, options)
  video.addEventListener('seeking', () => {
    seekStart ??= lastPosition
  }, options)
  video.addEventListener('seeked', () => {
    if (Math.abs(video.currentTime - (seekStart ?? lastPosition)) >= 0.75)
      seeks++
    seekStart = undefined
    lastPosition = video.currentTime
    publishSample(video, true)
  }, options)
  video.addEventListener('emptied', () => {
    mediaRevision++
    waiting = false
    hasPlayed = false
    wasPaused = false
    clearWaitingTimer()
  }, options)
  video.addEventListener('waiting', () => {
    waiting = true
    if (hasPlayed && waitingTimer === undefined) {
      waitingTimer = window.setTimeout(() => {
        waitingTimer = undefined
        if (waiting && currentVideo === video && video.isConnected && !video.error)
          publishSample(video, true)
      }, 1000)
    }
  }, options)
  video.addEventListener('canplay', () => {
    waiting = false
    clearWaitingTimer()
    if (shouldPublishStateChange(video))
      publishSample(video, true)
  }, options)
  video.addEventListener('play', () => {
    if (wasPaused) {
      resumes++
      wasPaused = false
    }
    publishSample(video, true)
  }, options)
  video.addEventListener('playing', () => {
    waiting = false
    hasPlayed = true
    clearWaitingTimer()
    if (wasPaused) {
      resumes++
      wasPaused = false
    }
    publishSample(video, true)
  }, options)
  video.addEventListener('pause', () => {
    if (hasPlayed) {
      wasPaused = true
      publishSample(video, true)
    }
  }, options)
  video.addEventListener('ended', () => {
    publishSample(video, true)
  }, options)
  video.addEventListener('ratechange', () => {
    if (shouldPublishStateChange(video))
      publishSample(video, true)
  }, options)
}

function syncVideo(): HTMLVideoElement | undefined {
  if (window.parent === window || window.parent !== window.top)
    return undefined

  const video = findPlayerVideo()
  bindVideo(video)
  return video
}

for (const event of [
  'loadedmetadata',
  'durationchange',
  'canplay',
  'play',
  'playing',
  'pause',
  'ended',
  'seeked',
  'ratechange',
]) {
  document.addEventListener(event, (e) => {
    if (!(e.target instanceof HTMLVideoElement))
      return
    if (currentVideo && currentVideo.isConnected && !currentVideo.error)
      return
    const video = syncVideo()
    if (video && e.target === video) {
      if (event === 'playing')
        hasPlayed = true
      if (event === 'pause' && hasPlayed)
        wasPaused = true
      if (event === 'play' || event === 'playing' || event === 'ended' || event === 'seeked'
        || shouldPublishStateChange(video)) {
        publishSample(video, true)
      }
    }
  }, true)
}

function tryBindAndPublish(): void {
  const video = syncVideo()
  if (video)
    publishSample(video)
}

function observeForVideo(): void {
  if (!document.documentElement) {
    document.addEventListener('DOMContentLoaded', observeForVideo, { once: true })
    return
  }
  new MutationObserver(() => {
    if (currentVideo && currentVideo.isConnected && !currentVideo.error)
      return
    tryBindAndPublish()
  }).observe(document.documentElement, { childList: true, subtree: true })
}

observeForVideo()

tryBindAndPublish()

iframe.on('UpdateData', () => {
  tryBindAndPublish()
})
