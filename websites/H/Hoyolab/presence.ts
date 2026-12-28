const presence = new Presence({
  clientId: '836534947170353173',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

async function getStrings() {
  return presence.getStrings(
    {
      readingArticle: 'general.readingArticle',
      view: 'general.view',
      viewingList: 'general.viewList',
      viewingUser: 'general.viewUser',
      viewingHomepage: 'general.viewHome',
      searchingFor: 'general.searchFor',
      viewProfileButton: 'general.buttonViewProfile',
      readArticleButton: 'general.buttonReadArticle',
      viewWikiButton: 'general.buttonViewWiki',
    },

  )
}

presence.on('UpdateData', async () => {
  const strings = await getStrings()
  const circleName: Record<number, string> = {
    1: 'Honkai Impact 3rd',
    2: 'Genshin Impact',
    4: 'Tears of Themis',
    5: 'HoYoLAB',
    6: 'Honkai: Star Rail',
    8: 'Zenless Zone Zero',
    9: 'Honkai: Nexus Anima',
    10: 'Petit Planet',
  }
  const circleTabName: Record<number, string> = {
    // Genshin Impact
    27: 'Official posts',
    28: 'Player guides',
    29: 'Fan arts',
    30: 'the Tavern',
    100: 'Help',
    // Honkai Impact 3rd
    31: 'Official posts',
    32: 'Player guides',
    33: 'Fan arts',
    34: 'the Hyperion',
    // Tears of Themis
    35: 'Official posts',
    36: 'Player guides',
    37: 'Fan arts',
    38: 'the Law Firm',
    // Honkai: Star Rail
    39: 'Official posts',
    40: 'Player guides',
    41: 'Fan arts',
    42: 'the Astral Express',
    101: 'Help',
    // Zenless Zone Zero
    46: 'the Coff Cafe',
    47: 'Official posts',
    48: 'Fan arts',
    49: 'Player guides',
    102: 'Help',
    // Honkai: Nexus Anima
    90001: 'Nexus Hall',
    90002: 'Official posts',
    // Petit Planet
    100001: 'Galactic Bazaar',
    100002: 'Official posts',
    100003: 'Social Hub',

    // HoYoLAB
    43: 'Official posts',
    44: 'the LAB',
  }
  const accountCenterState: Record<string, string> = {
    postList: 'Posts',
    collectionList: 'Collections',
    replyList: 'Comments',
    favList: 'Favorites',
    topicList: 'Topics',
    followList: 'Following',
    fanList: 'Followers',
  }
  const homepageName: Record<string, string> = {
    timeline: 'Following',
    events: 'Events',
  }
  const presenceData: PresenceData = {
    largeImageKey: 'https://cdn.rcd.gg/PreMiD/websites/H/Hoyolab/assets/logo.png',
    startTimestamp: browsingTimestamp,
  }

  const { hostname } = document.location
  const pathList = document.location.pathname.split('/').filter(Boolean)

  // HoYoWiki
  if (hostname === 'wiki.hoyolab.com') {
    const wikiPath = document.querySelector<HTMLElement>('nav.bread-crumb > div:nth-child(2) > span')?.textContent?.trim()
    const wikiGame = document.querySelector('span.c-selector-btn-name')?.textContent?.trim()
    switch (pathList[2]) {
      case 'home': {
        presenceData.details = 'Browsing HoYoWiki'
        presenceData.state = wikiGame
        break
      }
      case 'aggregate': {
        presenceData.details = wikiPath
          ? `${wikiPath} | HoYoWiki`
          : 'Browsing HoYoWiki'
        presenceData.state = wikiGame
        break
      }
      case 'entry': {
        const wikiUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content
        presenceData.details = wikiPath
          ? `${wikiPath} | HoYoWiki`
          : 'Browsing HoYoWiki'
        presenceData.state = document.querySelector<HTMLElement>('nav.bread-crumb > div:nth-child(3) > span')?.textContent?.trim()
        presenceData.largeImageKey = document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content
        presenceData.smallImageKey = document.querySelector<HTMLImageElement>('.detail-header-cover-name-elementals-wrapper img, .detail-header-cover-name-elemental-wrapper img')?.currentSrc
        presenceData.buttons = [
          {
            label: strings.viewWikiButton,
            url: `${wikiUrl}`,
          },
        ]
        break
      }
    }

    if (presenceData.details) {
      presence.setActivity(presenceData)
    }
    else {
      presence.clearActivity()
    }
    return
  }

  // HoYoLAB
  switch (pathList[0]) {
    case 'home': {
      if (!pathList[1]) {
        presenceData.details = `${strings.viewingHomepage}`
      }
      else {
        presenceData.details = `${strings.view} ${
          homepageName[pathList[1]]
        }`
      }
      break
    }
    case 'circles': {
      presenceData.details = `${circleName[Number.parseInt(pathList[1]!)]} Circle`
      presenceData.state = `Scrolling through ${
        circleTabName[Number.parseInt(pathList[2]!)]
      }`
      break
    }
    case 'accountCenter': {
      const username = document.querySelector('span.user-basic-nickname')?.textContent?.trim()

      presenceData.details = `${strings.view} ${username}`
      presenceData.state = `${accountCenterState[pathList[1]!]}`
      const accountId = new URLSearchParams(location.search).get('id')
      presenceData.buttons = [
        {
          label: strings.viewProfileButton,
          url: `https://www.hoyolab.com/accountCenter/postList?id=${accountId}`,
        },
      ]

      break
    }
    case 'setting': {
      presenceData.details = `${strings.view} Account settings`
      break
    }
    case 'search': {
      presenceData.details = `${strings.searchingFor} ${new URLSearchParams(
        location.search,
      ).get('keyword')}`
      break
    }
    case 'article': {
      presenceData.details = document.querySelector('div.mhy-article-page__body h1')?.textContent?.trim()
      presenceData.state = document.querySelector('p.mhy-user-info__nickname')?.textContent?.trim()
      presenceData.buttons = [
        {
          label: strings.readArticleButton,
          url: `https://www.hoyolab.com/article/${pathList[1]}`,
        },
      ]
      break
    }
    case 'topicDetail': {
      const topicTitle = document
        .querySelector('div.mhy-topic-basic-title-text')
        ?.textContent
        ?.replaceAll('\n', '')
        .trimEnd()

      presenceData.details = `Viewing Topic: ${topicTitle}`
      break
    }
    case 'newArticle': {
      presenceData.details = 'Creating a new article'
      break
    }
  }

  presence.setActivity(presenceData)
})
