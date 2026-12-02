import { ActivityType, Assets, getTimestamps, StatusDisplayType } from 'premid'

// Discord Application Client ID from https://discord.com/developers/applications
const presence = new Presence({
  clientId: '1533883303810302082',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

let cachedTrackKey = ''
let cachedStartTimestamp = 0
let cachedEndTimestamp = 0

enum ActivityAssets {
  Logo = 'https://ik.imagekit.io/xcd12nkc1/tr:w-512,h-512/cropped_circle_image.png',
}

presence.on('UpdateData', async () => {
  const [showButtons, displayType] = await Promise.all([
    presence.getSetting<boolean>('buttons'),
    presence.getSetting<number>('displayType'),
  ])

  const ds = document.documentElement.dataset
  const trackId = ds.gixplayTrackId
  const title = ds.gixplayTitle
  const artist = ds.gixplayArtist
  const thumbnail = ds.gixplayThumbnail
  const isPlaying = ds.gixplayPlaying === '1'
  const progress = Number(ds.gixplayProgress || 0)
  const duration = Number(ds.gixplayDuration || 0)

  if (title) {
    const statusDisplayMap = [
      StatusDisplayType.Name,
      StatusDisplayType.State,
      StatusDisplayType.Details,
    ]

    const presenceData: PresenceData = {
      type: ActivityType.Listening,
      statusDisplayType: statusDisplayMap[displayType] ?? StatusDisplayType.Name,
      details: title,
      state: artist || 'Gixplay',
      largeImageKey: ds.gixplayCustomGif || thumbnail || ActivityAssets.Logo,
      smallImageKey: isPlaying ? Assets.Play : Assets.Pause,
      smallImageText: isPlaying ? 'Playing' : 'Paused',
    }

    if (isPlaying && duration > 0) {
      const trackKey = `${trackId || title}|${duration}|${isPlaying}`
      const nowSec = Math.floor(Date.now() / 1000)
      const expectedProgress = nowSec - cachedStartTimestamp
      if (trackKey !== cachedTrackKey || Math.abs(expectedProgress - progress) > 3) {
        const [startTimestamp, endTimestamp] = getTimestamps(progress, duration)
        cachedTrackKey = trackKey
        cachedStartTimestamp = startTimestamp
        cachedEndTimestamp = endTimestamp
      }
      presenceData.startTimestamp = cachedStartTimestamp
      presenceData.endTimestamp = cachedEndTimestamp
    }
    else {
      cachedTrackKey = ''
    }

    if (showButtons) {
      const listenUrl = trackId
        ? `https://gixplay.glixar.com/?autosearch=${encodeURIComponent(trackId)}`
        : document.location.href
      presenceData.buttons = [
        {
          label: 'Listen on Gixplay',
          url: listenUrl,
        },
        {
          label: 'Open Gixplay',
          url: 'https://gixplay.glixar.com/',
        },
      ]
    }

    presence.setActivity(presenceData)
    return
  }

  // Fallback when browsing without an active track
  const { pathname } = document.location
  let browsingDetails = 'Browsing Gixplay'
  if (pathname.includes('/search'))
    browsingDetails = 'Searching for music'
  else if (pathname.includes('/playlists'))
    browsingDetails = 'Browsing playlists'
  else if (pathname.includes('/analytics'))
    browsingDetails = 'Viewing listening analytics'
  else if (pathname.includes('/settings'))
    browsingDetails = 'Configuring settings'

  const browsingData: PresenceData = {
    type: ActivityType.Listening,
    details: browsingDetails,
    largeImageKey: ActivityAssets.Logo,
    largeImageText: 'Gixplay • Web & Android Music Player',
    startTimestamp: browsingTimestamp,
  }

  presence.setActivity(browsingData)
})
