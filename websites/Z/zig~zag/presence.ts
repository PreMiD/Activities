import { ActivityType, Assets, getTimestamps, StatusDisplayType } from 'premid'

const presence = new Presence({
  clientId: '1570559752864268389', // the Discord application named "zig~zag"
})

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/Z/zig~zag/assets/logo.png',
}

interface PlayerData {
  title: string
  videoId: string
  currentTime: number
  duration: number
  paused: boolean
}

interface BoatParty {
  name: string
  sailors: number
  names: string[]
}

const browsingTimestamp = Math.floor(Date.now() / 1000)
let player: PlayerData | null = null
let playerSeen = 0
let stableStart = 0
let stableEnd = 0

let iframeVideoId = ''
let iframeVideoIdAt = 0

presence.on('iFrameData', (data: unknown) => {
  player = data as PlayerData
  playerSeen = Date.now()
  if (player.videoId && player.videoId !== iframeVideoId) {
    iframeVideoId = player.videoId
    iframeVideoIdAt = Date.now()
  }
})

/**
 * zig~zag's YouTube player hides its title link, so the iframe can't always see the video id.
 * The player also reports what it's playing to zig~zag's page ("infoDelivery" messages), which includes the id.
 */
let apiVideoId = ''
let apiVideoIdAt = 0
// the channel that uploaded each video (also in those messages), used as the artist when the title has no "Artist - Song"
const channels = new Map<string, string>()

function videoIdFromMessage(data: unknown): string {
  let message = data
  if (typeof message === 'string') {
    try {
      message = JSON.parse(message)
    }
    catch {
      return ''
    }
  }
  const info = (message as { info?: { videoData?: { video_id?: string }, videoUrl?: string } } | null)?.info
  if (!info)
    return ''
  return info.videoData?.video_id
    || String(info.videoUrl ?? '').match(/[?&]v=([\w-]{11})/)?.[1]
    || ''
}

function channelFromMessage(data: unknown): [string, string] | null {
  let message = data
  if (typeof message === 'string') {
    try {
      message = JSON.parse(message)
    }
    catch {
      return null
    }
  }
  const videoData = (message as { info?: { videoData?: { video_id?: string, author?: string } } } | null)?.info?.videoData
  if (!videoData?.video_id || !videoData.author)
    return null
  const channel = videoData.author.replace(/ - Topic$/, '').trim()
  return [videoData.video_id, channel]
}

window.addEventListener('message', (event: MessageEvent) => {
  if (!/^https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com$/.test(event.origin))
    return
  const channel = channelFromMessage(event.data)
  if (channel) {
    channels.set(channel[0], channel[1])
    const oldest = channels.keys().next().value
    if (channels.size > 200 && oldest)
      channels.delete(oldest)
  }
  const id = videoIdFromMessage(event.data)
  if (id && id !== apiVideoId) {
    apiVideoId = id
    apiVideoIdAt = Date.now()
  }
})

/**
 * The artist zig~zag lists for the track: the "ARTIST" heading in zig~zag's track panel, followed by the name.
 * Better than the YouTube upload, which is often a label or a fan channel.
 */
function readZigzagArtist(): string {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!/^\s*artists?\s*$/i.test(node.nodeValue ?? ''))
      continue
    const label = node.parentElement
    if (!label || !label.getClientRects().length)
      continue
    let name = (label.nextElementSibling?.textContent ?? '').trim()
    if (!name && label.parentElement)
      name = (label.parentElement.textContent ?? '').replace(node.nodeValue ?? '', '').trim()
    name = (name.split('\n')[0] ?? '').replace(/\s+/g, ' ').trim()
    if (name && name.length <= 80)
      return name
  }
  return ''
}

const isTimer = (text: string) => /^\d{1,3}(?::\d{2}){1,2}$/.test(text.trim())

/**
 * The boat party you're in, read from zig~zag's boat party chat window:
 * the "Sailors" row (one avatar per sailor) and the party's name in the header next to the party timer.
 * Only works while that chat window is open on screen.
 */
