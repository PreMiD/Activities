import { Assets, getTimestamps, ActivityType } from 'premid'

// Discord Application ID from https://discord.com/developers/applications
const presence = new Presence({
  clientId: '1559123738698588190',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://raw.githubusercontent.com/WASABISOCUTE/music_collection/main/picture/logo.png',
}

function parseSeconds(timeStr: string | null | undefined): number {
  if (!timeStr) return 0
  const parts = timeStr
    .trim()
    .split(':')
    .map((part) => parseInt(part, 10))
  if (parts.some((n) => isNaN(n))) return 0
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1]
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2]
  }
  return 0
}

function getChapter(title: string | null): string {
  if (!title) return ''
  const cards = document.querySelectorAll<HTMLElement>('.track-card')
  for (const card of Array.from(cards)) {
    const cardTitle = card.querySelector<HTMLElement>('.track-title')?.textContent?.trim()
    if (cardTitle && (cardTitle === title || title.includes(cardTitle) || cardTitle.includes(title))) {
      const section = card.closest<HTMLElement>('.chapter-section')
      const chTitle = section?.querySelector<HTMLElement>('.chapter-title')?.textContent?.trim()
      if (chTitle) return chTitle
      if (section?.id?.startsWith('section-ch')) {
        return `Chapter ${section.id.replace('section-ch', '')}`
      }
    }
  }

  const hash = typeof window !== 'undefined' ? window.location.hash.replace('#', '') : ''
  if (hash && /^-?\d+$/.test(hash)) {
    const idx = parseInt(hash, 10)
    const cardByIndex = cards[idx]
    if (cardByIndex) {
      const section = cardByIndex.closest<HTMLElement>('.chapter-section')
      const chTitle = section?.querySelector<HTMLElement>('.chapter-title')?.textContent?.trim()
      if (chTitle) return chTitle
    }
  }

  return 'Chapter'
}

function getTrackInfo() {
  const getCleanText = (el: HTMLElement | null): string => {
    if (!el) return ''
    // 优先读取 data-original-html（openPlayer 切歌时必定更新）或当前跑马灯文字
    const origHtml = el.getAttribute('data-original-html')
    if (origHtml && origHtml.trim()) return origHtml.trim()

    const marqueeSpan = el.querySelector<HTMLElement>('.marquee-text')
    if (marqueeSpan?.textContent?.trim()) return marqueeSpan.textContent.trim()

    const direct = (el.innerText || el.textContent || '').trim()
    return direct
  }

  // 1. 优先读取每次切歌必定实时赋为当前曲目文本的 #menu-title 与 #menu-artist（无跑马灯脏数据）
  const menuTitle = document.querySelector<HTMLElement>('#menu-title')?.textContent?.trim() || ''
  const menuArtist = document.querySelector<HTMLElement>('#menu-artist')?.textContent?.trim() || ''

  // 2. 备选读取播放器与 Toast 元素
  const npTitleEl = document.querySelector<HTMLElement>('#np-title')
  const toastTitleEl = document.querySelector<HTMLElement>('#toast-title')
  const npArtistEl = document.querySelector<HTMLElement>('#np-artist')
  const toastArtistEl = document.querySelector<HTMLElement>('#toast-artist')
  const coverEl = document.querySelector<HTMLImageElement>('#toast-cover')

  let rawTitle = menuTitle
  if (!rawTitle || rawTitle === 'Title' || rawTitle === 'Track Title') {
    rawTitle = getCleanText(npTitleEl) || getCleanText(toastTitleEl)
  }

  let rawArtist = menuArtist
  if (!rawArtist || rawArtist === 'Artist' || rawArtist === 'Artist Name') {
    rawArtist = getCleanText(npArtistEl) || getCleanText(toastArtistEl)
  }

  const isPlaceholderTitle = !rawTitle || rawTitle === 'Track Title' || rawTitle === 'Title'
  const isPlaceholderArtist = !rawArtist || rawArtist === 'Artist Name' || rawArtist === 'Artist'

  const title = isPlaceholderTitle ? null : rawTitle
  const artist = isPlaceholderArtist ? '' : rawArtist
  const cover =
    coverEl?.src && coverEl.src.length > 0 && !coverEl.src.endsWith('/') && !coverEl.src.includes('undefined')
      ? coverEl.src
      : null

  const igLinkEl = document.querySelector<HTMLAnchorElement>('#menu-ig')
  const sourceUrl =
    igLinkEl && igLinkEl.style.display !== 'none' && igLinkEl.href && !igLinkEl.href.endsWith('#')
      ? igLinkEl.href
      : null

  const chapter = getChapter(title)

  return { title, artist, cover, sourceUrl, chapter }
}

