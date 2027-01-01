import { ActivityType, getTimestamps } from 'premid'
import { playerJsEpisode } from './episode.js'

(() => {
  'use strict'

  const presence = new Presence({ clientId: '503557087041683458' })
  const LOGO = 'https://cdn.rcd.gg/PreMiD/websites/Y/YoHo/assets/logo.png'
  const PLAYER_DATA_TTL = 35000
  const FRAME_PLAYING_TTL = 4000

  interface PlayerState {
    duration: number
    currentTime: number
    paused: boolean
    episode: string
    receivedAt: number
  }

  interface TitleData {
    title: string
    year: string
    mediaType: 'film' | 'series'
  }

  interface PlaybackData {
    duration: number
    currentTime: number
    paused: boolean
    episode: string
  }

  interface IFramePayload {
    hasVideo?: unknown
    url?: unknown
    duration?: unknown
    currentTime?: unknown
    paused?: unknown
    episode?: unknown
  }

  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
  }

  const playerStates = new Map<string, PlayerState>()
  let lastPathname = document.location.pathname
  let kodikDuration = 0
  let messagedEpisode = ''
  let episodeExpiresAt = 0
  let updateTimer: ReturnType<typeof setTimeout> | undefined

  function recordPlayer(key: string, state: PlaybackData): void {
    // Reinsert to preserve arrival order even for reports in the same millisecond.
    playerStates.delete(key)
    playerStates.set(key, {
      ...state,
      receivedAt: Date.now(),
    })
  }

  function clearProvider(): void {
    playerStates.delete('message')
    kodikDuration = 0
  }

  function resetOnNavigation(): void {
    if (lastPathname !== document.location.pathname) {
      playerStates.clear()
      kodikDuration = 0
      messagedEpisode = ''
      lastPathname = document.location.pathname
    }
  }

  function filmKey(): string {
    const marker = document.querySelector<HTMLElement>('[data-yoho-film]')
    if (marker?.dataset.kp)
      return `kp:${marker.dataset.kp}`
    return marker?.dataset.tmdb
      ? `tmdb:${marker.dataset.tmdb}`
      : ''
  }

  function readYoHoState(event: Event): void {
    const detail: unknown = (event as CustomEvent<unknown>).detail
    if (!isRecord(detail) || !isRecord(detail.state))
      return

    resetOnNavigation()
    syncFrame()
    const state = detail.state
    const key = filmKey()
    if (!key || state.filmKey !== key || state.hasVideo !== true)
      return

    const { currentTimeSec, durationSec, paused } = state
    if (typeof currentTimeSec !== 'number' || !Number.isFinite(currentTimeSec)
      || currentTimeSec < 0 || typeof paused !== 'boolean') {
      return
    }

    recordPlayer('yoho', {
      currentTime: currentTimeSec,
      duration: typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0
        ? durationSec
        : 0,
      paused,
      episode: '',
    })
  }

  document.addEventListener('yoho:patrol-state', readYoHoState)
  document.addEventListener('yoho:patrol-reply', readYoHoState)

  let activeFrame: HTMLIFrameElement | null = null
  let frameSrc = ''
  let lastProbe = 0

  function syncFrame(): HTMLIFrameElement | null {
    const host = document.querySelector('[data-yoho-player-host]') ?? document.querySelector('#watch')
    const frame = host?.querySelector('iframe') ?? host?.querySelector('video-player')?.shadowRoot?.querySelector('iframe') ?? null
    const src = frame?.src ?? ''
    if (frame !== activeFrame || frameSrc !== src) {
      activeFrame = frame
      frameSrc = src
      playerStates.clear()
      kodikDuration = 0
      messagedEpisode = ''
      lastProbe = 0
    }
    return frame
  }

  function seconds(value: unknown): number | undefined {
    const n = typeof value === 'string' && value.trim()
      ? Number(value)
      : value
    return typeof n === 'number' && Number.isFinite(n) && n >= 0
      ? n
      : undefined
  }

  window.addEventListener('message', (event) => {
    resetOnNavigation()
    const frame = syncFrame()
    if (!frame?.contentWindow || event.source !== frame.contentWindow)
      return

    if (event.data === 'premid:yoho:ready') {
      frame.contentWindow.postMessage('premid:yoho:observe', '*')
      return
    }

    let data: unknown = event.data

    if (typeof data === 'string' && data.startsWith('{')) {
      try {
        data = JSON.parse(data) as unknown
      }
      catch {
        return
      }
    }

    if (!isRecord(data))
      return

    // Turbo and Vibix use PlayerJS events. Kodik sends separate duration and time ticks.
    const action = typeof data.key === 'string' && data.key.startsWith('kodik_player_')
      ? data.key.slice('kodik_player_'.length)
      : data.event

    if (action === 'new' || action === 'playlist_id') {
      clearProvider()
      messagedEpisode = ''
      return
    }

    // A duration is metadata, not a new observation of playback or pause.
    if (action === 'duration_update') {
      const duration = seconds(data.value)
      if (duration) {
        kodikDuration = duration
        const previous = playerStates.get('message')
        if (previous)
          previous.duration = duration
      }
      return
    }

    if (action === 'time' || action === 'time_update'
      || action === 'play' || action === 'resumed' || action === 'pause' || action === 'paused') {
      const previous = playerStates.get('message')
      const position = seconds(data.time ?? (action === 'time'
        ? data.answer
        : data.value))
      const duration = seconds(data.duration)
      if ((action === 'time' || action === 'time_update') && position === undefined)
        return

      const paused = action === 'paused' || action === 'pause'
        || (action === 'time' && previous?.paused === true && position === previous.currentTime)
      recordPlayer('message', {
        currentTime: position ?? previous?.currentTime ?? 0,
        duration: duration || previous?.duration || kodikDuration,
        paused,
        episode: '',
      })
      return
    }

    if (data.event !== 'changeEpisode')
      return

    const season = seconds(data.season)
    const episode = seconds(data.episode)

    if (episode && Number.isInteger(episode)) {
      episodeExpiresAt = Date.now() + PLAYER_DATA_TTL
      messagedEpisode = season && Number.isInteger(season)
        ? `Сезон ${season} • Эпизод ${episode}`
        : `Эпизод ${episode}`
    }
  })

  presence.on('iFrameData', (rawData) => {
    resetOnNavigation()
    if (!syncFrame() || !isRecord(rawData))
      return
    const data = rawData as IFramePayload

    if (typeof data.url !== 'string' || !data.url)
      return

    if (data.hasVideo === false) {
      const last = playerStates.get(data.url)
      if (last && (last.duration > 0 || last.currentTime > 0 || !last.paused)) {
        // Both provider keys belong to the current frame and are reset on navigation.
        // Include ticks received between the last video sample and this removal.
        clearProvider()
        playerStates.delete('yoho')
      }
      if (!data.episode) {
        playerStates.delete(data.url)
        return
      }
    }

    const duration = Number(data.duration)
    const currentTime = Number(data.currentTime)

    recordPlayer(data.url, {
      duration: Number.isFinite(duration) && duration > 0
        ? duration
        : 0,
      currentTime: Number.isFinite(currentTime) && currentTime >= 0
        ? currentTime
        : 0,
      paused: data.paused !== false,
      episode: cleanText(data.episode),
    })
  })

  function cleanText(value: unknown): string {
    return typeof value === 'string'
      ? value.replace(/\s+/g, ' ').trim()
      : ''
  }

  function absoluteUrl(value: unknown): string {
    if (typeof value !== 'string' || !value)
      return ''

    try {
      return new URL(value, document.location.origin).href
    }
    catch {
      return ''
    }
  }

  function findTitleData(): TitleData | null {
    if (!/^\/(?:film|series)\/\d+\/?$/.test(document.location.pathname))
      return null

    const marker = document.querySelector<HTMLElement>('[data-yoho-film="true"]')
    if (!marker) {
      const title = titleFromMeta()
      return title
        ? {
            title,
            year: '',
            mediaType: document.location.pathname.startsWith('/series/')
              ? 'series'
              : 'film',
          }
        : null
    }

    return {
      title: cleanText(marker.dataset.title) || titleFromMeta(),
      year: cleanText(marker.dataset.year),
      mediaType: marker.dataset.mediaType === 'tv' || document.location.pathname.startsWith('/series/')
        ? 'series'
        : 'film',
    }
  }

  function titleFromMeta(): string {
    const value = document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content || ''
    return cleanText(value.replace(/\s*[|–-]\s*(?:смотреть.*|YoHo.*)$/i, ''))
  }

  function jsonLdEntries(value: unknown): Record<string, unknown>[] {
    if (Array.isArray(value))
      return value.flatMap(jsonLdEntries)
    if (!isRecord(value))
      return []

    const graph = value['@graph']
    if (Array.isArray(graph))
      return graph.flatMap(jsonLdEntries)

    return [value]
  }

  function imageFromJsonLd(): string {
    for (const script of document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')) {
      try {
        const entries = jsonLdEntries(JSON.parse(script.textContent || 'null') as unknown)
        const media = entries.find(entry =>
          entry['@type'] === 'Movie' || entry['@type'] === 'TVSeries',
        )

        if (!media)
          continue

        const image = Array.isArray(media.image)
          ? media.image[0]
          : media.image
        const value = isRecord(image)
          ? image.url
          : image
        const url = absoluteUrl(value)

        if (url)
          return url
      }
      catch {
        // Ignore unrelated or temporarily incomplete JSON-LD blocks.
      }
    }

    return ''
  }

  function findPoster(): string {
    const image = document.querySelector<HTMLImageElement>(
      'img[alt^="Постер фильма"], img[alt^="Постер сериала"], img[class*="FilmInfo"][class*="poster"]',
    )

    const fromDom = absoluteUrl(
      image?.currentSrc || image?.getAttribute('src') || image?.getAttribute('data-src') || '',
    )

    return fromDom || imageFromJsonLd() || LOGO
  }

  function findPageVideo(): HTMLVideoElement | null {
    const host = document.querySelector('[data-yoho-player-host]')
    const root = host ?? document.querySelector('#watch') ?? document
    const videos = Array.from(root.querySelectorAll<HTMLVideoElement>('video'))
    function collectShadowVideos(parent: ParentNode): void {
      for (const element of parent.querySelectorAll('*')) {
        if (!element.shadowRoot)
          continue
        videos.push(...element.shadowRoot.querySelectorAll<HTMLVideoElement>('video'))
        collectShadowVideos(element.shadowRoot)
      }
    }
    if (root !== document) {
      collectShadowVideos(root)
    }
    else {
      document.querySelectorAll('video-player').forEach((player) => {
        if (player.shadowRoot)
          videos.push(...player.shadowRoot.querySelectorAll<HTMLVideoElement>('video'))
      })
    }

    return videos.filter(video => Number.isFinite(video.duration) && video.duration > 0)
      .sort((a, b) => Number(a.paused) - Number(b.paused) || b.duration - a.duration)[0] ?? null
  }

  function getPlayback(): PlaybackData | null {
    const now = Date.now()
    for (const [key, value] of playerStates) {
      if (now - value.receivedAt > PLAYER_DATA_TTL)
        playerStates.delete(key)
    }

    // A second frame (e.g. an ad) can report a paused video during playback.
    // Each frame replaces its own entry, so its own pause still takes effect.
    const reports = Array.from(playerStates.entries()).reverse()
    const playingFrame = reports.some(([key, state]) =>
      key !== 'message' && key !== 'yoho' && !state.paused
      && (state.duration > 0 || state.currentTime > 0)
      && now - state.receivedAt < FRAME_PLAYING_TTL,
    )
    const states: PlaybackData[] = reports
      .filter(([key, state]) => !playingFrame || !state.paused
        || key === 'message' || key === 'yoho'
        || (state.duration === 0 && state.currentTime === 0))
      .map(([, state]) => state)
    const video = findPageVideo()
    if (video) {
      states.unshift({
        duration: video.duration,
        currentTime: video.currentTime,
        paused: video.paused,
        episode: '',
      })
    }

    const active = states.find(state => state.duration > 0 || state.currentTime > 0)
    // A paused wrapper may provide the episode for a nested playing frame.
    const episode = reports.find(([, state]) => state.episode)?.[1].episode ?? ''
    if (!active)
      return states.find(state => state.episode) ?? null

    // A provider can report time and duration through separate channels.
    const matching = states.find(state => state.duration > 0
      && state.paused === active.paused && Math.abs(state.currentTime - active.currentTime) < 2)
    return {
      ...active,
      duration: active.duration || matching?.duration || kodikDuration,
      episode: active.episode || episode,
    }
  }

  function formatDuration(seconds: number): string {
    const total = Math.max(0, Math.floor(seconds))
    const hours = Math.floor(total / 3600)
    const minutes = Math.floor((total % 3600) / 60)
    const secs = total % 60

    return hours > 0
      ? `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${minutes}:${String(secs).padStart(2, '0')}`
  }

  function episodeLabel(value: string): string {
    if (!value)
      return ''

    const seasonEpisode = value.match(
      /(?:сезон|season|s)\s*(\d+)\D{0,80}(?:серия|эпизод|episode|ep|e)\s*(\d+)/i,
    )

    if (seasonEpisode) {
      return `Сезон ${seasonEpisode[1]} • Эпизод ${seasonEpisode[2]}`
    }

    const episode = value.match(/(?:серия|эпизод|episode|ep)\s*(\d+)/i)
    return episode
      ? `Эпизод ${episode[1]}`
      : value.slice(0, 80)
  }

  async function updateActivity(): Promise<void> {
    resetOnNavigation()
    const frame = syncFrame()
    const key = filmKey()
    const probe = Date.now() - lastProbe > 2000
    if (probe) {
      lastProbe = Date.now()
      frame?.contentWindow?.postMessage('premid:yoho:observe', '*')
    }
    if (probe && key && document.documentElement.dataset.yohoExt === '1') {
      document.dispatchEvent(new CustomEvent('yoho:patrol-cmd', {
        detail: {
          requestId: `premid-${Date.now()}`,
          cmd: 'state',
          context: { filmKey: key, sessionId: null },
        },
      }))
    }

    const [showButtonsSetting, showPosterSetting] = await Promise.all([
      presence.getSetting('showButtons'),
      presence.getSetting('showPoster'),
    ])

    const showButtons = Boolean(showButtonsSetting)
    const showPoster = Boolean(showPosterSetting)
    const titleData = findTitleData()

    if (!titleData) {
      const search = cleanText(
        document.querySelector<HTMLInputElement>(
          'input[aria-label="Поиск фильма или сериала"]',
        )?.value,
      )

      const browsingData: PresenceData = {
        type: ActivityType.Watching,
        details: search ? 'Ищет на YoHo' : 'Выбирает, что посмотреть',
        largeImageKey: LOGO,
        largeImageText: 'YoHo',
      }

      if (search)
        browsingData.state = search.slice(0, 128)

      presence.setActivity(browsingData)
      return
    }

    const playback = getPlayback()
    const kind = titleData.mediaType === 'series'
      ? 'сериал'
      : 'фильм'

    const presenceData: PresenceData = {
      type: ActivityType.Watching,
      details: titleData.title || 'Смотрит на YoHo',
      state: titleData.year
        ? `${kind[0]!.toUpperCase()}${kind.slice(1)} • ${titleData.year}`
        : kind,
      largeImageKey: showPoster
        ? findPoster()
        : LOGO,
      largeImageText: titleData.year
        ? `${titleData.title} (${titleData.year})`
        : titleData.title,
    }

    if (showButtons) {
      presenceData.buttons = [
        { label: 'Смотреть на YoHo', url: document.location.href },
      ]
    }

    if (playback && (playback.duration > 0 || playback.currentTime > 0 || playback.episode)) {
      const series = titleData.mediaType === 'series'
      const selected = playerJsEpisode(activeFrame?.contentDocument ?? null) || playback.episode
      if (selected || Date.now() >= episodeExpiresAt)
        messagedEpisode = ''
      const episode = episodeLabel(selected || messagedEpisode)
      const status = playback.paused
        ? 'Пауза'
        : `Смотрит ${kind}`

      if (playback.paused && playback.duration <= 0 && playback.currentTime <= 0) {
        presenceData.state = `${episode} • выбирает серию`
      }
      else if (series || episode) {
        presenceData.state = episode
          ? `${status} • ${episode}`
          : status
      }
      else {
        const duration = playback.duration > 0
          ? formatDuration(playback.duration)
          : ''
        const progress = formatDuration(playback.currentTime)
        presenceData.state = playback.paused
          ? `Пауза • ${progress}${duration
            ? ` / ${duration}`
            : ''}`
          : status + (duration
            ? ` • ${duration}`
            : '')
      }

      if (!playback.paused) {
        if (playback.duration > playback.currentTime) {
          [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestamps(
            playback.currentTime,
            playback.duration,
          )
        }
        else if (playback.currentTime > 0) {
          presenceData.startTimestamp = Math.floor(
            Date.now() / 1000 - playback.currentTime,
          )
        }
      }
    }
    else if (document.querySelector('#watch [data-yoho-player-host]')) {
      presenceData.state = `Выбирает источник • ${kind}`
    }

    presence.setActivity(presenceData)
  }

  function scheduleUpdate(delay = 100): void {
    if (updateTimer !== undefined)
      clearTimeout(updateTimer)
    updateTimer = setTimeout(() => void updateActivity(), delay)
  }

  presence.on('UpdateData', updateActivity)
  scheduleUpdate(0)

  let observedUrl = document.location.href

  new MutationObserver(() => {
    if (document.location.href !== observedUrl) {
      observedUrl = document.location.href
      scheduleUpdate(0)
    }
  }).observe(document.documentElement, { childList: true, subtree: true })

  window.addEventListener('popstate', () => scheduleUpdate(0))

  document.addEventListener(
    'click',
    () => {
      setTimeout(() => {
        if (document.location.href !== observedUrl) {
          observedUrl = document.location.href
          scheduleUpdate(0)
        }
      }, 0)
    },
    true,
  )

  document.addEventListener(
    'input',
    (event) => {
      if (
        event.target instanceof HTMLInputElement
        && event.target.matches('input[aria-label="Поиск фильма или сериала"]')
      ) {
        scheduleUpdate(100)
      }
    },
    true,
  )
})()
