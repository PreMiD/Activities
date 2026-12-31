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

// The review page's progress bar. Pages visited before can stay in the document, hidden, so only
// a bar that is on screen counts. Its value is the cards done, so the card on screen is one more.
function readReview() {
  const bar = Array.from(
    document.querySelectorAll<HTMLElement>('[data-slot="progress-bar"]'),
  ).find(element => element.getClientRects().length > 0)
  const done = Number(bar?.getAttribute('aria-valuenow'))
  const total = Number(bar?.getAttribute('aria-valuemax'))
  return total > 0
    ? {
        card: Math.min(done + 1, total),
        total,
      }
    : null
}

// What the open page is for. Never names decks, notes, rooms, exams or people.
function getPageDetails(path: string): string {
  const [section, page] = path.split('/').filter(Boolean)
  switch (section) {
    case 'flashcards':
      return page === 'review'
        ? 'Reviewing flashcards'
        : 'Browsing flashcards'
    case 'notes':
      return 'Writing notes'
    case 'rooms':
      return !page || ['browse', 'friends', 'join'].includes(page)
        ? 'Browsing study rooms'
        : 'In a study room'
    case 'schedule':
      return 'Planning the week'
    case 'summary':
      return 'Looking back at the day'
    case 'leaderboard':
      return 'Checking the leaderboard'
    case 'exam-countdown':
      return 'Counting down to an exam'
    default:
      return 'Planning the day'
  }
}

presence.on('UpdateData', async () => {
  const [showSubject, showTimeLeft, showCardProgress] = await Promise.all([
    presence.getSetting<boolean>('showSubject'),
    presence.getSetting<boolean>('showTimeLeft'),
    presence.getSetting<boolean>('showCardProgress'),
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
    const { pathname } = document.location
    presenceData.details = getPageDetails(pathname)

    const review = showCardProgress && pathname.startsWith('/flashcards/review')
      ? readReview()
      : null
    if (review)
      presenceData.state = `${review.card} of ${review.total} cards`
  }

  presence.setActivity(presenceData)
})
