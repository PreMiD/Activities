const iframe = new iFrame()

iframe.on('UpdateData', async () => {
  const video = document.querySelector('video')

  if (!video || video.readyState === 0)
    return

  iframe.send({
    media: {
      currentTime: video.currentTime,
      duration: video.duration,
      paused: video.paused,
    },
  })
})
