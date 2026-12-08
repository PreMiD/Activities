import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1579961463437656188',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.imgur.com/OuuQuRL.png',
  Play = 'https://i.imgur.com/OuuQuRL.png',
  Pause = '',
}

let video = {
  duration: 0,
  currentTime: 0,
  paused: true,
}

presence.on('iFrameData', (data: { duration: number; currentTime: number; paused: boolean }) => {
  video = data
})

presence.on('UpdateData', async () => {
  const { hash, href } = document.location
  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
    largeImageText: 'Aniwitch.cc',
    startTimestamp: browsingTimestamp,
  }

  // Clean up browser tab title (e.g., "Solo Leveling Episode 1 - AniWitch" -> "Solo Leveling")
  const cleanTabTitle = document.title
    .replace(/^Watch\s+/i, '')
    .replace(/\s*Episode\s*\d+.*$/i, '')
    .replace(/\s*[-|•]\s*AniWitch.*$/i, '')
    .trim()

  // 1. Watching an Anime Episode (e.g., #/native/195539/1)
  if (hash.startsWith('#/native/')) {
    const parts = hash.split('/') // ["#", "native", "195539", "1"]
    const episodeNum = parts[3]

    const headingTitle = document.querySelector('#np-title')?.textContent?.trim()
    const animeTitle = (headingTitle && headingTitle !== 'AniWitch')
      ? headingTitle
      : (cleanTabTitle && cleanTabTitle !== 'AniWitch — anime streaming, tracking and your own list' ? cleanTabTitle : 'Watching Anime')

    presenceData.details = animeTitle
    presenceData.state = episodeNum ? `Episode ${episodeNum}` : 'Watching an episode'

    // Check if video is playing directly on page or inside an iframe
    const directVideo = document.querySelector<HTMLVideoElement>('video')
    const currentVideo = directVideo && !Number.isNaN(directVideo.duration)
      ? { duration: directVideo.duration, currentTime: directVideo.currentTime, paused: directVideo.paused }
      : video

    if (currentVideo.duration > 0) {
      presenceData.smallImageKey = currentVideo.paused ? ActivityAssets.Pause : ActivityAssets.Play
      presenceData.smallImageText = currentVideo.paused ? 'Paused' : 'Playing'

      if (!currentVideo.paused) {
        ;[presenceData.startTimestamp, presenceData.endTimestamp] = presence.getTimestamps(
          Math.floor(currentVideo.currentTime),
          Math.floor(currentVideo.duration),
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
  // 2. Community (e.g., #/community)
  else if (hash.startsWith('#/community')) {
    presenceData.details = 'Browsing Community'
    presenceData.state = 'Reading posts & discussions'
  }
  // 3. Watch Together (e.g., #/watch-together or #/watch2gether)
  else if (hash.startsWith('#/watch-together') || hash.startsWith('#/watch2gether')) {
    presenceData.details = 'In a Watch Together room'
    presenceData.state = 'Watching with friends'
  }
  // 4. User Profile (e.g., #/profile/me or #/profile/username)
  else if (hash.startsWith('#/profile/')) {
    const parts = hash.split('/') // ["#", "profile", "me"]
    const slug = decodeURIComponent(parts[2] || '').trim()
    const profileHeading = document.querySelector('h1, h2')?.textContent?.trim()

    if (slug.toLowerCase() === 'me') {
      presenceData.details = 'Viewing their profile'
      if (profileHeading && profileHeading !== 'AniWitch')
        presenceData.state = profileHeading
    }
    else {
      const displayName = (profileHeading && profileHeading !== 'AniWitch') ? profileHeading : slug
      presenceData.details = displayName ? `Viewing ${displayName}'s profile` : 'Viewing a profile'
      presenceData.buttons = [
        {
          label: 'View Profile',
          url: href,
        },
      ]
    }
  }
  // 5. Default Home / Browsing
  else {
    presenceData.details = 'Browsing AniWitch'
  }

  presence.setActivity(presenceData)
})
