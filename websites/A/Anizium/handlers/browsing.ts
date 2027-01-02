import type { LocaleStrings } from '../constants.js'
import type { AniziumSettings } from '../types.js'
import { Assets } from 'premid'
import { GENRE_MAP } from '../constants.js'
import { ActivityAssets } from '../types.js'
import {
  buildCanonicalUrl,
  parseCleanDocumentTitle,
  readElementImage,
  truncate,
} from '../utils.js'

export function handleBrowsingRoute(
  presenceData: PresenceData,
  pathname: string,
  params: URLSearchParams,
  settings: AniziumSettings,
  t: LocaleStrings,
): void {
  switch (pathname) {
    case '/': {
      presenceData.details = 'Anizium'
      presenceData.state = t.home
      break
    }

    case '/animes': {
      presenceData.smallImageKey = Assets.Reading
      presenceData.smallImageText = t.browsing
      presenceData.details = 'Anizium'

      const platform = params.get('platform') || 'favorite'
      if (platform === 'imdb')
        presenceData.state = t.animesImdb
      else if (platform === 'all')
        presenceData.state = t.animesAll
      else
        presenceData.state = t.animesTop
      break
    }

    case '/catalog': {
      presenceData.smallImageKey = Assets.Reading
      presenceData.smallImageText = t.browsing
      presenceData.details = 'Anizium'

      const catalogType = params.get('type')
      const catalogId = params.get('id')

      if (catalogType === 'genre' && catalogId) {
        const genreName = GENRE_MAP[catalogId]
        presenceData.state = genreName
          ? t.catalogGenre(genreName)
          : t.catalogDefault
      }
      else if (catalogId === 'series') {
        presenceData.state = t.catalogSeries
      }
      else if (catalogId === 'movie') {
        presenceData.state = t.catalogMovies
      }
      else {
        presenceData.state = t.catalogDefault
      }
      break
    }

    case '/search': {
      presenceData.smallImageKey = Assets.Search
      presenceData.smallImageText = t.searching
      presenceData.details = t.searching

      const query = params.get('value')?.trim()
      presenceData.state = query
        ? `"${truncate(query, 100)}"`
        : '...'
      break
    }

    case '/calendar': {
      presenceData.smallImageKey = Assets.Reading
      presenceData.smallImageText = t.browsing
      presenceData.details = 'Anizium'

      const calendarInfo = document.querySelector('#calendar_info')?.textContent ?? ''
      const isUpcoming4k = params.get('status') === 'upcoming_4k' || calendarInfo.includes('4K')

      presenceData.state = isUpcoming4k
        ? t.calendarUpcoming4k
        : t.calendarSeasonal
      break
    }

    case '/anime-request': {
      presenceData.details = t.requestHeader

      const activeModal = document.querySelector('.swal2-popup.swal2-show #swal2-input, .swal2-popup.swal2-show input')
      if (activeModal) {
        presenceData.smallImageKey = Assets.Writing
        presenceData.state = t.requestCreating
        break
      }

      const searchQuery = params.get('search')?.trim()
      if (searchQuery) {
        presenceData.smallImageKey = Assets.Search
        presenceData.smallImageText = t.searching
        presenceData.state = t.requestSearching(truncate(searchQuery, 80))
        break
      }

      const status = params.get('status') || 'waiting'
      if (status === 'processing') {
        presenceData.state = t.requestProcessing
        break
      }
      if (status === 'added') {
        presenceData.state = t.requestAdded
        break
      }

      const cards = document.querySelectorAll<HTMLDivElement>('#table > .col-md-3')
      const firstRank = cards[0]?.querySelector('.bg-secondary')?.textContent?.trim().replace('#', '')
      const lastRank = cards[cards.length - 1]?.querySelector('.bg-secondary')?.textContent?.trim().replace('#', '')

      presenceData.state = (firstRank && lastRank)
        ? t.requestRange(firstRank, lastRank)
        : t.requestWaiting
      break
    }

    case '/studio': {
      presenceData.smallImageKey = Assets.Reading
      presenceData.smallImageText = t.browsing
      presenceData.details = 'Anizium'

      if (settings.showPosters) {
        const studioLogo = readElementImage('#studio_logo')
        if (studioLogo)
          presenceData.largeImageKey = studioLogo
      }

      const studioName = parseCleanDocumentTitle()
      presenceData.state = (studioName && studioName !== 'Stüdyo' && studioName !== 'Studio')
        ? t.studioNamed(studioName)
        : t.studioDefault

      if (settings.showButtons && params.get('id')) {
        const studioUrl = buildCanonicalUrl('/studio', ['id'])
        presenceData.largeImageUrl = studioUrl
        presenceData.buttons = [
          {
            label: t.buttonViewStudio,
            url: studioUrl,
          },
        ]
      }
      break
    }

    case '/premium': {
      presenceData.smallImageKey = Assets.Reading
      presenceData.details = 'Anizium'

      const donationPopup = document.querySelector<HTMLElement>('#donationPopup')
      const modalTitle = document.querySelector('h2.swal2-title')?.textContent?.trim()

      if (donationPopup && window.getComputedStyle(donationPopup).display === 'flex')
        presenceData.state = t.premiumDonation
      else if (modalTitle && /Hediye|Gift/i.test(modalTitle))
        presenceData.state = t.premiumGift
      else
        presenceData.state = t.premiumPlans
      break
    }

    case '/pay/process':
    case '/pay/callback':
    case '/pay/loading': {
      presenceData.details = 'Anizium'
      presenceData.state = t.payment
      break
    }

    case '/account': {
      presenceData.smallImageKey = ActivityAssets.Settings
      presenceData.details = 'Anizium'

      const target = document.querySelector<HTMLButtonElement>('button[class-id="accountMenu"].active')?.dataset.bsTarget
      presenceData.state = (target && t.accountTabs[target]) || t.accountDefault
      break
    }

    case '/profiles': {
      presenceData.details = 'Anizium'
      presenceData.state = t.profiles
      break
    }

    case '/avatar-list': {
      presenceData.details = 'Anizium'
      presenceData.state = t.avatars
      break
    }

    case '/favorite-list': {
      presenceData.smallImageKey = Assets.Viewing
      presenceData.details = 'Anizium'
      presenceData.state = t.favorites
      break
    }

    case '/watch-list': {
      presenceData.smallImageKey = Assets.Viewing
      presenceData.details = 'Anizium'
      presenceData.state = t.watchList
      break
    }

    case '/watched-list': {
      presenceData.smallImageKey = Assets.Viewing
      presenceData.details = 'Anizium'
      presenceData.state = t.watchedList
      break
    }

    case '/ticket': {
      presenceData.smallImageKey = Assets.Reading
      presenceData.details = 'Anizium'
      presenceData.state = t.ticket
      break
    }

    case '/support': {
      presenceData.smallImageKey = Assets.Reading
      presenceData.details = 'Anizium'
      presenceData.state = t.support
      break
    }

    case '/app': {
      presenceData.details = 'Anizium'
      presenceData.state = t.apps
      break
    }

    case '/partner': {
      presenceData.details = 'Anizium'
      presenceData.state = t.partners
      break
    }

    case '/privacy-policy': {
      presenceData.smallImageKey = Assets.Reading
      presenceData.details = 'Anizium'
      presenceData.state = t.privacyPolicy
      break
    }

    case '/comment-policy': {
      presenceData.smallImageKey = Assets.Reading
      presenceData.details = 'Anizium'
      presenceData.state = t.commentPolicy
      break
    }

    case '/tos': {
      presenceData.smallImageKey = Assets.Reading
      presenceData.details = 'Anizium'
      presenceData.state = t.tos
      break
    }

    case '/login': {
      presenceData.details = 'Anizium'
      presenceData.state = t.login
      break
    }

    case '/register': {
      presenceData.details = 'Anizium'
      presenceData.state = t.register
      break
    }

    case '/forgot': {
      presenceData.details = 'Anizium'
      presenceData.state = t.forgot
      break
    }

    default: {
      presenceData.details = 'Anizium'
      presenceData.state = t.pageDefault
      break
    }
  }
}
