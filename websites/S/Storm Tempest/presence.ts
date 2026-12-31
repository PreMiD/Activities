import type { Options, Playback } from './config/types.js'
import { buildFallbackActivity, buildPageActivity, getPageState } from './pages/browsing.js'
import { buildCodestoActivity, getCodestoState, isCodestoWorkspace } from './pages/codesto.js'
import { buildPomodoroActivity, getPomodoroState } from './pages/pomodoro.js'
import { buildReadActivity, getReadState, parseReadPath } from './pages/reader.js'
import { buildRoomActivity, getRoomState, isRoomPage } from './pages/rooms.js'
import { buildSectionActivity, getSectionState } from './pages/section.js'
import { buildWatchActivity, getChannelLogo, getWatchState, isWatchPage } from './pages/watch.js'
import { applyOptions } from './util/activity.js'
import { safely } from './util/dom.js'
import { fetchCover, fetchTitleCover } from './util/images.js'
import { setIframePlayback } from './util/playback.js'
import { resetBrowsingTimestamp, resetChannelTimestamp } from './util/session.js'

const presence = new Presence({
  clientId: '1233213267053248633',
})

/** Stores the playback state sent by the embedded player. */
presence.on('iFrameData', (data: Playback) => {
  setIframePlayback(data)
})

/** Reads a boolean setting, using `fallback` when it is missing. */
async function readSetting(id: string, fallback: boolean): Promise<boolean> {
  return presence.getSetting<boolean>(id).catch(() => fallback)
}

/** Reads the privacy and display settings. */
async function readSettings(): Promise<{ privacy: boolean, options: Options }> {
  return {
    privacy: await readSetting('privacy', false),
    options: {
      buttons: await readSetting('showButtons', true),
      cover: await readSetting('showCover', true),
      time: await readSetting('showTime', true),
      details: await readSetting('showDetails', false),
    },
  }
}

/** Picks the page's activity, fetching a missing cover only when `covers` is true, and returns how to build it with the current settings. */
async function pickActivity(covers: boolean): Promise<{ build: (privacy: boolean, details: boolean) => PresenceData, watching: boolean }> {
  if (isCodestoWorkspace()) {
    const code = safely(getCodestoState)

    if (code) {
      return {
        build: (privacy, details) => buildCodestoActivity(code, privacy, details),
        watching: false,
      }
    }
  }

  if (isRoomPage()) {
    const room = safely(getRoomState)

    if (room) {
      resetChannelTimestamp()

      if (covers && !room.image && room.titleHref) {
        room.image = await fetchCover(room.titleHref)
      }

      return {
        build: (privacy, details) => buildRoomActivity(room, privacy, details),
        watching: room.joined,
      }
    }
  }

  const readPath = safely(parseReadPath)
  const read = readPath
    ? safely(() => getReadState(readPath))
    : undefined

  if (read) {
    if (covers) {
      read.image ??= await fetchTitleCover()
    }

    return {
      build: privacy => buildReadActivity(read, privacy),
      watching: false,
    }
  }

  const pomodoro = safely(getPomodoroState)

  if (pomodoro) {
    return {
      build: privacy => buildPomodoroActivity(pomodoro, privacy),
      watching: false,
    }
  }

  const section = safely(getSectionState)

  if (section) {
    resetChannelTimestamp()

    return {
      build: privacy => buildSectionActivity(section, privacy),
      watching: true,
    }
  }

  const watch = safely(isWatchPage)
    ? safely(getWatchState)
    : undefined

  if (watch) {
    if (document.location.pathname.startsWith('/tvsto/')) {
      if (covers) {
        watch.image = await getChannelLogo() ?? watch.image
      }
    }
    else {
      resetChannelTimestamp()
    }

    if (covers) {
      watch.image ??= await fetchTitleCover()
    }

    return {
      build: privacy => buildWatchActivity(watch, privacy),
      watching: true,
    }
  }

  const page = safely(getPageState)

  return {
    build: (privacy, details) => page
      ? buildPageActivity(page, privacy, details)
      : buildFallbackActivity(),
    watching: false,
  }
}

let wasWatching = false
let wasLiveChannel = false

/** Starts fresh browsing/channel timers when leaving their respective activity types. */
function trackWatching(watching: boolean, liveChannel: boolean): void {
  if (wasWatching && !watching) {
    resetBrowsingTimestamp()
  }
  if (wasLiveChannel && !liveChannel) {
    resetChannelTimestamp()
  }

  wasWatching = watching
  wasLiveChannel = liveChannel
}

/** Updates the presence with coding, reading, watching, tool, game or browsing activity on every refresh. */
presence.on('UpdateData', async () => {
  const href = document.location.href
  const before = await readSettings()
  const { build, watching } = await pickActivity(
    !before.privacy && before.options.cover,
  )
  const { privacy, options } = await readSettings()

  if (document.location.href !== href) {
    return
  }

  trackWatching(watching, document.location.pathname.startsWith('/tvsto/'))

  const data = applyOptions(
    safely(() => build(privacy, options.details)) ?? buildFallbackActivity(),
    options,
  )

  presence.setActivity(data)
})
