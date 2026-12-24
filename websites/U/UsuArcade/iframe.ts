
const iframe = new iFrame()

iframe.on("UpdateData", async () => {
  const iframeUrl = await iframe.getUrl()
  const url = new URL(iframeUrl)

  const game = url.searchParams.get("game")

  const petaco =
    document.body?.dataset?.petaco ||
    url.pathname.match(/\/petacos\/[^/]+\/([^/]+)\/mesa\.html$/)?.[1] ||
    null

  iframe.send({
    game: game || null,
    petaco
  })
})
