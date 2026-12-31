const iframe = new iFrame()

async function getVimeoId(): Promise<string | undefined> {
  try {
    const url = new URL(await iframe.getUrl())
    if (url.hostname !== 'player.vimeo.com' || !url.pathname.startsWith('/video/'))
      return undefined
    return /^\/video\/(\d+)(?:[/?#]|$)/.exec(url.pathname)?.[1]
  }
  catch {
    return undefined
  }
}

iframe.on('UpdateData', async () => {
  // Sin un único <video> accesible no se publica un estado inventado.
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video'))
  if (videos.length !== 1)
    return

  const video = videos.at(0)
  if (!video || !Number.isFinite(video.duration) || video.duration <= 0)
    return

  const mediaId = await getVimeoId()
  if (!mediaId)
    return

  iframe.send({
    // Sólo el identificador del vídeo, nunca la URL completa ni sus parámetros.
    mediaId,
    paused: video.paused,
    ended: video.ended,
    currentTime: video.currentTime,
    duration: video.duration,
    playbackRate: video.playbackRate,
    seeking: video.seeking,
    readyState: video.readyState,
    sampledAt: Date.now() / 1000,
  })
})
