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

const defaultStrings = {
  browsing: 'Browsing...',
  buttonViewPage: 'View Page',
  page: 'Page',
  readingAThread: 'Reading a thread',
  readingThread: 'Reading thread:',
  viewACategory: 'Viewing a category',
  viewAPage: 'Viewing a page',
  viewCategory: 'Viewing category:',
  viewHome: 'Viewing home page',
}

type ActivityStrings = typeof defaultStrings

let currentPath = document.location.pathname
let browsingTimestamp = Math.floor(Date.now() / 1000)

let cachedStrings: ActivityStrings = defaultStrings
let oldLang = ''
let lastAttemptedLang = ''
let hasStrings = false
let fetchingStrings = false
let lastStringsAttempt = 0

let initialized = false
let refreshPromise: Promise<void> | null = null
let lastSettingsFetch = 0

const cachedSettings = {
  lang: 'en',
  privacy: false,
  showButtons: true,
  showThreadTitle: true,
  showTimestamp: true,
}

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

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise.catch(() => null),
      new Promise<null>((resolve) => {
        timer = setTimeout(resolve, ms, null)
      }),
    ])
  }
  finally {
    if (timer !== undefined)
      clearTimeout(timer)
  }
}

async function fetchStrings(targetLang: string) {
  if (fetchingStrings)
    return

  fetchingStrings = true
  lastAttemptedLang = targetLang
  lastStringsAttempt = Date.now()
  try {
    const result = await withTimeout(
      presence.getStrings({
        browsing: 'general.browsing',
        buttonViewPage: 'general.buttonViewPage',
        page: 'general.page',
        readingAThread: 'general.readingAThread',
        readingThread: 'general.readingThread',
        viewACategory: 'general.viewACategory',
        viewAPage: 'general.viewAPage',
        viewCategory: 'general.viewCategory',
        viewHome: 'general.viewHome',
      }),
      2000,
    )
    if (result && typeof result.viewHome === 'string' && result.viewHome.length > 0 && !result.viewHome.startsWith('general.')) {
      cachedStrings = {
        browsing: result.browsing || defaultStrings.browsing,
        buttonViewPage: result.buttonViewPage || defaultStrings.buttonViewPage,
        page: result.page || defaultStrings.page,
        readingAThread: result.readingAThread || defaultStrings.readingAThread,
        readingThread: result.readingThread || defaultStrings.readingThread,
        viewACategory: result.viewACategory || defaultStrings.viewACategory,
        viewAPage: result.viewAPage || defaultStrings.viewAPage,
        viewCategory: result.viewCategory || defaultStrings.viewCategory,
        viewHome: result.viewHome || defaultStrings.viewHome,
      }
      oldLang = targetLang
      hasStrings = true
    }
  }
  finally {
    fetchingStrings = false
  }
}

async function refreshState(): Promise<void> {
  if (refreshPromise)
    return refreshPromise

  refreshPromise = (async () => {
    lastSettingsFetch = Date.now()
    try {
      const [lang, privacy, showThreadTitle, showTimestamp, showButtons] = await Promise.all([
        withTimeout(presence.getSetting<string>('lang'), 1000),
        withTimeout(presence.getSetting<boolean>('privacy'), 1000),
        withTimeout(presence.getSetting<boolean>('showThreadTitle'), 1000),
        withTimeout(presence.getSetting<boolean>('showTimestamp'), 1000),
        withTimeout(presence.getSetting<boolean>('showButtons'), 1000),
      ])

      if (typeof lang === 'string' && lang.length > 0)
        cachedSettings.lang = lang
      if (typeof privacy === 'boolean')
        cachedSettings.privacy = privacy
      if (typeof showThreadTitle === 'boolean')
        cachedSettings.showThreadTitle = showThreadTitle
      if (typeof showTimestamp === 'boolean')
        cachedSettings.showTimestamp = showTimestamp
      if (typeof showButtons === 'boolean')
        cachedSettings.showButtons = showButtons

      const targetLang = cachedSettings.lang
      const now = Date.now()
      const needsFetch = oldLang !== targetLang || !hasStrings
      const shouldTryNow = targetLang !== lastAttemptedLang || now - lastStringsAttempt > 30_000
      if (needsFetch && shouldTryNow)
        void fetchStrings(targetLang)
    }
    finally {
      refreshPromise = null
    }
  })()

  return refreshPromise
}

presence.on('UpdateData', async () => {
  if (isTabHidden())
    return

  const { href, pathname } = document.location

  if (pathname !== currentPath) {
    currentPath = pathname
    browsingTimestamp = Math.floor(Date.now() / 1000)
  }

  if (!initialized) {
    await refreshState()
    initialized = true
  }
  else if (Date.now() - lastSettingsFetch > 2000) {
    void refreshState()
  }

  if (isTabHidden())
    return

  const strings = cachedStrings
  const { privacy, showThreadTitle, showTimestamp, showButtons } = cachedSettings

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
