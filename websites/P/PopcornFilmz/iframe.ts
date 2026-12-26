const iframe = new iFrame()

// Ads and trailers are short, so anything under this length is ignored.
const MIN_DURATION = 120

function getArea(video: HTMLVideoElement): number {
  const { width, height } = video.getBoundingClientRect()
  return width * height
}

function isMainVideo(video: HTMLVideoElement): boolean {
  if (video.duration === Infinity)
    return true
  return Number.isFinite(video.duration) && video.duration >= MIN_DURATION
}

function toUrl(value: string | null | undefined): string | undefined {
  if (!value)
    return undefined
  try {
    const url = new URL(value, location.href)
    return /^https?:$/.test(url.protocol)
      ? url.href
      : undefined
  }
  catch {
    return undefined
  }
}

function getBackgroundImage(selector: string): string | undefined {
  const element = document.querySelector<HTMLElement>(selector)
  if (!element)
    return undefined
  return getComputedStyle(element).backgroundImage.match(/url\(["']?(.+?)["']?\)/)?.[1]
}

// The poster the player shows before or behind the video (common players and page tags).
function getPlayerPoster(video: HTMLVideoElement): string | undefined {
  const candidates = [
    video.getAttribute('poster'),
    getBackgroundImage('.jw-preview'),
    getBackgroundImage('.plyr__poster'),
    document.querySelector<HTMLImageElement>('.vjs-poster img')?.getAttribute('src'),
    getBackgroundImage('.vjs-poster'),
    document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content,
  ]
  for (const candidate of candidates) {
    const url = toUrl(candidate)
    if (url && !/logo|favicon|icon|placeholder|default/i.test(url))
      return url
  }
}

iframe.on('UpdateData', async () => {
  const video = Array.from(document.querySelectorAll<HTMLVideoElement>('video'))
    .filter(isMainVideo)
    .sort((a, b) => Number(!b.paused) - Number(!a.paused) || getArea(b) - getArea(a))[0]

  if (!video)
    return

  iframe.send({
    currentTime: video.currentTime,
    duration: video.duration,
    paused: video.paused || video.ended,
    live: video.duration === Infinity,
    poster: getPlayerPoster(video),
    frame: location.href,
  })
})
