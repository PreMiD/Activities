import { ActivityType, Assets, StatusDisplayType } from 'premid'

const presence = new Presence({
  clientId: '909637193109229599',
})

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/K/Kennyy/assets/logo.png',
}

const browsingTimestamp = Math.floor(Date.now() / 1000)

// The web player writes what is playing as data-np-* attributes on its
// now-playing bar (WEBPLAYER-TYPESCRIPT/.../nowPlayingDataset.ts).
interface NowPlaying {
  state: 'idle' | 'playing' | 'paused'
  title: string
  artist: string
  album: string
  cover: string
  duration: number
  elapsed: number
  startedAt: number | null
  stream: boolean
}

function readNowPlaying(): NowPlaying | null {
  const bar = document.querySelector<HTMLElement>('.now-playing-bar[data-np-state]')
  if (!bar)
    return null
  const data = bar.dataset
  const startedAt = Number(data.npStartedAt)
  return {
    state: (data.npState as NowPlaying['state']) ?? 'idle',
    title: data.npTitle ?? '',
    artist: data.npArtist ?? '',
    album: data.npAlbum ?? '',
    cover: data.npCover ?? '',
    duration: Number(data.npDuration) || 0,
    elapsed: Number(data.npElapsed) || 0,
    startedAt: Number.isFinite(startedAt) && startedAt > 0
      ? startedAt
      : null,
    stream: data.npStream === 'true',
  }
}

const displayTypes = [StatusDisplayType.Name, StatusDisplayType.Details, StatusDisplayType.State]

presence.on('UpdateData', async () => {
  const [showBrowsing, hidePaused, showTimestamps, showCover, displayType] = await Promise.all([
    presence.getSetting<boolean>('browse'),
    presence.getSetting<boolean>('hidePaused'),
    presence.getSetting<boolean>('timestamp'),
    presence.getSetting<boolean>('cover'),
    presence.getSetting<number>('displayType'),
  ])
  const strings = await presence.getStrings({
    play: 'general.playing',
    pause: 'general.paused',
    browse: 'general.browsing',
    search: 'general.searchSomething',
  })

  const nowPlaying = readNowPlaying()
  const isPlaying = nowPlaying !== null && nowPlaying.state !== 'idle' && nowPlaying.title !== ''

  if (isPlaying) {
    if (nowPlaying.state === 'paused' && hidePaused) {
      presence.clearActivity()
      return
    }

    const presenceData: PresenceData = {
      type: ActivityType.Listening,
      largeImageKey: showCover && nowPlaying.cover
        ? nowPlaying.cover
        : ActivityAssets.Logo,
      details: nowPlaying.title,
      statusDisplayType: displayTypes[displayType] ?? StatusDisplayType.Name,
    }
    if (nowPlaying.artist)
      presenceData.state = nowPlaying.artist
    if (nowPlaying.album)
      presenceData.largeImageText = nowPlaying.album

    if (nowPlaying.state === 'paused') {
      presenceData.smallImageKey = Assets.Pause
      presenceData.smallImageText = strings.pause
    }
    else {
      presenceData.smallImageKey = nowPlaying.stream ? Assets.Live : Assets.Play
      presenceData.smallImageText = strings.play
      if (showTimestamps && nowPlaying.startedAt !== null && nowPlaying.duration > 0 && !nowPlaying.stream) {
        presenceData.startTimestamp = Math.floor(nowPlaying.startedAt / 1000)
        presenceData.endTimestamp = presenceData.startTimestamp + nowPlaying.duration
      }
    }

    presence.setActivity(presenceData)
    return
  }

  if (!showBrowsing) {
    presence.clearActivity()
    return
  }

  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    largeImageKey: ActivityAssets.Logo,
    details: strings.browse,
  }
  if (showTimestamps)
    presenceData.startTimestamp = browsingTimestamp
  // Only the web player has a search page; the main site just shows Browsing.
  if (document.location.hostname.startsWith('player.') && document.location.pathname.startsWith('/search')) {
    presenceData.details = strings.search
    presenceData.smallImageKey = Assets.Search
  }

  presence.setActivity(presenceData)
})