presence.on('UpdateData', async () => {
  const [showButtons, showCover, showTimestamps] = await Promise.all([
    presence.getSetting<boolean>('buttons'),
    presence.getSetting<boolean>('cover'),
    presence.getSetting<boolean>('timestamps'),
  ])

  const { title, artist, cover, sourceUrl, chapter } = getTrackInfo()
  const playBtn = document.querySelector('#play-pause-btn')
  const isPlaying =
    playBtn?.classList.contains('is-playing') ||
    !!document.querySelector('#play-pause-btn .fa-pause, #toast-play-pause-btn .fa-pause')
  const isOverlayOrToastActive = !!document.querySelector('#np-overlay.active, #np-toast.active')
  const isSecretMode = document.body.classList.contains('secret-mode')

  const hasActiveTrack = Boolean(title && (isPlaying || isOverlayOrToastActive))

  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    largeImageText: 'WASABISOCUTE Music Collection',
  }

  if (hasActiveTrack && title) {
    // 正在播放或正在查看某首曲目，必须设置为 ActivityType.Listening (类型 2)，Discord 才会渲染带有滑块的音乐播放时间条（Progress Bar）而非纯文本时间码
    presenceData.type = ActivityType.Listening
    // 显示章节的地方换成 title，显示 title 的地方换成章节
    presenceData.details = title
    presenceData.state = chapter || (isSecretMode ? 'Secret Archive' : 'WASABISOCUTE Music Collection')

    presenceData.smallImageKey = isPlaying ? Assets.Play : Assets.Pause
    presenceData.smallImageText = isPlaying ? 'Playing' : 'Paused'

    if (showCover !== false && cover) {
      presenceData.largeImageKey = cover
      presenceData.largeImageText = title
    }

    // 播放时间条：同时提供 startTimestamp 与 endTimestamp，Discord 会显示为动态播放时间进度条
    if (isPlaying && showTimestamps !== false) {
      const currentTime = parseSeconds(document.querySelector('#time-current')?.textContent)
      const duration = parseSeconds(document.querySelector('#time-total')?.textContent)

      if (duration > 0) {
        if (typeof getTimestamps === 'function') {
          const [start, end] = getTimestamps(currentTime, duration)
          presenceData.startTimestamp = start
          presenceData.endTimestamp = end
        } else {
          const now = Math.floor(Date.now() / 1000)
          const start = now - currentTime
          presenceData.startTimestamp = start
          presenceData.endTimestamp = start + duration
        }
      }
    }
  } else {
    // 处于主页（Viewing the home page）
    presenceData.details = 'Viewing the home page'
    presenceData.state = isSecretMode ? 'Secret Archive' : 'WASABISOCUTE Music Collection'
  }

  // 按钮交互：让用户点击后可以直接打开网站一起听
  if (showButtons !== false) {
    const baseUrl = 'https://wasabisocute.github.io/music_collection/'
    const currentUrl =
      typeof window !== 'undefined' && window.location.href.startsWith('http')
        ? window.location.href
        : baseUrl

    if (hasActiveTrack && title) {
      presenceData.buttons = [
        {
          label: 'Listen Along',
          url: currentUrl,
        },
      ]

      if (sourceUrl) {
        presenceData.buttons.push({
          label: 'Track Source',
          url: sourceUrl,
        })
      } else {
        presenceData.buttons.push({
          label: 'Music Collection',
          url: 'https://wasabisocute.github.io/music_collection/',
        })
      }
    } else {
      presenceData.buttons = [
        {
          label: 'Open Collection',
          url: 'https://wasabisocute.github.io/music_collection/',
        },
      ]
    }
  }

  if (presenceData.details) {
    presence.setActivity(presenceData)
  } else {
    presence.clearActivity()
  }
})



