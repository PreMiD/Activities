import { ActivityType, Assets } from 'premid'

const presence = new Presence({
  clientId: '1198525003684134933',
})

enum ActivityAssets {
  Logo = 'https://i.imgur.com/8jHJpb9.png',
}

presence.on('UpdateData', async () => {
  const strings = await presence.getStrings({
    playing: 'general.playing',
    paused: 'general.paused',
    live: 'general.live',
    browsing: 'general.browsing',
    listenAlong: 'general.buttonListenAlong',
  })
  const [cover, timestamps, buttons, hidePaused, showBrowsing] = await Promise.all([
    presence.getSetting<boolean>('cover'),
    presence.getSetting<boolean>('timestamps'),
    presence.getSetting<boolean>('buttons'),
    presence.getSetting<boolean>('hidePaused'),
    presence.getSetting<boolean>('showBrowsing'),
  ])

  // The site keeps the current track on its player bar as data attributes
  const { state, kind, title, artist, art, channel, start, duration, link }
    = document.querySelector<HTMLElement>('#bar')?.dataset ?? {}

  // A new song is opening, keep the last activity until it starts
  if (state === 'loading')
    return

  const paused = state !== 'playing'
  if (!state || (paused && hidePaused)) {
    if (!showBrowsing)
      return presence.clearActivity()
    return presence.setActivity({
      details: strings.browsing,
      largeImageKey: ActivityAssets.Logo,
      smallImageKey: Assets.Search,
    })
  }

  const live = kind === 'channel' || kind === 'radio'
  const presenceData: PresenceData = {
    type: ActivityType.Listening,
    largeImageKey: (cover && art) || ActivityAssets.Logo,
    smallImageKey: paused
      ? Assets.Pause
      : live ? Assets.Live : Assets.Play,
    smallImageText: paused
      ? strings.paused
      : live ? strings.live : strings.playing,
  }

  // Personal files have no title on purpose
  if (title)
    presenceData.details = title
  else
    presenceData.details = strings.playing

  if (artist)
    presenceData.state = artist
  else if (channel && channel !== title)
    presenceData.state = channel

  presenceData.largeImageText = artist && channel
    ? `${channel}, Arowa FM`
    : 'Arowa FM'

  // The title and the cover open the same song on the site
  if (link) {
    presenceData.detailsUrl = link
    presenceData.largeImageUrl = link
  }

  if (timestamps && !paused && start && duration) {
    presenceData.startTimestamp = Number(start)
    presenceData.endTimestamp = Number(start) + Number(duration) * 1000
  }

  if (buttons && link) {
    presenceData.buttons = [
      { label: strings.listenAlong, url: link },
    ]
  }

  presence.setActivity(presenceData)
})
