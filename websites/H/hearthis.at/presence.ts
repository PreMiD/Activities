import { ActivityType, Assets, getTimestamps, timestampFromFormat } from 'premid'

const presence = new Presence({
  clientId: '1586476106544840819',
})

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/H/hearthis.at/assets/logo.png',
}

const browsingTimestamp = Math.floor(Date.now() / 1000)
const strings = presence.getStrings({
  play: 'general.playing',
  pause: 'general.paused',
  live: 'general.live',
  browsing: 'general.browsing',
})

presence.on('UpdateData', async () => {
  const [showBrowsing, hidePaused, showTimestamps, showCover, showButtons, { play, pause, live, browsing }]
    = await Promise.all([
      presence.getSetting<boolean>('browsing'),
      presence.getSetting<boolean>('hidePaused'),
      presence.getSetting<boolean>('timestamps'),
      presence.getSetting<boolean>('cover'),
      presence.getSetting<boolean>('buttons'),
      strings,
    ])

  // The sound in the player keeps its list item while the user opens other pages
  const sound = document.querySelector<HTMLElement>('li.sm2_playing[data-detail], li.sm2_paused[data-detail]')
  const metadata = navigator.mediaSession?.metadata
  const isPaused = !!sound?.classList.contains('sm2_paused')

  if (isPaused && hidePaused)
    return presence.clearActivity()

  if (!sound || !metadata?.title) {
    if (!showBrowsing)
      return presence.clearActivity()
    return presence.setActivity({
      details: browsing,
      largeImageKey: ActivityAssets.Logo,
      startTimestamp: showTimestamps ? browsingTimestamp : undefined,
    })
  }

  const path = sound.dataset.detail ?? ''
  const isLive = sound.dataset.kind !== 'audio'
  const isVideo = sound.dataset.kind === 'live-video'
  // A private sound carries a lock, its shared link a third part with the secret. Without a path there is no telling
  const isPrivate = !path || !!sound.querySelector('.fa-lock') || path.split('/').filter(Boolean).length > 2

  if (isPrivate)
    return presence.clearActivity()

  // In a mix with a tracklist this is the song playing right now, the album is the mix
  const presenceData: PresenceData = {
    type: isVideo ? ActivityType.Watching : ActivityType.Listening,
    details: metadata.title,
    state: metadata.artist,
    largeImageKey: (showCover && metadata.artwork.at(-1)?.src) || ActivityAssets.Logo,
    smallImageKey: isPaused
      ? Assets.Pause
      : isLive ? Assets.Live : Assets.Play,
    smallImageText: isPaused
      ? pause
      : isLive ? live : play,
  }

  if (metadata.album && metadata.album !== 'hearthis.at')
    presenceData.largeImageText = metadata.album

  // The player shows "10:06 / 1:00:46"
  const [position, duration] = sound.querySelector('[data-player-time]')?.textContent?.split('/') ?? []
  if (showTimestamps && !isPaused && !isLive && position && duration) {
    [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestamps(
      timestampFromFormat(position.trim()),
      timestampFromFormat(duration.trim()),
    )
  }

  if (showButtons) {
    presenceData.buttons = [
      {
        label: isVideo
          ? 'Watch Livestream'
          : 'Listen on hearthis.at',
        url: new URL(path, document.location.origin).href,
      },
    ]
  }

  presence.setActivity(presenceData)
})
