import { ActivityAssets } from './image-assets.js'

interface TriumphsView {
  type: 'home' | 'player' | 'other'
  player?: string
  currentCard?: number
  totalCards?: number
  playerHead?: string
}

function pageView(): TriumphsView {
  const path = document.location.pathname
  if (path === '/' || path === '')
    return { type: 'home' }

  const username = path.match(/^\/(\w{1,16})\/?$/)?.[1]
  const title = document.title.match(/^(\w{1,16})\s+\|\s+MCC Triumphs$/i)?.[1]
  if (!username || !title || username.toLowerCase() !== title.toLowerCase())
    return { type: 'other' }

  const counterNode = Array.from(document.querySelectorAll<HTMLParagraphElement>('p'))
    .find((paragraph) => {
      const text = paragraph.textContent?.replace(/\s+/g, ' ').trim()
      return paragraph.getClientRects().length > 0 && /^\d{1,3}\s*\/\s*\d{1,3}$/.test(text ?? '')
    })
  const counterText = counterNode?.textContent
    ?.replace(/\s+/g, ' ')
    .trim()
  const counter = counterText?.match(/^(\d{1,3})\s*\/\s*(\d{1,3})$/)
  const currentCard = Number(counter?.[1]) || undefined
  const totalCards = Number(counter?.[2]) || undefined
  const validCounter = currentCard && totalCards && currentCard <= totalCards
  return {
    type: 'player',
    player: title,
    currentCard: validCounter
      ? currentCard
      : undefined,
    totalCards: validCounter
      ? totalCards
      : undefined,
    playerHead: `https://mc-heads.net/avatar/${encodeURIComponent(title)}/512.png`,
  }
}

export function isTriumphsHost(host: string): boolean {
  return host.toLowerCase().replace(/^www\./, '') === 'triumphs.mcc.live'
}

export function triumphsSelection(privacy: boolean): string {
  return JSON.stringify([
    document.location.href,
    privacy
      ? 'private'
      : pageView(),
  ])
}

export function getTriumphsData(privacy: boolean, showButtons: boolean): Partial<PresenceData> {
  const data: Partial<PresenceData> = {
    name: 'MCC Triumphs',
    details: 'Browsing MCC Triumphs',
    smallImageKey: ActivityAssets.MccInitialsColor,
    smallImageText: 'MCC Triumphs',
  }
  if (privacy)
    return data

  const view = pageView()
  if (view.type === 'home') {
    data.details = 'Choosing a player'
  }
  else if (view.type === 'player' && view.player) {
    data.details = 'Looking at player triumphs'
    data.state = [
      view.player,
      view.currentCard && view.totalCards
        ? `Card ${view.currentCard}/${view.totalCards}`
        : undefined,
    ].filter(Boolean).join(' · ').slice(0, 128)

    if (view.playerHead) {
      data.smallImageKey = view.playerHead
      data.smallImageText = view.player
    }
    if (showButtons) {
      const url = new URL(`/${encodeURIComponent(view.player)}`, document.location.origin)
      data.buttons = [
        { label: 'View Player Triumphs', url: url.href },
      ]
      data.largeImageUrl = url.href
      if (view.playerHead)
        data.smallImageUrl = url.href
    }
  }
  return data
}

export function applyTriumphsPrivacy(data: Partial<PresenceData>, privacy: boolean): void {
  if (!privacy)
    return

  Object.assign(data, getTriumphsData(true, false))
  delete data.state
  delete data.buttons
  delete data.largeImageUrl
  delete data.smallImageUrl
}
