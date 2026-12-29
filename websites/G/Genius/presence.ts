import { Assets, getTimestampsFromMedia } from 'premid'

const presence = new Presence({
  clientId: '809133308604055622',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

async function getStrings() {
  return presence.getStrings(
    {
      play: 'general.playing',
      pause: 'general.paused',
      watch: 'general.watching',
      search: 'general.searchFor',
      searching: 'general.search',
      profile: 'general.viewProfile',
      article: 'general.readingArticle',
      reading: 'general.reading',
      lyrics: 'genius.lyrics',
      viewLyrics: 'genius.viewLyrics',
      home: 'genius.viewHome',
      viewAlbum: 'genius.viewAlbum',
      buttonAlbum: 'general.buttonViewAlbum',
    },

  )
}

function getAvatarUrl() {
  const avatar = document.querySelector<HTMLElement>('.profile_header-avatar')
  const avatarUrl = avatar
    ? getComputedStyle(avatar).backgroundImage.split('"')[1]
    : undefined

  if (avatarUrl)
    return avatarUrl

  const reactAvatar = document.querySelector<HTMLElement>(
    '[class*="ArtistAvatar__Container"] [role="img"]',
  )
  return reactAvatar
    ? getComputedStyle(reactAvatar).backgroundImage.split('"')[1]
    : undefined
}

function getAlbumCoverUrl() {
  const coverArt = document.querySelector<HTMLElement>(
    '[class*="AlbumHeader-desktop__CoverArtContainer"] [role="img"][aria-label^="Cover art"]',
  )
  return coverArt
    ? getComputedStyle(coverArt).backgroundImage.split('"')[1]
    : undefined
}

function getProfileName() {
  const profileName = document
    .querySelector<HTMLElement>('h1.profile_identity-name_iq_and_role_icon')
    ?.cloneNode(true) as HTMLElement | undefined
  profileName?.querySelector('.profile_identity-iq')?.remove()

  const legacyName = profileName?.textContent?.trim()
  if (legacyName)
    return legacyName

  return document
    .querySelector<HTMLElement>('h1[class*="ArtistName__Name"]')
    ?.textContent
    ?.trim()
}

let strings: Awaited<ReturnType<typeof getStrings>>
let oldLang: string | null = null

presence.on('UpdateData', async () => {
  const newLang = await presence.getSetting<string>('lang').catch(() => 'en')
  const buttons = await presence.getSetting<boolean>('buttons')

  if (oldLang !== newLang || !strings) {
    oldLang = newLang
    strings = await getStrings()
  }

  const presenceData: PresenceData = {
    largeImageKey: 'https://cdn.rcd.gg/PreMiD/websites/G/Genius/assets/logo.png',
    startTimestamp: browsingTimestamp,
  }
  const path = document.location.pathname

  if (path === '/') {
    presenceData.details = strings.home
  }
  else if (path.startsWith('/a/')) {
    let article = document.querySelector('h1.article_title')?.textContent
    if (article && article.length > 128)
      article = `${article.substring(0, 125)}...`

    presenceData.details = strings.article
    presenceData.state = article
    presenceData.smallImageKey = Assets.Reading
    presenceData.smallImageText = strings.reading
  }
  else if (path.startsWith('/artists/')) {
    presenceData.details = strings.profile
    const avatar = getAvatarUrl()
    if (avatar)
      presenceData.largeImageKey = avatar
    const profileName = getProfileName()
    if (profileName)
      presenceData.state = profileName
  }
  else if (path.startsWith('/albums/')) {
    presenceData.details = strings.viewAlbum
    const artist = document
      .querySelector<HTMLElement>('.header_with_cover_art-primary_info-primary_artist')
      ?.textContent
      ?.trim()
      || document
        .querySelector<HTMLElement>('[class*="AlbumHeader-desktop__ArtistList"]')
        ?.textContent
        ?.trim()
    const title = document
      .querySelector<HTMLElement>('h1.header_with_cover_art-primary_info-title')
      ?.textContent
      ?.trim()
      || document
        .querySelector<HTMLElement>('h1[class*="AlbumHeader-desktop__Title"]')
        ?.textContent
        ?.trim()
    const albumState = artist && title
      ? `${artist} — ${title}`
      : title
    if (albumState)
      presenceData.state = albumState

    const coverArt = document.querySelector<HTMLImageElement>('.cover_art-image')?.src
      || getAlbumCoverUrl()
    if (coverArt)
      presenceData.largeImageKey = coverArt

    if (buttons) {
      presenceData.buttons = [
        {
          label: strings.buttonAlbum,
          url: document.URL,
        },
      ]
    }
  }
  else if (
    document.querySelector('div[class*=\'SongPage\']') !== null
  ) {
    const { '_sf_async_config.authors': artist } = await presence.getPageVariable<{
      '_sf_async_config.authors': string | undefined
    }>('_sf_async_config.authors')
    presenceData.details = strings.lyrics

    const title = document
      .querySelector('h1[class*="SongHeader-desktop"]')
      ?.textContent
      ?.trim()
      || document
        .querySelector('h1[class*="SongHeader-mobile"]')
        ?.textContent
        ?.trim()

    const artwork = document
      .querySelector<HTMLImageElement>('img[class*="SongHeader-desktop__SizedImage"]')
      ?.src
    if (artwork)
      presenceData.largeImageKey = artwork

    const firstArtist = document
      .querySelector<HTMLElement>('[class*="SongHeader-desktop__CreditList"] a[href*="/artists/"]')
      ?.textContent
      ?.trim()
      || document
        .querySelector<HTMLElement>('[class*="SongHeader-mobile__CreditList"] a[href*="/artists/"]')
        ?.textContent
        ?.trim()

    const mainArtist = firstArtist || artist?.split(',')[0]?.trim()
    const songState = mainArtist && title
      ? `${mainArtist} — ${title}`
      : title
    if (songState)
      presenceData.state = songState

    if (buttons) {
      presenceData.buttons = [
        {
          label: strings.viewLyrics,
          url: document.URL,
        },
      ]
    }
  }
  else if (
    document.querySelector('.profile_identity-name_iq_and_role_icon') !== null
  ) {
    presenceData.details = strings.profile
    const avatar = getAvatarUrl()
    if (avatar)
      presenceData.largeImageKey = avatar
    const profileName = getProfileName()
    if (profileName)
      presenceData.state = profileName
  }
  else if (path.startsWith('/videos/')) {
    const video = document.querySelector<HTMLVideoElement>('video.vjs-tech')
    let title = document.querySelector('h1.article_title')?.textContent
    if (title && title.length > 128)
      title = `${title.substring(0, 125)}...`

    presenceData.details = strings.watch
    presenceData.state = title
    if (video && !Number.isNaN(video.duration)) {
      [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestampsFromMedia(video)

      presenceData.smallImageKey = video.paused ? Assets.Pause : Assets.Play
      presenceData.smallImageText = video.paused ? strings.pause : strings.play

      if (video.paused) {
        delete presenceData.startTimestamp
        delete presenceData.endTimestamp
      }
    }
  }
  else if (path.startsWith('/search')) {
    presenceData.details = strings.search
    presenceData.state = document.querySelector(
      'h2.search_results_page-header',
    )?.textContent
    presenceData.smallImageKey = Assets.Search
    presenceData.smallImageText = strings.searching
  }

  if (presenceData.details)
    presence.setActivity(presenceData)
  else presence.clearActivity()
})
