const iframe = new iFrame()
let bufferingVideo: HTMLVideoElement | null = null
let bufferingAt = 0
let lastSentAt = 0

function sendPlayback() {
  lastSentAt = Date.now()
  // Embeds may keep a second video for previews; prefer the visible player.
  const videos = [
    ...document.querySelectorAll<HTMLVideoElement>('video'),
  ]
  const video = videos.find(item => !item.paused && item.getClientRects().length > 0)
    ?? videos.find(item => item.getClientRects().length > 0)
  iframe.send({
    type: 'meguanimes:video',
    url: document.location.href,
    hasVideo: Boolean(video),
    currentTime: video && Number.isFinite(video.currentTime)
      ? Math.max(0, video.currentTime)
      : 0,
    duration: video && Number.isFinite(video.duration)
      ? Math.max(0, video.duration)
      : 0,
    paused: video?.paused ?? true,
    ended: video?.ended ?? false,
    readyState: video?.readyState ?? 0,
    playbackRate: video?.playbackRate && video.playbackRate > 0
      ? video.playbackRate
      : 1,
    buffering: Boolean(video && (video.seeking || bufferingVideo === video)),
  })
}

for (const event of [
  'play',
  'playing',
  'pause',
  'waiting',
  'seeking',
  'seeked',
  'ended',
  'ratechange',
  'loadedmetadata',
  'durationchange',
  'emptied',
  'timeupdate',
]) {
  document.addEventListener(event, (event) => {
    const video = event.target as HTMLVideoElement | null
    if (video?.tagName !== 'VIDEO')
      return
    const wasBuffering = bufferingVideo === video
    if (event.type === 'waiting' || event.type === 'seeking') {
      bufferingVideo = video
      bufferingAt = video.currentTime
    }
    else if ([
      'playing',
      'seeked',
      'pause',
      'ended',
      'emptied',
    ].includes(event.type)) {
      bufferingVideo = null
    }
    else if (event.type === 'timeupdate' && wasBuffering && video.readyState >= 3 && !video.seeking && video.currentTime !== bufferingAt) {
      bufferingVideo = null
    }
    if (event.type === 'timeupdate' && wasBuffering === (bufferingVideo === video) && Date.now() - lastSentAt < 5000)
      return
    sendPlayback()
  }, true)
}

iframe.on('UpdateData', sendPlayback)
