import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1579453785095278686',
})

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/0-9/2ch/assets/logo.png',
}

const nsfwBoards = new Set([
  'b',
  'd',
  'e',
  'ero',
  'fag',
  'fet',
  'fg',
  'fur',
  'g',
  'ga',
  'gg',
  'gsg',
  'h',
  'hc',
  'ho',
  'media',
  'mlp',
  'nf',
  'o',
  'r',
  'rf',
  'sex',
  'soc',
  'trap',
  'vape',
])

let currentPath = document.location.pathname
let browsingTimestamp = Math.floor(Date.now() / 1000)

function clampText(text: string, maxLength = 128): string {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (cleaned.length <= maxLength)
    return cleaned
  return `${cleaned.slice(0, maxLength - 1)}…`
}

function getThreadTitle(threadId: string): string {
  const titleEl = document.querySelector('.post.post_type_oppost .post__title')
    ?? document.querySelector('.post_type_oppost .post-title')
    ?? document.querySelector('.post__title')

  const rawTitle = titleEl?.textContent?.trim()
  if (rawTitle && rawTitle.length >= 2)
    return rawTitle

  const msgEl = document.querySelector('.post.post_type_oppost .post__message')
    ?? document.querySelector('.post_type_oppost .post-message')

  const rawMsg = msgEl?.textContent?.trim()
  if (rawMsg && rawMsg.length >= 2)
    return clampText(rawMsg, 80)

  return `#${threadId}`
}

function isTabHidden(): boolean {
  return document.hidden || document.visibilityState === 'hidden'
}

async function getStrings() {
  return presence.getStrings({
    browsing: 'general.browsing',
    buttonViewPage: 'general.buttonViewPage',
    page: 'general.page',
    readingAThread: 'general.readingAThread',
    readingThread: 'general.readingThread',
    viewACategory: 'general.viewACategory',
    viewAPage: 'general.viewAPage',
    viewCategory: 'general.viewCategory',
    viewHome: 'general.viewHome',
  })
}

presence.on('UpdateData', async () => {
  if (isTabHidden())
    return

  const [strings, privacy, showThreadTitle, showTimestamp, showButtons] = await Promise.all([
    getStrings(),
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('showThreadTitle'),
    presence.getSetting<boolean>('showTimestamp'),
    presence.getSetting<boolean>('showButtons'),
  ])

  if (isTabHidden())
    return

  const { href, pathname } = document.location

  if (pathname !== currentPath) {
    currentPath = pathname
    browsingTimestamp = Math.floor(Date.now() / 1000)
  }

  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: ActivityAssets.Logo,
  }

  if (showTimestamp)
    presenceData.startTimestamp = browsingTimestamp

  const threadMatch = pathname.match(/^\/(\w+)\/res\/(\d+)\.html/i)
  const catalogMatch = pathname.match(/^\/(\w+)\/catalog\.html/i)
  const boardMatch = pathname.match(/^\/(\w+)\/(?:(\d+|index)\.html)?$/i)

  if (threadMatch) {
    const [, board, threadId] = threadMatch
    if (!board || !threadId)
      return

    if (privacy || nsfwBoards.has(board.toLowerCase())) {
      presenceData.details = strings.readingAThread
    }
    else {
      const threadTitle = getThreadTitle(threadId)
      const replyCount = document.querySelectorAll('.post.post_type_reply').length

      presenceData.details = showThreadTitle
        ? clampText(`/${board}/ — ${threadTitle}`)
        : clampText(`${strings.readingThread} /${board}/`)
      presenceData.state = replyCount > 0
        ? `#${threadId} • ${replyCount}`
        : `#${threadId}`

      if (showButtons) {
        presenceData.buttons = [
          {
            label: clampText(strings.buttonViewPage, 32),
            url: href,
          },
        ]
      }
    }
  }
  else if (catalogMatch) {
    const [, board] = catalogMatch
    if (!board)
      return

    if (privacy || nsfwBoards.has(board.toLowerCase())) {
      presenceData.details = strings.viewACategory
    }
    else {
      presenceData.details = clampText(`${strings.viewCategory} /${board}/`)
      presenceData.state = strings.browsing
    }
  }
  else if (boardMatch) {
    const [, board, page] = boardMatch
    if (!board)
      return

    if (privacy || nsfwBoards.has(board.toLowerCase())) {
      presenceData.details = strings.viewACategory
    }
    else {
      presenceData.details = clampText(`${strings.viewCategory} /${board}/`)
      presenceData.state = page && page !== 'index'
        ? `${strings.page} ${page}`
        : strings.browsing
    }
  }
  else if (pathname === '/' || pathname === '/index.html') {
    presenceData.details = strings.viewHome
  }
  else {
    presenceData.details = strings.viewAPage
  }

  presence.setActivity(presenceData)
})
