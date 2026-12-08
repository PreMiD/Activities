import { ActivityType, getTimestamps } from 'premid'

const presence = new Presence({
  clientId: '1579961463437656188',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.imgur.com/OuuQuRL.png',
  Play = 'https://i.imgur.com/OuuQuRL.png',
}

presence.on('UpdateData', async () => {
  const { hash, href } = document.location
  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
    largeImageText: 'Aniwitch.cc',
    startTimestamp: browsingTimestamp,
  }

  const rawTitle = document.title
    .replace(/^Watch\s+/i, '')
    .split(/\s*[-|•]\s*AniWitch/i)[0]
    ?.trim() ?? ''
  const cleanTabTitle = rawTitle.replace(/\s+Episode\s+\d.*$/i, '').trim()

  if (hash.startsWith('#/native/')) {
    const parts = hash.split('/')
    const episodeNum = parts[3]

    const headingTitle = document.querySelector('#np-title')?.textContent?.trim()
    let animeTitle = 'Watching Anime'
    if (headingTitle && headingTitle !== 'AniWitch') {
      animeTitle = headingTitle
    }
    else if (
      cleanTabTitle
      && cleanTabTitle !== 'AniWitch — anime streaming, tracking and your own list'
    ) {
      animeTitle = cleanTabTitle
    }

    presenceData.details = animeTitle
    presenceData.state = episodeNum
      ? `Episode ${episodeNum}`
      : 'Watching an episode'

    const directVideo = document.querySelector<HTMLVideoElement>('video')
    if (directVideo && !Number.isNaN(directVideo.duration) && directVideo.duration > 0) {
      presenceData.smallImageText = directVideo.paused
        ? 'Paused'
        : 'Playing'

      if (!directVideo.paused) {
        presenceData.smallImageKey = ActivityAssets.Play
        ;[presenceData.startTimestamp, presenceData.endTimestamp] = getTimestamps(
          Math.floor(directVideo.currentTime),
          Math.floor(directVideo.duration),
        )
      }
      else {
        delete presenceData.startTimestamp
        delete presenceData.endTimestamp
      }
    }

    presenceData.buttons = [
      {
        label: 'Watch Anime',
        url: href,
      },
    ]
  }
  else if (hash.startsWith('#/community')) {
    presenceData.details = 'Browsing Community'
    presenceData.state = 'Reading posts & discussions'
  }
  else if (hash.startsWith('#/watch-together') || hash.startsWith('#/watch2gether')) {
    presenceData.details = 'In a Watch Together room'
    presenceData.state = 'Watching with friends'
  }
  else if (hash.startsWith('#/profile/')) {
    const parts = hash.split('/')
    const rawSlug = parts[2] || ''
    let slug = rawSlug.trim()
    try {
      slug = decodeURIComponent(rawSlug).trim()
    }
    catch {}

    const profileHeading = document.querySelector('h1, h2')?.textContent?.trim()

    if (slug.toLowerCase() === 'me') {
      presenceData.details = 'Viewing their profile'
      if (profileHeading && profileHeading !== 'AniWitch')
        presenceData.state = profileHeading
    }
    else {
      const displayName = profileHeading && profileHeading !== 'AniWitch'
        ? profileHeading
        : slug
      presenceData.details = displayName
        ? `Viewing ${displayName}'s profile`
        : 'Viewing a profile'
      presenceData.buttons = [
        {
          label: 'View Profile',
          url: href,
        },
      ]
    }
  }
  else {
    presenceData.details = 'Browsing AniWitch'
  }

  presence.setActivity(presenceData)
})
