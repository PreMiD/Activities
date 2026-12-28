const iframe = new iFrame()

iframe.on('UpdateData', async () => {
  // Pick the main player video (the longest one, ignoring previews/ads).
  const videos = Array.from(document.querySelectorAll('video'))
    .filter(video => Number.isFinite(video.duration) && video.duration > 0)
  const video = videos.sort((a, b) => b.duration - a.duration)[0]

  if (video) {
    iframe.send({
      duration: video.duration,
      currentTime: video.currentTime,
      paused: video.paused,
    })
  }
})
