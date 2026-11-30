import { ActivityType, Assets, StatusDisplayType } from 'premid'

const presence = new Presence({
  clientId: '1462687200394215597',
})

enum ActivityAssets {
  Logo = 'https://i.imgur.com/q4HI1UF.png',
}

const browsingTimestamp = Math.floor(Date.now() / 1000)

async function getStrings() {
  return presence.getStrings({
    play: 'general.playing',
    pause: 'general.paused',
    browse: 'general.browsing',
    viewHome: 'general.viewHome',
    search: 'general.search',
    searchFor: 'general.searchFor',
    searchSomething: 'general.searchSomething',
    viewPlaylist: 'general.viewPlaylist',
    viewAccount: 'general.viewAccount',
    viewPage: 'general.viewPage',
    buttonViewPage: 'general.buttonViewPage',
  })
}
let strings: Awaited<ReturnType<typeof getStrings>> | null = null
let oldLang: string | null = null

/**
 * Zonevra publishes what is playing in a hidden element (#zv-now-playing) made for integrations like this one,
 * so the activity does not depend on the player's layout.
 */
function nowPlaying() {
  const data = document.querySelector<HTMLElement>('#zv-now-playing')?.dataset
  if (!data || !data.title || data.state === 'idle')
    return null
  return {
    playing: data.state === 'playing',
    title: data.title,
    artist: data.artist,
    album: data.album,
    source: data.source,
    cover: data.cover,
    url: data.url,
    start: Number(data.start) || 0,
    end: Number(data.end) || 0,
    explicit: data.explicit === '1',
    jam: data.jam,
  }
}

function pageTitle() {
  return document.querySelector<HTMLElement>('#zv-now-playing')?.dataset.pageTitle
}

presence.on('UpdateData', async () => {
  const [lang, showBrowsing, hidePaused, showTimestamps, showCover, showButtons, jamButton, showSearch, displayType] = await Promise.all([
    presence.getSetting<string>('lang').catch(() => 'en'),
    presence.getSetting<boolean>('browse'),
    presence.getSetting<boolean>('hidePaused'),
    presence.getSetting<boolean>('timestamp'),
    presence.getSetting<boolean>('cover'),
    presence.getSetting<boolean>('buttons'),
    presence.getSetting<boolean>('jamButton'),
    presence.getSetting<boolean>('search'),
    presence.getSetting<number>('displayType'),
  ])
  if (!strings || oldLang !== lang) {
    oldLang = lang
    strings = await getStrings()
  }

  const track = nowPlaying()

  // â”€â”€ A song is loaded â”€â”€
  if (track && (track.playing || !hidePaused)) {
    const presenceData: PresenceData = {
      type: ActivityType.Listening,
      largeImageKey: ActivityAssets.Logo,
    }
    presenceData.details = track.title
    presenceData.state = track.artist || track.source
    // Explicit songs never show their cover
    presenceData.largeImageKey = showCover && track.cover && !track.explicit
      ? track.cover
      : ActivityAssets.Logo
    presenceData.largeImageText = track.album || track.source || 'Zonevra'
    presenceData.smallImageKey = track.playing ? Assets.Play : Assets.Pause
    presenceData.smallImageText = track.playing ? strings.play : strings.pause
    switch (displayType) {
      case 1:
        presenceData.statusDisplayType = StatusDisplayType.State
        break
      case 2:
        presenceData.statusDisplayType = StatusDisplayType.Details
        break
    }
    if (track.playing && showTimestamps && track.start) {
      presenceData.startTimestamp = Math.floor(track.start / 1000)
      if (track.end > track.start)
        presenceData.endTimestamp = Math.floor(track.end / 1000)
    }
    if (showButtons && track.url) {
      presenceData.buttons = [
        { label: 'Listen on Zonevra', url: track.url },
      ]
      if (jamButton && track.jam)
        presenceData.buttons.push({ label: 'Join the Jam', url: `https://zonevra.com/jam/${track.jam}` })
    }
    return presence.setActivity(presenceData)
  }

  if (!showBrowsing)
    return presence.clearActivity()

  // â”€â”€ Browsing â”€â”€
  const { pathname, search } = document.location
  const title = pageTitle()
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
    smallImageKey: Assets.Reading,
    smallImageText: strings.browse,
  }

  if (pathname === '/') {
    presenceData.details = strings.viewHome
  }
  else if (pathname.startsWith('/buscar')) {
    const query = new URLSearchParams(search).get('q')
    presenceData.smallImageKey = Assets.Search
    if (query && showSearch) {
      presenceData.details = strings.searchFor
      presenceData.state = query
    }
    else {
      presenceData.details = strings.searchSomething
    }
  }
  else if (pathname.startsWith('/playlist/')) {
    presenceData.details = strings.viewPlaylist
    presenceData.state = title
    if (showButtons) {
      presenceData.buttons = [
        { label: 'View Playlist', url: document.location.href },
      ]
    }
  }
  else if (pathname.startsWith('/u/')) {
    presenceData.details = strings.viewAccount
    presenceData.state = title
    if (showButtons) {
      presenceData.buttons = [
        { label: 'View Profile', url: document.location.href },
      ]
    }
  }
  else if (pathname.startsWith('/cancion/')) {
    presenceData.details = 'Viewing a song'
    presenceData.state = title
    if (showButtons) {
      presenceData.buttons = [
        { label: strings.buttonViewPage, url: document.location.href },
      ]
    }
  }
  else if (pathname.startsWith('/jam')) {
    presenceData.details = 'In a jam'
  }
  else if (pathname.startsWith('/genero/')) {
    presenceData.details = 'Browsing a genre'
    presenceData.state = title
  }
  else if (pathname.startsWith('/biblioteca')) {
    presenceData.details = 'Viewing their library'
  }
  else if (pathname.startsWith('/mensajes')) {
    // Messages are private: never show who or what
    presenceData.details = 'Reading messages'
  }
  else if (pathname.startsWith('/subir')) {
    presenceData.details = 'Uploading a song'
    presenceData.smallImageKey = Assets.Uploading
  }
  else {
    presenceData.details = strings.viewPage
    presenceData.state = title
  }

  if (presenceData.details)
    presence.setActivity(presenceData)
  else presence.clearActivity()
})
