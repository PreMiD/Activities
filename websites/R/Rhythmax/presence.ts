import { ActivityType, Assets } from 'premid'

const presence = new Presence({
  clientId: '1578429170801836062',
})

interface RpcData {
  app: string
  title: string
  artist: string
  album: string
  artwork: string
  currentTime: number
  duration: number
  playing: boolean
  updatedAt: number
}

let prevUrl = document.location.href

presence.on('UpdateData', async () => {
  if (document.location.href !== prevUrl) {
    prevUrl = document.location.href
  }

  const rpc = (window as unknown as { __RHYTHMAX_RPC?: RpcData }).__RHYTHMAX_RPC

  if (!rpc || !rpc.title) {
    presence.clearActivity()
    return
  }

  const showTimestamps = await presence.getSetting<boolean>('timestamp')
  const showButton = await presence.getSetting<boolean>('openButton')

  const artist = rpc.artist || ''
  const album = rpc.album || ''
  const state = [artist, album].filter(Boolean).join(' · ') || 'Rhythmax'

  const presenceData: PresenceData = {
    type: ActivityType.Listening,
    name: 'Rhythmax',
    details: rpc.title,
    state,
    largeImageKey: rpc.artwork || undefined,
    largeImageText: rpc.title,
    smallImageKey: rpc.playing ? Assets.Play : Assets.Pause,
    smallImageText: rpc.playing ? 'Playing' : 'Paused',
  }

  if (showTimestamps && rpc.duration > 0) {
    const now = Date.now()
    presenceData.startTimestamp = now - rpc.currentTime * 1000
    presenceData.endTimestamp = now + (rpc.duration - rpc.currentTime) * 1000
  }

  if (showButton) {
    presenceData.buttons = [{ label: 'Open in Rhythmax', url: document.location.origin }]
  }

  presence.setActivity(presenceData)
})
