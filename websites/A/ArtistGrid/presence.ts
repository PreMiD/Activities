import { ActivityType, Assets, getTimestamps, timestampFromFormat } from 'premid'

const presence = new Presence({
  clientId: '1584453323149549630',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)
const logo = 'https://cdn.rcd.gg/PreMiD/websites/A/ArtistGrid/assets/logo.png'

presence.on('UpdateData', async () => {
  const { metadata, playbackState } = navigator.mediaSession

  // ArtistGrid sets mediaSession whenever a track is loaded in its player
  if (metadata?.title && playbackState !== 'none') {
    const playing = playbackState === 'playing'
    const presenceData: PresenceData = {
      type: ActivityType.Listening,
      details: metadata.title,
      state: metadata.artist || 'Unknown Artist',
      largeImageKey: metadata.artwork[0]?.src || logo,
      smallImageKey: playing ? Assets.Play : Assets.Pause,
      smallImageText: playing ? 'Playing' : 'Paused',
    }

    if (metadata.album)
      presenceData.largeImageText = metadata.album

    // The <audio> element isn't in the DOM, so read the player bar's clock
    const [current, duration] = [
      ...document.querySelectorAll('span.tabular-nums.w-8'),
    ]
      .map(el => timestampFromFormat(el.textContent?.trim() ?? ''))

    if (playing && duration) {
      [presenceData.startTimestamp, presenceData.endTimestamp]
        = getTimestamps(current ?? 0, duration)
    }

    return presence.setActivity(presenceData)
  }

  // The tracker page shows the artist's name as its heading
  const artist = document
    .querySelector('header h1.tracking-tight')
    ?.textContent
    ?.replace(/\s*tracker$/i, '')
    .trim()

  let details = 'Viewing a tracker'
  if (document.location.pathname === '/')
    details = 'Browsing artists'
  else if (artist && artist !== 'Loading tracker' && artist !== 'Unknown Artist')
    details = `Viewing ${artist} Tracker`

  presence.setActivity({
    largeImageKey: logo,
    details,
    startTimestamp: browsingTimestamp,
  })
})
