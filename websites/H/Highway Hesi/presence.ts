import { ActivityType } from 'premid'

const presence = new Presence({ clientId: '1584334745511141378' })

interface GameActivity {
  details: string
  state: string
  startedAt: number
}

presence.on('UpdateData', async () => {
  if (document.hidden || !['/', '/index.html'].includes(document.location.pathname))
    return presence.clearActivity()

  try {
    const { highwayHesiActivity: activity } = await presence.getPageVariable<{
      highwayHesiActivity?: GameActivity | null
    }>('highwayHesiActivity')

    if (document.hidden || !activity?.details || !activity.state || !Number.isSafeInteger(activity.startedAt))
      return presence.clearActivity()

    await presence.setActivity({
      type: ActivityType.Playing,
      details: activity.details,
      state: activity.state,
      startTimestamp: activity.startedAt,
      largeImageKey: 'https://www.highwayhesi.com/icon-512.png',
    })
  }
  catch {
    presence.clearActivity()
  }
})