function readBoatParty(): BoatParty | null {
  let label: HTMLElement | null = null
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!/^\s*sailors?\b/i.test(node.nodeValue ?? ''))
      continue
    const el = node.parentElement
    const rect = el?.getBoundingClientRect()
    if (el && rect && rect.width && rect.height) {
      label = el
      break
    }
  }
  if (!label)
    return null

  // avatars: small pictures on the same line as the "Sailors" label
  const labelRect = label.getBoundingClientRect()
  const labelMid = labelRect.top + labelRect.height / 2
  let faces: Element[] = []
  let row: HTMLElement | null = label.parentElement
  for (let i = 0; i < 4 && row && !faces.length; i++, row = row.parentElement) {
    const found: Element[] = []
    for (const el of row.querySelectorAll('img, [style*="background-image"], canvas, svg')) {
      if (label.contains(el))
        continue
      const r = el.getBoundingClientRect()
      if (r.width < 16 || r.height < 16 || r.width > 96)
        continue
      if (Math.abs(r.top + r.height / 2 - labelMid) > 40)
        continue
      if (found.some(o => Math.abs(o.getBoundingClientRect().left - r.left) < 8))
        continue
      found.push(el)
    }
    faces = found
  }
  // a big party doesn't fit on one line: zig~zag wraps the avatars onto more lines and / or shows "+N".
  // So count every avatar in the list that holds the ones we found, not just the first line.
  let count = faces.length
  if (faces.length) {
    const first = faces[0]
    let list: HTMLElement | null = first ? first.parentElement : null
    for (let i = 0; i < 4 && list; i++) {
      const box: HTMLElement = list
      if (faces.every(f => box.contains(f)))
        break
      list = list.parentElement
    }
    if (list) {
      const all: Element[] = []
      for (const el of list.querySelectorAll('img, [style*="background-image"], canvas, svg')) {
        if (label.contains(el))
          continue
        const r = el.getBoundingClientRect()
        if (r.width < 16 || r.height < 16 || r.width > 96)
          continue
        if (all.some((o) => {
          const q = o.getBoundingClientRect()
          return Math.abs(q.left - r.left) < 8 && Math.abs(q.top - r.top) < 8
        })) {
          continue
        }
        all.push(el)
      }
      if (all.length > faces.length)
        faces = all
      count = faces.length
      const more = list.textContent?.match(/\+\s*(\d{1,3})\b/)
      if (more)
        count += Number(more[1])
    }
  }
  // just you aboard = solo sailing, not a party
  if (count < 2)
    return null

  const names = faces
    .map(f => (f.getAttribute('alt') || f.getAttribute('title') || f.closest('[title]')?.getAttribute('title') || '').trim())
    .filter(Boolean)

  return {
    name: readPartyName(label, labelRect),
    sailors: count,
    names,
  }
}

/** The party's name: the first item in the header row that holds the party timer (e.g. "S.S. EARTH"). */
function readPartyName(label: HTMLElement, labelRect: DOMRect): string {
  let box: HTMLElement = label
  for (let i = 0; i < 10 && box.parentElement; i++) {
    box = box.parentElement
    if (box.getBoundingClientRect().height > 150)
      break
  }

  let timer: HTMLElement | null = null
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!isTimer(node.nodeValue ?? ''))
      continue
    const r = node.parentElement?.getBoundingClientRect()
    if (r && r.width && r.bottom <= labelRect.top + 2) {
      timer = node.parentElement
      break
    }
  }
  if (!timer)
    return ''

  let row: HTMLElement = timer
  for (let i = 0; i < 5 && row.parentElement && row !== box; i++) {
    row = row.parentElement
    if (row.children.length >= 2 && row.getBoundingClientRect().width > 120)
      break
  }
  const nameEl = row.firstElementChild
  if (!nameEl || nameEl.contains(timer) || nameEl.tagName === 'BUTTON')
    return ''

  // text only: skip the edit button and its hidden "Edit info" label (emotes in the name are pictures, so they drop out)
  let text = ''
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.nodeValue
      return
    }
    if (!(node instanceof Element))
      return
    if (node.tagName === 'BUTTON' || node.tagName.toLowerCase() === 'svg' || node.getAttribute('role') === 'button')
      return
    const cls = typeof node.className === 'string'
      ? node.className
      : ''
    if (/\bsr-only\b|visually-hidden/.test(cls))
      return
    for (const child of node.childNodes)
      visit(child)
  }
  visit(nameEl)
  text = text.replace(/\s+/g, ' ').replace(/\s*edit info\s*$/i, '').trim()
  return isTimer(text)
    ? ''
    : text.slice(0, 40)
}

