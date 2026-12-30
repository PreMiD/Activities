const presence = new Presence({
  clientId: '1581098431576023154',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/I/Instant-Gaming/assets/logo.png',
}

const PRIVATE_PAGES = new Set([
  'cartPage',
  'redeem',
  'lostpassword',
  'contact',
  'history',
  'partnership',
  'account',
  'wishlist',
  'userDashboard',
  'userLibrary',
  'userAchievements',
  'userFriends',
  'userReviews',
])

function isHomePath(): boolean {
  return /^\/[a-z]{2}\/?$/i.test(document.location.pathname)
}

function getPageType(): string | null {
  const cls = Array.from(document.body?.classList ?? []).find(c => c.startsWith('act-'))
  const type = cls
    ? cls.slice('act-'.length)
    : null

  if (type === 'home' && !isHomePath()) {
    const isSearch = document.body.classList.contains('search-home')
      || document.querySelector('main.main-content .search-new') !== null
    return isSearch ? 'search' : null
  }

  return type
}

function getText(selector: string): string | undefined {
  return document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() || undefined
}

function getTexts(selector: string): string[] {
  return Array.from(document.querySelectorAll(selector))
    .map(e => e.textContent?.replace(/\s+/g, ' ').trim() ?? '')
    .filter(Boolean)
}

function getMeta(selector: string): string | undefined {
  return document.querySelector<HTMLMetaElement>(selector)?.content?.trim() || undefined
}

function getPageTitle(): string | undefined {
  return getText('main.main-content h1')
    || document.title.replace(/\s*[-|–]\s*Instant Gaming.*$/i, '').trim()
    || undefined
}

function getCategoryTitle(): string | undefined {
  return getText('main.main-content h1')
    || getTexts('.added-tags ul.selected-tags li a span').slice(0, 3).join(', ')
    || getText('header nav ul.trendings a.links.selected')
    || getPageTitle()
}

function getProductPrice(): string | undefined {
  const displayed = getText('section.panel-container .panel.item.wide .amount .total')
  if (displayed)
    return displayed

  const price = getMeta('meta[itemprop="price"]')
  const currency = getMeta('meta[itemprop="priceCurrency"]')
  return price
    ? `${price} ${currency ?? ''}`.trim()
    : undefined
}

function getProfileAvatar(): string | undefined {
  const img = document.querySelector<HTMLImageElement>('.avatar-panel .user-avatar img.ig-avatar')
  const src = img?.dataset.src || img?.src
  if (!src || /\.svg(?:$|\?)/i.test(src))
    return undefined
  return new URL(src, document.location.origin).href
}

function getPageUrl(): string {
  return `${document.location.origin}${document.location.pathname}`
}

presence.on('UpdateData', async () => {
  const [privacy, showButtons, showCover, strings] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('buttons'),
    presence.getSetting<boolean>('cover'),
    presence.getStrings({
      browsing: 'general.browsing',
      viewHome: 'general.viewHome',
      viewPage: 'general.viewPage',
      viewAProduct: 'general.viewAProduct',
      viewCategory: 'general.viewCategory',
      viewProfile: 'general.viewProfile',
      viewAProfile: 'general.viewAProfile',
      viewAGame: 'general.viewAGame',
      searchFor: 'general.searchFor',
      readingArticle: 'general.readingArticle',
      readingAnArticle: 'general.readingAnArticle',
      buttonViewPage: 'general.buttonViewPage',
      buttonViewProfile: 'general.buttonViewProfile',
      buttonReadArticle: 'general.buttonReadArticle',
    }),
  ])

  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  const pageType = getPageType()

  if (pageType && PRIVATE_PAGES.has(pageType)) {
    presenceData.details = strings.browsing
  }
  else {
    switch (pageType) {
      case 'home': {
        presenceData.details = strings.viewHome
        break
      }

      case 'product': {
        const title = getText('h1.game-title') ?? getMeta('meta[itemprop="name"]')
        if (!title) {
          presenceData.details = strings.browsing
          break
        }
        if (privacy) {
          presenceData.details = strings.viewAProduct
          break
        }

        presenceData.details = title
        presenceData.state = [
          getMeta('meta[itemprop="gamePlatform"]'),
          getProductPrice(),
        ].filter(Boolean).join(' • ') || undefined
        presenceData.smallImageKey = ActivityAssets.Logo
        presenceData.smallImageText = strings.viewAProduct
        if (showCover)
          presenceData.largeImageKey = getMeta('meta[property="og:image"]') ?? ActivityAssets.Logo
        presenceData.buttons = [
          {
            label: strings.buttonViewPage,
            url: getPageUrl(),
          },
        ]
        break
      }

      case 'search': {
        const params = new URLSearchParams(document.location.search)
        const query = (params.get('query') || params.get('q'))?.trim()
          || document.querySelector<HTMLInputElement>('#ig-header-search-box-input')?.value.trim()

        if (privacy) {
          presenceData.details = strings.browsing
        }
        else if (query) {
          presenceData.details = strings.searchFor
          presenceData.state = query
        }
        else {
          presenceData.details = strings.viewPage
          presenceData.state = getPageTitle()
        }
        break
      }

      case 'user_profile': {
        const nickname = getText('.avatar-panel .user-nickname')
        if (!nickname) {
          presenceData.details = strings.browsing
          break
        }
        if (privacy) {
          presenceData.details = strings.viewAProfile
          break
        }

        presenceData.details = strings.viewProfile
        presenceData.state = nickname
        presenceData.buttons = [
          {
            label: strings.buttonViewProfile,
            url: getPageUrl(),
          },
        ]
        if (showCover)
          presenceData.largeImageKey = getProfileAvatar() ?? ActivityAssets.Logo
        presenceData.smallImageKey = ActivityAssets.Logo
        break
      }

      case 'blog': {
        presenceData.details = strings.viewPage
        presenceData.state = getPageTitle()
        break
      }

      case 'blogArticle': {
        const title = getText('article.article-details h1.title') ?? getMeta('meta[property="og:title"]')
        if (!title) {
          presenceData.details = strings.browsing
          break
        }
        if (privacy) {
          presenceData.details = strings.readingAnArticle
          break
        }

        presenceData.details = strings.readingArticle
        presenceData.state = title
        presenceData.smallImageKey = ActivityAssets.Logo
        if (showCover)
          presenceData.largeImageKey = getMeta('meta[property="og:image"]') ?? ActivityAssets.Logo
        presenceData.buttons = [
          {
            label: strings.buttonReadArticle,
            url: getPageUrl(),
          },
        ]
        break
      }

      case 'category': {
        presenceData.details = strings.viewCategory
        presenceData.state = getCategoryTitle()
        break
      }

      case 'subHome':
      case 'topsales': {
        presenceData.details = strings.viewCategory
        presenceData.state = getPageTitle()
        break
      }

      default: {
        presenceData.details = strings.viewPage
        presenceData.state = getPageTitle()
        break
      }
    }
  }

  if (!showButtons || privacy)
    delete presenceData.buttons
  if (presenceData.largeImageKey === presenceData.smallImageKey)
    delete presenceData.smallImageKey

  if (presenceData.details)
    presence.setActivity(presenceData)
  else presence.clearActivity()
})
