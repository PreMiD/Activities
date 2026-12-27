const iframe = new iFrame()

iframe.on('UpdateData', async () => {
  const video = document.querySelector('video')

  // Streams without a known length report NaN or Infinity
  if (video && Number.isFinite(video.duration)) {
    iframe.send({
      currentTime: video.currentTime,
      duration: video.duration,
      paused: video.paused,
    })
  }
})