presence.on('UpdateData', async () => {
  const [showParty, showSailors, showTimestamp, showButtons, memberList] = await Promise.all([
    presence.getSetting<boolean>('showParty'),
    presence.getSetting<boolean>('showSailors'),
    presence.getSetting<boolean>('showTimestamp'),
    presence.getSetting<boolean>('showButtons'),
    presence.getSetting<number>('memberList'),
  ])

  // nothing heard from the player for a while: no song (or the player frame isn't being read): show browsing
  if (!player || !player.title || Date.now() - playerSeen > 10000) {
    presence.setActivity({
      details: 'Exploring the map',
      state: 'on zig~zag',
      largeImageKey: ActivityAssets.Logo,
      startTimestamp: browsingTimestamp,
    })
    return
  }

  // YouTube titles are usually "Artist - Song"
  let artist = ''
  let song = player.title
  const sep = player.title.search(/ [-–—] /)
  if (sep > 0) {
    artist = player.title.slice(0, sep).trim()
    song = player.title.slice(sep + 3).trim()
  }

  // both sources can report the video; use whichever saw the newest track first, so the cover changes with the song
  const videoId = apiVideoIdAt >= iframeVideoIdAt
    ? apiVideoId || iframeVideoId
    : iframeVideoId || apiVideoId

  // the artist zig~zag lists comes first; then "Artist - Song" from the title; then the channel that uploaded it
  artist = readZigzagArtist() || artist
  // look the channel up by the video the title came from, so a song change can't pair one track's title with another's channel
  const titleVideoId = player.videoId || videoId
  if (!artist && titleVideoId)
    artist = channels.get(titleVideoId) ?? ''

  const presenceData: PresenceData = {
    type: ActivityType.Listening,
    details: song.slice(0, 128),
    // no artist in the title: leave the line out (the card already says "Listening to zig~zag")
    state: artist
      ? `by ${artist}`
      : undefined,
    largeImageKey: videoId
      ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
      : ActivityAssets.Logo,
    largeImageText: 'zig~zag',
    // what the member list shows next to your name: "zig~zag" or the song title
    statusDisplayType: memberList === 1
      ? StatusDisplayType.Details
      : StatusDisplayType.Name,
  }

  if (showParty) {
    const party = readBoatParty()
    if (party) {
      const boatName = party.name
        ? `“${party.name}”`
        : 'boat party'
      // how many are aboard always shows; "Show who is aboard" only decides whether their names are shown
      const aboard = ` (${party.sailors} aboard)`
      // the boat party gets its own line on the card (where an album would go), under the artist
      presenceData.largeImageText = `⛵ ${boatName}${aboard}`.slice(0, 128)
      presenceData.smallImageKey = ActivityAssets.Logo
      const crew = showSailors && party.names.length
        ? `sailing with ${party.names.join(', ')}`
        : 'in a boat party'
      presenceData.smallImageText = crew.slice(0, 128)
    }
  }

  if (player.paused) {
    presenceData.smallImageKey = Assets.Pause
    presenceData.smallImageText = 'Paused'
  }
  else if (showTimestamp) {
    const [start, end] = getTimestamps(player.currentTime, player.duration)
    // keep the same numbers unless the song really jumped (seek / new track): the player reports its time a little
    // differently every second, and sending a "new" time every second makes Discord queue updates for up to a minute
    // (seconds or milliseconds)
    const slack = start > 1e11
      ? 3000
      : 3
    if (Math.abs(start - stableStart) > slack || Math.abs(end - stableEnd) > slack) {
      stableStart = start
      stableEnd = end
    }
    presenceData.startTimestamp = stableStart
    presenceData.endTimestamp = stableEnd
  }
  if (player.paused || !showTimestamp) {
    // say so explicitly: leaving them out can keep the old song time on Discord
    presenceData.startTimestamp = null
    presenceData.endTimestamp = null
  }

  if (showButtons && /\/track~\d+/.test(document.location.pathname)) {
    presenceData.buttons = [
      {
        label: 'Listen on zig~zag',
        url: document.location.href,
      },
    ]
  }

  presence.setActivity(presenceData)
})
