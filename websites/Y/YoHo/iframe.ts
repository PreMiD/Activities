import { playerJsEpisode } from './episode.js'

(() => {
  'use strict'

  const iframe = new iFrame()
  let lastSend = 0
  let observing = false
  let hasReported = false
  const frameId = crypto.randomUUID()

  // Only the player selected by YoHo and its nested frames receive the probe.
  window.addEventListener('message', (event) => {
    if (observing && event.data === 'premid:yoho:ready') {
      const child = Array.from(document.querySelectorAll('iframe')).find(frame => frame.contentWindow === event.source)
      child?.contentWindow?.postMessage('premid:yoho:observe', '*')
      return
    }
    if (event.source !== window.parent || event.data !== 'premid:yoho:observe')
      return
    const origins = location.ancestorOrigins
    if (origins?.length && !/^https:\/\/(?:www\.)?reyoho\.ru$/.test(origins[origins.length - 1]!))
      return

    observing = true
    for (const child of document.querySelectorAll('iframe'))
      child.contentWindow?.postMessage('premid:yoho:observe', '*')
    send()
  })
  window.parent.postMessage('premid:yoho:ready', '*')

  function knownDuration(video: HTMLVideoElement): number {
    if (Number.isFinite(video.duration) && video.duration > 0)
      return video.duration

    try {
      if (video.seekable.length)
        return video.seekable.end(video.seekable.length - 1)
    }
    catch {
      // Some providers throw while their media source is being replaced.
    }

    return 0
  }

  function collectVideos(root: ParentNode): HTMLVideoElement[] {
    const videos = Array.from(root.querySelectorAll<HTMLVideoElement>('video'))

    for (const element of root.querySelectorAll<HTMLElement>('*')) {
      if (element.shadowRoot)
        videos.push(...collectVideos(element.shadowRoot))
    }

    return videos
  }

  function bestVideo(): HTMLVideoElement | null {
    const videos = collectVideos(document)

    return videos.sort((a, b) => {
      const playingDifference = Number(!a.paused) - Number(!b.paused)
      return playingDifference || knownDuration(a) - knownDuration(b)
    }).at(-1) ?? null
  }

  function cleanText(value: unknown): string {
    return typeof value === 'string'
      ? value.replace(/\s+/g, ' ').trim()
      : ''
  }

  function episodeFromText(value: unknown): string {
    const text = cleanText(value)
    if (!text)
      return ''

    const seasonEpisode = text.match(
      /(?:сезон|season)\s*(\d+)\D{0,80}(?:серия|эпизод|episode|ep)\s*(\d+)/i,
    ) || text.match(
      /(\d+)\s*(?:сезон|season)\D{0,80}(\d+)\s*(?:серия|эпизод|episode|ep)/i,
    ) || text.match(/\bS(?:eason)?\s*(\d+)\s*E(?:pisode|p)?\s*(\d+)\b/i)

    if (seasonEpisode)
      return `Сезон ${seasonEpisode[1]} • серия ${seasonEpisode[2]}`

    const episode = text.match(/(?:серия|эпизод|episode|ep)\s*(\d+)/i)
      || text.match(/(\d+)\s*(?:серия|эпизод|episode|ep)/i)

    return episode
      ? `Серия ${episode[1]}`
      : ''
  }

  function selectedOption(selector: string): string {
    const select = document.querySelector<HTMLSelectElement>(selector)
    const option = select?.selectedOptions[0]
      ?? select?.querySelector<HTMLOptionElement>('option:checked')

    return cleanText(option?.dataset.title || option?.textContent || select?.value)
  }

  function findEpisode(): string {
    const selected = playerJsEpisode(document)
    if (selected)
      return selected

    // Kodik exposes the currently selected season and episode in real selects.
    const kodikSeason = selectedOption('.serial-seasons-box select')
    const kodikEpisode = selectedOption('.serial-series-box select')

    if (kodikEpisode) {
      if (/^\d+$/.test(kodikEpisode) && /^\d+$/.test(kodikSeason))
        return `Сезон ${kodikSeason} • Эпизод ${kodikEpisode}`
      const parsed = episodeFromText(`${kodikSeason} ${kodikEpisode}`)
      if (parsed)
        return parsed
    }

    const candidates = document.querySelectorAll<HTMLElement>('[data-season][data-episode]')
    const dataElement = document.querySelector<HTMLElement>(
      '[data-season].active[data-episode], [data-season].active[data-series], [data-season][aria-current="true"], [data-season][data-episode][aria-selected="true"]',
    ) ?? (candidates.length === 1
      ? candidates[0]
      : null)

    if (dataElement) {
      const season = cleanText(dataElement.dataset.season || '')
      const episode = cleanText(
        dataElement.dataset.episode || dataElement.dataset.series || '',
      )

      if (episode) {
        return season
          ? `Сезон ${season} • серия ${episode}`
          : `Серия ${episode}`
      }
    }

    const selectors = [
      '[aria-current="true"]',
      '[aria-selected="true"]',
      '[data-selected="true"]',
      '[data-selected="1"]',
      '[data-active="true"]',
      '[class*="episode"][class*="active"]',
      '[class*="Episode"][class*="Active"]',
      '[class*="series"][class*="active"]',
    ]

    const texts = selectors
      .flatMap(selector => Array.from(document.querySelectorAll<HTMLElement>(selector)))
      .map(element => cleanText(element.textContent))
      .filter(text => text && text.length <= 100)

    const title = cleanText(navigator.mediaSession?.metadata?.title)
      || cleanText(document.title)

    for (const candidate of [...texts, title]) {
      const parsed = episodeFromText(candidate)
      if (parsed)
        return parsed
    }

    // Initial Collaps/NextEmbed selection before its title-change callback runs.
    const config = document.querySelector<HTMLScriptElement>('script[data-name="mk"]')?.textContent || ''
    const initial = config.match(
      /\bcurrent\s*:\s*\{\s*season\s*:\s*(\d+)\s*,\s*episode\s*:\s*(["'])([^"']+)\2\s*\}/,
    )

    return initial
      ? `Сезон ${initial[1]} • серия ${initial[3]}`
      : ''
  }

  function send(force = false): void {
    if (!observing)
      return
    const now = Date.now()
    if (!force && now - lastSend < 750)
      return

    lastSend = now

    const video = bestVideo()
    const episode = findEpisode()
    // Clear the previous playback once when this frame loses its media.
    if (!video && !episode && !hasReported)
      return
    hasReported = Boolean(video || episode)

    iframe.send({
      url: frameId,
      hasVideo: Boolean(video),
      duration: video
        ? knownDuration(video)
        : 0,
      currentTime: video?.currentTime ?? 0,
      paused: video?.paused !== false,
      episode,
    })
  }

  iframe.on('UpdateData', () => send())

  for (const event of [
    'loadedmetadata',
    'durationchange',
    'play',
    'pause',
    'seeked',
    'timeupdate',
  ]) {
    document.addEventListener(
      event,
      () => send(event !== 'timeupdate'),
      true,
    )
  }
})()
