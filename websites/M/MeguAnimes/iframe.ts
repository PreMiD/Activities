const iframe = new iFrame()

iframe.on('UpdateData', () => {
  // Embeds may keep a second video for previews; prefer the visible player.
  const videos = [...document.querySelectorAll<HTMLVideoElement>('video')]
  const video = videos.find(item => !item.paused && item.getClientRects().length > 0)
    ?? videos.find(item => item.getClientRects().length > 0)
  iframe.send({
    type: 'meguanimes:video',
    url: location.href,
    hasVideo: Boolean(video),
    currentTime: video && Number.isFinite(video.currentTime) ? Math.max(0, video.currentTime) : 0,
    duration: video && Number.isFinite(video.duration) ? Math.max(0, video.duration) : 0,
    paused: video?.paused ?? true,
    ended: video?.ended ?? false,
    readyState: video?.readyState ?? 0,
    playbackRate: video?.playbackRate && video.playbackRate > 0 ? video.playbackRate : 1,
  })
})
