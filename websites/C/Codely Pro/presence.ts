import { ActivityType, Assets } from 'premid'

const presence = new Presence({
  clientId: '1499504336101970010',
})

const LOGO = 'https://i.imgur.com/zJIpXoo.png'
const STEP_TITLE_SELECTOR = '.PathStepDetails__Title'
const VIMEO_HOST = 'player.vimeo.com'
const FRESH_FRAME_SECONDS = 30
const HAVE_FUTURE_DATA = 3

type Page = 'home' | 'library' | 'coursePath' | 'courseAbout' | 'courseCommunity' | 'step' | 'unknown'
type Phase = 'playing' | 'paused' | 'waiting' | 'ended'

interface MediaSample {
  mediaId?: string
  source?: string
  paused: boolean
  ended: boolean
  currentTime: number
  duration: number
  playbackRate: number
  seeking: boolean
  readyState: number
  sampledAt: number
}

interface Settings {
  privacy: boolean
  hidePaused: boolean
  time: boolean
  buttons: boolean
}

function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/'
}

/** La URL sólo clasifica la página; nunca se pinta en la actividad. */
function classifyPage(pathname: string): Page {
  const path = normalizePath(pathname)
  if (path === '/home/learn')
    return 'home'
  if (path === '/library')
    return 'library'
  if (/^\/library\/[^/]+\/[^/]+\/path\/step\/[^/]+$/.test(path))
    return 'step'
  if (/^\/library\/[^/]+\/[^/]+\/path$/.test(path))
    return 'coursePath'
  if (/^\/library\/[^/]+\/[^/]+\/about$/.test(path))
    return 'courseAbout'
  if (/^\/library\/[^/]+\/[^/]+\/community(?:\/.*)?$/.test(path))
    return 'courseCommunity'
  return 'unknown'
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function truncate(value: string | undefined, max = 128): string | undefined {
  if (!value)
    return undefined
  return value.length > max
    ? `${value.slice(0, max - 1)}…`
    : value
}

function readLessonTitle(root: ParentNode): string | undefined {
  const elements = Array.from(root.querySelectorAll<HTMLElement>(STEP_TITLE_SELECTOR))
  const element = elements.find(candidate => candidate.getClientRects().length > 0)
    ?? elements[0]
  return truncate(element?.textContent?.trim() || undefined)
}

/** Título de la pestaña, usado sólo como fallback visible del step. */
function readDocumentTitle(): string | undefined {
  return truncate(document.title.replace(/\s*[|–—-]\s*Codely(?: Pro)?\s*$/i, '').trim() || undefined)
}

function parseFrameSample(data: unknown): MediaSample | undefined {
  if (typeof data !== 'object' || data === null)
    return undefined

  const sample = data as Record<string, unknown>
  if (typeof sample.mediaId !== 'string' || !sample.mediaId)
    return undefined
  if (typeof sample.paused !== 'boolean' || typeof sample.ended !== 'boolean')
    return undefined
  if (!finite(sample.currentTime) || !finite(sample.duration) || !finite(sample.sampledAt))
    return undefined
  if (!finite(sample.playbackRate) || !finite(sample.readyState) || typeof sample.seeking !== 'boolean')
    return undefined

  return {
    mediaId: sample.mediaId,
    paused: sample.paused,
    ended: sample.ended,
    currentTime: sample.currentTime,
    duration: sample.duration,
    playbackRate: sample.playbackRate,
    seeking: sample.seeking,
    readyState: sample.readyState,
    sampledAt: sample.sampledAt,
  }
}

/**
 * Identidad interna del vídeo de Vimeo: sólo se compara, nunca se muestra.
 * Si hay varios iframes no se elige uno arbitrariamente.
 */
function getVimeoId(root: ParentNode): string | undefined {
  const frames = Array.from(root.querySelectorAll<HTMLIFrameElement>('iframe'))
    .filter((frame) => {
      try {
        const url = new URL(frame.getAttribute('src') || frame.src, document.location.href)
        return url.hostname === VIMEO_HOST && url.pathname.startsWith('/video/')
      }
      catch {
        return false
      }
    })

  if (frames.length !== 1)
    return undefined

  const frame = frames.at(0)
  if (!frame)
    return undefined

  try {
    const url = new URL(frame.getAttribute('src') || frame.src, document.location.href)
    return /^\/video\/(\d+)(?:[/?#]|$)/.exec(url.pathname)?.[1]
  }
  catch {
    return undefined
  }
}

function findLessonVideo(root: ParentNode): HTMLVideoElement | undefined {
  const videos = Array.from(root.querySelectorAll<HTMLVideoElement>('video'))
  return videos.length === 1
    ? videos[0]
    : undefined
}

function sampleFromVideo(video: HTMLVideoElement, sampledAt: number): MediaSample {
  return {
    source: video.currentSrc || video.src || undefined,
    paused: video.paused,
    ended: video.ended,
    currentTime: video.currentTime,
    duration: video.duration,
    playbackRate: video.playbackRate,
    seeking: video.seeking,
    readyState: video.readyState,
    sampledAt,
  }
}

function getPhase(media: MediaSample): Phase {
  if (media.ended)
    return 'ended'
  if (!finite(media.duration) || !finite(media.currentTime) || !finite(media.playbackRate))
    return 'waiting'
  if (media.paused)
    return 'paused'
  if (
    media.duration <= 0
    || media.currentTime < 0
    || media.seeking
    || media.readyState < HAVE_FUTURE_DATA
    || media.playbackRate <= 0
  ) {
    return 'waiting'
  }
  return 'playing'
}

/**
 * `getTimestampsFromMedia` de PreMiD no contempla playbackRate; se calcula
 * aquí para que 2x/0.5x representen el tiempo real restante.
 */
function calculateTimestamps(media: MediaSample): [number, number] | undefined {
  if (!finite(media.duration) || !finite(media.currentTime) || !finite(media.sampledAt))
    return undefined
  if (!finite(media.playbackRate) || media.duration <= 0 || media.playbackRate <= 0)
    return undefined

  const position = Math.min(media.duration, Math.max(0, media.currentTime))
  return [
    Math.floor(media.sampledAt - position / media.playbackRate),
    Math.ceil(media.sampledAt + (media.duration - position) / media.playbackRate),
  ]
}

async function readSettings(): Promise<Settings> {
  const [privacy, hidePaused, time, buttons] = await Promise.all([
    presence.getSetting<boolean>('privacy').catch(() => true),
    presence.getSetting<boolean>('hidePaused').catch(() => false),
    presence.getSetting<boolean>('time').catch(() => true),
    presence.getSetting<boolean>('buttons').catch(() => false),
  ])
  return { privacy, hidePaused, time, buttons }
}

const stringsPromise = presence.getStrings({
  playing: 'general.playing',
  paused: 'general.paused',
  viewPage: 'general.buttonViewPage',
}).catch(() => ({
  playing: 'Reproduciendo',
  paused: 'En pausa',
  viewPage: 'Ver en Codely Pro',
}))

let frameSample: MediaSample | undefined
presence.on('iFrameData', (data: unknown) => {
  frameSample = parseFrameSample(data)
})

let updateId = 0
let contextPath = ''
let contextSince = Math.floor(Date.now() / 1000)
let mediaIdentity = ''
let lastPhase: Phase | undefined
let phaseSince = contextSince

presence.on('UpdateData', async () => {
  const currentUpdate = ++updateId
  const [settings, strings] = await Promise.all([
    readSettings(),
    stringsPromise,
  ])
  if (currentUpdate !== updateId)
    return

  const tick = Math.floor(Date.now() / 1000)
  const path = normalizePath(document.location.pathname)
  const page = classifyPage(path)

  if (path !== contextPath) {
    contextPath = path
    contextSince = tick
    mediaIdentity = ''
    lastPhase = undefined
    phaseSince = tick
    frameSample = undefined
  }

  if (page === 'unknown')
    return presence.clearActivity()

  const genericDetails = page === 'home'
    ? 'Revisando mis cursos'
    : page === 'library'
      ? 'Explorando el catálogo'
      : page === 'coursePath'
        ? 'Viendo el temario del curso'
        : page === 'courseAbout'
          ? 'Viendo la información del curso'
          : page === 'courseCommunity'
            ? 'Viendo la comunidad del curso'
            : 'Viendo una lección'

  let media: MediaSample | undefined
  let phase: Phase | undefined

  if (page === 'step') {
    const vimeoId = getVimeoId(document)

    if (vimeoId) {
      const sample = frameSample
      const age = sample
        ? tick - sample.sampledAt
        : Number.POSITIVE_INFINITY
      if (sample && sample.mediaId === vimeoId && age >= -2 && age <= FRESH_FRAME_SECONDS) {
        media = sample
      }
    }
    else {
      const video = findLessonVideo(document)
      if (video)
        media = sampleFromVideo(video, tick)
    }

    const identity = vimeoId
      ? `vimeo:${vimeoId}`
      : media?.source
        ? `video:${media.source}`
        : ''
    if (identity !== mediaIdentity) {
      mediaIdentity = identity
      lastPhase = undefined
      phaseSince = tick
    }

    if (media) {
      phase = getPhase(media)
      if (phase !== lastPhase) {
        lastPhase = phase
        phaseSince = tick
      }
    }
  }

  if (settings.hidePaused && media?.paused && !media.ended)
    return presence.clearActivity()

  if (settings.privacy) {
    return presence.setActivity({
      largeImageKey: LOGO,
      details: genericDetails,
      startTimestamp: contextSince,
    })
  }

  const data: PresenceData = {
    largeImageKey: LOGO,
    largeImageText: 'Codely Pro',
    type: ActivityType.Watching,
    details: genericDetails,
    startTimestamp: contextSince,
  }

  if (page !== 'step') {
    const courseTitle = readDocumentTitle()
    if (courseTitle)
      data.state = courseTitle
    if (settings.buttons) {
      data.buttons = [
        {
          label: strings.viewPage,
          url: new URL(path, document.location.origin).toString(),
        },
      ]
    }
    return presence.setActivity(data)
  }

  const lessonTitle = readLessonTitle(document)
  const documentTitle = readDocumentTitle()
  data.details = lessonTitle || 'Viendo una lección'
  if (documentTitle && documentTitle !== data.details)
    data.state = documentTitle

  if (media && phase) {
    if (phase === 'playing') {
      data.smallImageKey = Assets.Play
      data.smallImageText = strings.playing
      if (settings.time) {
        const [start, end] = calculateTimestamps(media) ?? []
        if (finite(start) && finite(end) && end >= start) {
          data.startTimestamp = start
          data.endTimestamp = end
        }
      }
    }
    else {
      data.startTimestamp = phaseSince
      delete data.endTimestamp
      if (phase === 'paused') {
        data.smallImageKey = Assets.Pause
        data.smallImageText = strings.paused
      }
      else if (phase === 'ended') {
        data.smallImageKey = Assets.Stop
        data.smallImageText = 'Terminado'
      }
    }
  }

  if (settings.buttons) {
    data.buttons = [
      {
        label: strings.viewPage,
        url: new URL(path, document.location.origin).toString(),
      },
    ]
  }

  presence.setActivity(data)
})
