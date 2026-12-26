import { ActivityType, timestampFromFormat } from 'premid'

const presence = new Presence({
  clientId: '1586329907653378191',
})

const strings = presence.getStrings({ browsing: 'general.browsing' })
const sessionLabels = new Map([
  ['pomodoro', 'Focusing'],
  ['shortBreak', 'Taking a short break'],
  ['longBreak', 'Taking a long break'],
])

// Replace with the uploaded Imgur URL before submitting the Activity.
const logo = 'https://media.beehiiv.com/cdn-cgi/image/width=512,height=512,format=png,fit=scale-down,onerror=redirect/uploads/publication/logo/3626c338-dadd-485c-bf7f-b20947069021/Flocus_Avatar_Gradient_MASTER.jpg'

let browsingTimestamp = Math.floor(Date.now() / 1000)

let wasOnFocusPage = false
let previousSession = ''
let previousRemaining = -1
let timerEnd = 0

presence.on('UpdateData', async () => {
  const [showTimestamps, showBrowsing, translations] = await Promise.all([
    presence.getSetting<boolean>('timestamps'),
    presence.getSetting<boolean>('browsing'),
    strings,
  ])
  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: logo,
    details: translations.browsing,
    state: 'Flocus',
  }

  const path = document.location.pathname.replace(/\/$/, '') || '/'
  const isFocus = document.location.hostname === 'app.flocus.com' && path === '/focus'
  if (wasOnFocusPage && !isFocus)
    browsingTimestamp = Math.floor(Date.now() / 1000)
  wasOnFocusPage = isFocus

  const timer = isFocus
    ? document.querySelector('#pomodoro-container')
    : null
  const session = timer?.getAttribute('data-timer-type') ?? ''
  const sessionLabel = sessionLabels.get(session)
  const timerMode = timer?.getAttribute('data-mode')
  const clock = timer?.querySelector('.text-clock')
  const button = timer?.querySelector('.pomodoro-start')
  const timerText = clock?.textContent?.trim() ?? ''
  // Accept M:SS and H:MM:SS, including custom sessions over 59 minutes.
  const validFormat = /^(?:\d{1,3}:[0-5]\d|\d{1,2}:[0-5]\d:[0-5]\d)$/.test(timerText)
  const parts = timerText.split(':')
  const minutes = Number(parts[0])
  const normalizedTime = parts.length === 2 && minutes >= 60
    ? `${Math.floor(minutes / 60)}:${minutes % 60}:${parts[1]}`
    : timerText
  const remainingSeconds = validFormat
    ? timestampFromFormat(normalizedTime)
    : -1

  const buttonLabel = button?.getAttribute('aria-label')
  const knownButtonState
    = buttonLabel === 'Start timer' || buttonLabel === 'Pause timer'

  if (
    timerMode === 'pomodoro'
    && sessionLabel
    && validFormat
    && knownButtonState
  ) {
    const isRunning = buttonLabel === 'Pause timer'

    presenceData.details = sessionLabel

    if (isRunning && remainingSeconds > 0) {
      const now = Math.floor(Date.now() / 1000)
      const estimatedEnd = now + remainingSeconds

      // Keep the deadline stable unless the timer meaningfully changes.
      if (
        session !== previousSession
        || timerEnd === 0
        || (remainingSeconds !== previousRemaining && Math.abs(estimatedEnd - timerEnd) > 2)
      ) {
        timerEnd = estimatedEnd
      }

      presenceData.state = 'Timer running'
      // A stale clock must not continually push the deadline into the future.
      if (showTimestamps && timerEnd > now)
        presenceData.endTimestamp = timerEnd
    }
    else {
      timerEnd = 0
      presenceData.state = remainingSeconds === 0
        ? 'Timer complete'
        : `Timer stopped · ${timerText} remaining`
    }

    previousSession = session
    previousRemaining = remainingSeconds
  }
  else {
    timerEnd = 0
    previousSession = ''
    previousRemaining = -1

    if (isFocus) {
      // Unknown modes, clocks and button states cannot supply a safe deadline.
      presenceData.details = 'Using the focus timer'
      delete presenceData.state
    }
    else {
      if (!showBrowsing) {
        presence.clearActivity()
        return
      }
      if (showTimestamps)
        presenceData.startTimestamp = browsingTimestamp
    }
  }

  presence.setActivity(presenceData)
})
