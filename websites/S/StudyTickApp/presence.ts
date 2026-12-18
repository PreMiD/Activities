const presence = new Presence({
  clientId: '1583435719089590306',
})

const LOGO = 'https://studytickapp.com/icons/icon-512.png'
const SITE = 'https://studytickapp.com/'

// StudyTickApp mirrors its timer into one hidden element on every signed-in screen:
// <div hidden data-studytick-presence data-phase data-status data-ends-at data-subject data-room>
// phase: ready | focus | break | finished, status: idle | running | paused,
// ends-at: epoch ms when the phase ends (empty unless running), room: present during a room focus.
function readTimer() {
  const mirror = document.querySelector<HTMLElement>('[data-studytick-presence]')
  return {
    phase: mirror?.dataset.phase,
    status: mirror?.dataset.status,
    endsAt: Number(mirror?.dataset.endsAt),
    subject: mirror?.dataset.subject?.trim(),
    room: mirror?.hasAttribute('data-room') ?? false,
  }
}

presence.on('UpdateData', async () => {
  const [showSubject, showTimeLeft] = await Promise.all([
    presence.getSetting<boolean>('showSubject'),
    presence.getSetting<boolean>('showTimeLeft'),
  ])
  const { phase, status, endsAt, subject, room } = readTimer()
  const presenceData: PresenceData = {
    largeImageKey: LOGO,
    // The status line opens StudyTickApp, where a friend can start studying too.
    detailsUrl: SITE,
  }

  if (phase === 'focus' || phase === 'break') {
    if (phase === 'break')
      presenceData.details = 'On a break'
    else if (status === 'paused')
      presenceData.details = 'Focus paused'
    else if (showSubject && subject)
      presenceData.details = `Focusing on ${subject}`
    else
      presenceData.details = 'Focusing'

    if (room)
      presenceData.details += ' in a study room'

    if (showTimeLeft && status === 'running' && endsAt > Date.now())
      presenceData.endTimestamp = Math.round(endsAt / 1000)
  }
  else {
    presenceData.details = 'Planning the day'
  }

  presence.setActivity(presenceData)
})
