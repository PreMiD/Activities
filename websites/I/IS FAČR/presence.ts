import { ActivityType, Assets } from 'premid'
import { matchActivity, pageStart } from './match.js'
import { sectionActivity } from './sections.js'

const presence = new Presence({
  clientId: '1588320872442237001',
})

// Keep one start time for this page, even when the maintenance estimate changes.
const openedAt = typeof performance === 'undefined'
  ? Date.now()
  : performance.timeOrigin || Date.now()
const startTimestamp = document.location.origin === 'https://is.fotbal.cz'
  ? pageStart(Math.floor(openedAt / 1000))
  : Math.floor(openedAt / 1000)
const dateFormat = new Intl.DateTimeFormat('cs-CZ', {
  timeZone: 'Europe/Prague',
  day: 'numeric',
  month: 'numeric',
})
const timeFormat = new Intl.DateTimeFormat('cs-CZ', {
  timeZone: 'Europe/Prague',
  hour: '2-digit',
  minute: '2-digit',
})

function outage(): PresenceData {
  const data: PresenceData = {
    details: 'Čeká na konec odstávky',
    smallImageKey: Assets.Pause,
    smallImageText: 'Odstávka aplikace',
  }

  // Match the end label rather than guessing from the order of the times.
  const label = Array.from(document.querySelectorAll('main dl.period dt'))
    .find(item => item.textContent?.trim() === 'Do')
  const end = label?.nextElementSibling?.querySelector('time')?.dateTime
  if (end && /(?:Z|[+-]\d{2}:\d{2})$/u.test(end)) {
    const until = Date.parse(end)
    if (until > Date.now()) {
      data.state = `Odhadovaný konec ${dateFormat.format(until)} v ${timeFormat.format(until)}`
    }
  }

  return data
}

presence.on('UpdateData', () => {
  if (document.location.origin !== 'https://is.fotbal.cz') {
    presence.clearActivity()
    return
  }
  const path = document.location.pathname.toLowerCase().replace(/\/$/u, '') || '/'
  const heading = document.querySelector('main .notice h1')?.textContent?.trim()
  const activity: Pick<PresenceData, 'details' | 'state' | 'smallImageKey' | 'smallImageText'> = heading === 'Odstávka aplikace' || path === '/maintenance'
    ? outage()
    : matchActivity(path) ?? sectionActivity(path)
  presence.setActivity({
    type: ActivityType.Watching,
    startTimestamp,
    largeImageKey: 'https://i.imgur.com/69aL0bU.png',
    largeImageText: 'Informační systém FAČR',
    ...activity,
  })
})
