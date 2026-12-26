import { ActivityType, Assets, getTimestampsFromMedia } from 'premid'

const presence = new Presence({ clientId: '1561101568466755667' })

const LOGO = 'https://i.imgur.com/7ETxQF5.png'
const browsingTimestamp = Math.floor(Date.now() / 1000)

/** Discord refuses a line shorter than 2 or longer than 128 characters. */
function line(text: string): string {
  return text.length > 128
    ? `${text.slice(0, 127)}…`
    : text.padEnd(2, ' ')
}

presence.on('UpdateData', async () => {
  const [privacy, showTimestamps, showPoster, showButtons, strings] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('showTimestamps'),
    presence.getSetting<boolean>('showPoster'),
    presence.getSetting<boolean>('showButtons'),
    presence.getStrings({
      browsing: 'general.browsing',
      play: 'general.playing',
      pause: 'general.paused',
      movie: 'general.watchingMovie',
      series: 'general.watchingSeries',
      viewMovie: 'general.buttonViewMovie',
      viewSeries: 'general.buttonViewSeries',
    }),
  ])

  // The site describes the video on this element only while its player is on screen.
  const watch = document.querySelector<HTMLElement>('[data-watch-title]')
  const title = watch?.dataset.watchTitle?.trim()
  // Absent when the video plays in another site's frame: its state and progress are unknown, so none is shown.
  const video = watch?.querySelector<HTMLVideoElement>('video')

  if (!watch || !title || video?.ended) {
    const browsing: PresenceData = { largeImageKey: LOGO, details: strings.browsing }
    if (showTimestamps)
      browsing.startTimestamp = browsingTimestamp
    presence.setActivity(browsing)
    return
  }

  const isSeries = watch.dataset.watchType === 'series'
  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: LOGO,
    details: privacy
      ? (isSeries ? strings.series : strings.movie)
      : line(title),
  }

  if (!privacy) {
    const { watchSeason, watchEpisode, watchEpisodeName, watchImage, watchPath } = watch.dataset
    if (watchSeason && watchEpisode) {
      presenceData.state = line(`S${watchSeason}:E${watchEpisode}${watchEpisodeName
        ? ` ${watchEpisodeName}`
        : ''}`)
      presenceData.largeImageText = `Saison ${watchSeason}, Épisode ${watchEpisode}`
    }
    if (showPoster && watchImage?.startsWith('https://'))
      presenceData.largeImageKey = watchImage
    if (showButtons && watchPath) {
      presenceData.buttons = [
        {
          label: isSeries ? strings.viewSeries : strings.viewMovie,
          url: new URL(watchPath, document.location.origin).href,
        },
      ]
    }
  }

  if (video && video.readyState > 0) {
    presenceData.smallImageKey = video.paused ? Assets.Pause : Assets.Play
    presenceData.smallImageText = video.paused ? strings.pause : strings.play
    // A live stream has no length, and a paused video would keep counting.
    if (showTimestamps && !video.paused && Number.isFinite(video.duration))
      [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestampsFromMedia(video)
  }

  presence.setActivity(presenceData)
})
