import { ActivityType, Assets } from 'premid'

const presence = new Presence({
  clientId: '1577255782804758579',
})

const STORAGE_KEY = 'PMD_knightbrowser_start'

// Persist the start time per tab so page navigations and reloads keep the timer running
// until the tab is closed and reopened.
const browsingTimestamp = (() => {
  const now = Math.floor(Date.now() / 1000)
  try {
    const saved = Number(sessionStorage.getItem(STORAGE_KEY))
    if (Number.isFinite(saved) && saved > 0 && saved <= now) {
      return saved
    }
    sessionStorage.setItem(STORAGE_KEY, String(now))
  }
  catch {
    // Ignore storage access errors in restricted contexts.
  }
  return now
})()

enum ActivityAssets {
  Logo = 'https://cdn.phototourl.com/anon/2026-12-01-6d1cbf40-c6c4-4c6d-9048-5b3845ff2156.png',
}

presence.on('UpdateData', async () => {
  const showTimestamp = await presence.getSetting<boolean>('timestamp')
  const { hostname, pathname } = document.location

  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: ActivityAssets.Logo,
  }

  if (showTimestamp) {
    presenceData.startTimestamp = browsingTimestamp
  }

  if (hostname === 'knight-dashboard.vercel.app' || hostname === 'dashboard.knightbrowser.app') {
    presenceData.details = 'Managing Parent Dashboard'
  }
  else if (pathname === '/') {
    presenceData.details = 'Viewing KnightBrowser'
  }
  else if (pathname === '/download' || pathname.startsWith('/download/')) {
    presenceData.details = 'Viewing download page'
    presenceData.smallImageKey = Assets.Downloading
    presenceData.smallImageText = 'Download'
  }
  else {
    presenceData.details = 'Browsing KnightBrowser'
  }

  if (presenceData.details) {
    presence.setActivity(presenceData)
  }
  else {
    presence.clearActivity()
  }
})
