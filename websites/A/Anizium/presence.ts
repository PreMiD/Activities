import type { IframeVideoData } from './types.js'
import { ActivityType, StatusDisplayType } from 'premid'
import { STRINGS } from './constants.js'
import { handleBrowsingRoute } from './handlers/browsing.js'
import { handleAnimeRoute, handleWatchRoute } from './handlers/watch.js'
import {
  getLocale,
  getLogo,
  getSettings,
  isSpaLoaderActive,
  readKlausState,
} from './utils.js'

const presence = new Presence({
  clientId: '1588670195797458986',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)
const MAX_LOADER_WAIT_MS = 4000

let video: IframeVideoData | null = null
let activeWatchKey = ''
let lastRouteKey = getRouteKey()
let routeChangedAt = Date.now()
let updateInFlight = false
let updateQueued = false

function getRouteKey(): string {
  const params = new URLSearchParams(document.location.search)
  params.delete('u')
  const query = params.toString()
  return query
    ? `${document.location.pathname}?${query}`
    : document.location.pathname
}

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

async function performUpdate(): Promise<void> {
  const snapshotPathname = document.location.pathname
  const snapshotSearch = document.location.search
  const snapshotRouteKey = getRouteKey()
  const params = new URLSearchParams(snapshotSearch)

  if (snapshotRouteKey !== lastRouteKey) {
    lastRouteKey = snapshotRouteKey
    routeChangedAt = Date.now()
  }

  const isWatchRoute = snapshotPathname.startsWith('/watch/')
  const isAnimeRoute = snapshotPathname.startsWith('/anime/')

  const currentWatchKey = isWatchRoute
    ? `${snapshotPathname}?s=${params.get('season') ?? ''}&e=${params.get('episode') ?? ''}`
    : ''

  if (currentWatchKey !== activeWatchKey) {
    activeWatchKey = currentWatchKey
    video = null
  }

  const withinLoaderGrace = Date.now() - routeChangedAt < MAX_LOADER_WAIT_MS
  if (withinLoaderGrace && isSpaLoaderActive())
    return

  const settings = await getSettings(presence)
  if (getRouteKey() !== snapshotRouteKey)
    return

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

  if (getRouteKey() !== snapshotRouteKey)
    return

  const locale = getLocale(klausState?.language_value)
  const t = STRINGS[locale]

  const presenceData: PresenceData = {
    name: 'Anizium',
    type: ActivityType.Watching,
    statusDisplayType: StatusDisplayType.Name,
    largeImageKey: getLogo(settings.logoType),
  }

  if (settings.showTimestamp)
    presenceData.startTimestamp = browsingTimestamp

  if (settings.privacy) {
    presenceData.details = isWatchRoute ? t.watchingAnime : t.browsing
    await presence.setActivity(presenceData)
    return
  }

  if (isWatchRoute) {
    const ready = handleWatchRoute(presenceData, snapshotPathname, params, settings, klausState, video, t)
    if (!ready) {
      if (withinLoaderGrace)
        return

      presenceData.details = 'Anizium'
      presenceData.state = t.loading
    }
  }
  else if (isAnimeRoute) {
    const ready = handleAnimeRoute(presenceData, snapshotPathname, settings, klausState, t)
    if (!ready) {
      if (withinLoaderGrace)
        return

      presenceData.details = 'Anizium'
      presenceData.state = t.loading
    }
  }
  else {
    handleBrowsingRoute(presenceData, snapshotPathname, params, settings, t)
  }

  if (getRouteKey() !== snapshotRouteKey)
    return

  await presence.setActivity(presenceData)
}

function triggerUpdate(): void {
  if (updateInFlight) {
    updateQueued = true
    return
  }

  updateInFlight = true
  performUpdate()
    .finally(() => {
      updateInFlight = false
      if (updateQueued) {
        updateQueued = false
        triggerUpdate()
      }
    })
}

function attachNavigationObservers(): void {
  const titleEl = document.querySelector('head > title')
  if (titleEl) {
    new MutationObserver(triggerUpdate).observe(titleEl, {
      childList: true,
      characterData: true,
      subtree: true,
    })
  }

  const loaderEl = document.querySelector('.loader.simple-loader')
  if (loaderEl) {
    new MutationObserver(triggerUpdate).observe(loaderEl, {
      attributes: true,
      attributeFilter: ['style'],
    })
  }

  window.addEventListener('popstate', triggerUpdate)
}

if (document.readyState === 'loading')
  document.addEventListener('DOMContentLoaded', attachNavigationObservers, { once: true })
else
  attachNavigationObservers()

presence.on('UpdateData', triggerUpdate)
