import type { PageInfo } from './functions/pages.js'
import { ActivityType, getTimestamps } from 'premid'
import { parseClock } from './functions/dom.js'
import { getPage } from './functions/pages.js'

const presence = new Presence({
  clientId: '1587223588380086635',
})

enum ActivityAssets {
  Logo = 'https://openfret.com/icon-512.png',
}

//* OpenFret caps sessions at 8 hours, anything above is a forgotten timer.
const MAX_SESSION_SECONDS = 8 * 60 * 60

//* Seconds a computed timestamp may drift before it counts as a real change
//* (seeking, looping) instead of rounding noise.
const MAX_DRIFT = 2

const browsingTimestamp = Math.floor(Date.now() / 1000)

let sessionTimestamp: number | undefined
let playbackTimestamps: [number, number] | undefined

//* The header shows a running practice session on every page.
function getStartTimestamp(): number {
  const clock = document
    .querySelector('button[aria-label^="Active practice session"]')
    ?.getAttribute('aria-label')
    ?.match(/\d+(?::\d+)+/)?.[0]
  const seconds = clock
    ? parseClock(clock)
    : 0

  if (!seconds || seconds > MAX_SESSION_SECONDS) {
    sessionTimestamp = undefined
    return browsingTimestamp
  }

  const start = Math.floor(Date.now() / 1000) - seconds
  if (sessionTimestamp === undefined || Math.abs(start - sessionTimestamp) > MAX_DRIFT)
    sessionTimestamp = start

  return sessionTimestamp
}

function getPlaybackTimestamps({ currentTime, duration }: NonNullable<PageInfo['playback']>): [number, number] {
  const timestamps = getTimestamps(Math.floor(currentTime), Math.floor(duration))

  if (!playbackTimestamps || timestamps.some((value, index) => Math.abs(value - playbackTimestamps![index]!) > MAX_DRIFT))
    playbackTimestamps = timestamps

  return playbackTimestamps
}

presence.on('UpdateData', async () => {
  const [privacy, live, showAccount, showTimestamp, showButtons] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('liveDetails'),
    presence.getSetting<boolean>('showAccount'),
    presence.getSetting<boolean>('timestamp'),
    presence.getSetting<boolean>('buttons'),
  ])

  if (privacy) {
    const presenceData: PresenceData = {
      details: 'Practicing guitar',
      largeImageKey: ActivityAssets.Logo,
    }

    if (showTimestamp)
      presenceData.startTimestamp = browsingTimestamp

    await presence.setActivity(presenceData)
    return
  }

  const page = getPage(live)
  const presenceData = {
    type: page.type ?? ActivityType.Playing,
    details: page.details,
    largeImageKey: page.largeImageKey ?? ActivityAssets.Logo,
  } as PresenceData

  if (page.state)
    presenceData.state = page.state

  if (page.smallImageKey) {
    presenceData.smallImageKey = page.smallImageKey
    presenceData.smallImageText = page.smallImageText ?? page.details
  }

  if (showAccount) {
    const avatar = document.querySelector<HTMLImageElement>('button[aria-label^="Account menu"] img')
    if (avatar) {
      presenceData.smallImageKey = avatar.src
      presenceData.smallImageText = avatar.alt
    }
  }

  if (showTimestamp) {
    if (page.playback)
      [presenceData.startTimestamp, presenceData.endTimestamp] = getPlaybackTimestamps(page.playback)
    else if (page.type !== ActivityType.Listening)
      presenceData.startTimestamp = getStartTimestamp()
  }

  if (showButtons && page.button) {
    presenceData.buttons = [
      {
        label: page.button,
        url: `${document.location.origin}${document.location.pathname}`,
      },
    ]
  }

  await presence.setActivity(presenceData)
})
