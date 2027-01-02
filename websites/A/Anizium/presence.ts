import type { IframeVideoData } from './types.js'
import { ActivityType } from 'premid'
import { STRINGS } from './constants.js'
import { handleBrowsingRoute } from './handlers/browsing.js'
import { handleAnimeRoute, handleWatchRoute } from './handlers/watch.js'
import { getLocale, getLogo, getSettings, readKlausState } from './utils.js'

const presence = new Presence({
  clientId: '1588670195797458986',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

let video: IframeVideoData | null = null
let activeWatchKey = ''

presence.on('iFrameData', (data: unknown) => {
  if (!data || typeof data !== 'object')
    return

  const payload = data as Partial<IframeVideoData>
  if (typeof payload.duration === 'number' && Number.isFinite(payload.duration) && payload.duration > 0) {
    video = {
      currentTime: Number.isFinite(payload.currentTime)
        ? Number(payload.currentTime)
        : 0,
      duration: payload.duration,
      paused: Boolean(payload.paused),
    }
  }
})

presence.on('UpdateData', async () => {
  const { pathname, search } = document.location
  const params = new URLSearchParams(search)

  const isWatchRoute = pathname.startsWith('/watch/')
  const isAnimeRoute = pathname.startsWith('/anime/')

  const currentWatchKey = isWatchRoute
    ? `${pathname}?s=${params.get('season') ?? ''}&e=${params.get('episode') ?? ''}`
    : ''

  if (currentWatchKey !== activeWatchKey) {
    activeWatchKey = currentWatchKey
    video = null
  }

  const settings = await getSettings(presence)

  if (!isWatchRoute && settings.showBrowsing === false) {
    presence.clearActivity()
    return
  }

  if (isWatchRoute && video?.paused && settings.hideWhenPaused) {
    presence.clearActivity()
    return
  }

  const klausState = (isWatchRoute || isAnimeRoute)
    ? await readKlausState(presence)
    : null
  const locale = getLocale(klausState?.language_value)
  const t = STRINGS[locale]

  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: getLogo(settings.logoType),
  }

  if (settings.showTimestamp)
    presenceData.startTimestamp = browsingTimestamp

  if (settings.privacy) {
    presenceData.details = isWatchRoute ? t.watchingAnime : t.browsing
    presence.setActivity(presenceData)
    return
  }

  if (isWatchRoute)
    handleWatchRoute(presenceData, pathname, params, settings, klausState, video, t)
  else if (isAnimeRoute)
    handleAnimeRoute(presenceData, pathname, settings, klausState, t)
  else
    handleBrowsingRoute(presenceData, pathname, params, settings, t)

  presence.setActivity(presenceData)
})
