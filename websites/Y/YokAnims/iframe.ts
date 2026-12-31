/* Roda dentro dos players (iframes) do watch.php e manda para o presence.ts
   o tempo atual, a duração e se está pausado. O player tem várias tags <video>
   (miniaturas da barra, abertura…): vale a que está tocando; senão, a principal (#v). */
const iframe = new iFrame()

iframe.on('UpdateData', async () => {
  const validos = [
    ...document.querySelectorAll<HTMLVideoElement>('video'),
  ]
    .filter(v => Number.isFinite(v.duration) && v.duration > 0)
  const video = validos.find(v => !v.paused && !v.ended)
    ?? validos.find(v => v.matches('#v'))
    ?? validos.sort((a, b) => b.duration - a.duration)[0]
  if (video) {
    iframe.send({
      atual: video.currentTime,
      duracao: video.duration,
      pausado: video.paused,
    })
  }
})
