import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1375776178568429631',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/C/Cripsum.com/assets/logo.jpeg',
}

// Keeps a stable start time while the same waiting state lasts (matchmaking, rooms waiting for players)
let timerKey = ''
let timerStart = browsingTimestamp

function timestampFor(key: string) {
  if (timerKey !== key) {
    timerKey = key
    timerStart = Math.floor(Date.now() / 1000)
  }
  return timerStart
}

function isShown(selector: string) {
  const element = document.querySelector<HTMLElement>(selector)
  return !!element && !element.hidden
}

function getText(selector: string) {
  return document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() || undefined
}

// The duel side headers contain the avatar, rank and badges next to the name: keep only the name
function getDuelPlayerName(selector: string) {
  const header = document.querySelector(selector)
  if (!header)
    return undefined
  const clone = header.cloneNode(true) as Element
  for (const element of clone.querySelectorAll('.d2-hpfp, .d2-pill, .d2-badge-s, .d2-ps'))
    element.remove()
  return clone.textContent?.replace(/\s+/g, ' ').trim() || undefined
}

// "Tentativo 2/6" or "Guess 2/6": only the numbers are used, so the text follows the PreMiD language
function getAttempt(selector: string) {
  const match = getText(selector)?.match(/(\d+)\s*\/\s*(\d+)/)
  return match
    ? { current: match[1]!, max: match[2]! }
    : undefined
}

async function getStrings() {
  return presence.getStrings({
    openingLootbox: 'cripsum.openingLootbox',
    justPulled: 'cripsum.justPulled',
    testingLuck: 'cripsum.testingLuck',
    readingArticle: 'general.reading',
    readArticle: 'general.buttonReadArticle',
    userProfile: 'general.viewAProfile',
    lookingAtProfile: 'cripsum.lookingAtProfile',
    profile: 'cripsum.profile',
    stalkingProfiles: 'cripsum.stalkingProfiles',
    visitProfile: 'general.buttonViewProfile',
    viewPage: 'general.buttonViewPage',
    watchingEdit: 'general.watching',
    watchingEdits: 'cripsum.watchingEdits',
    listeningToTrack: 'cripsum.listeningToTrack',
    editsGallery: 'cripsum.editsGallery',
    choosingEdit: 'cripsum.choosingEdit',
    duelLobby: 'cripsum.duelLobby',
    searchingOpponent: 'cripsum.searchingOpponent',
    inLobby: 'cripsum.inLobby',
    playNow: 'cripsum.playNow',
    matchEnded: 'cripsum.matchEnded',
    spectating: 'cripsum.spectating',
    vsOpponent: 'cripsum.vsOpponent',
    room: 'cripsum.room',
    opponent: 'cripsum.opponent',
    waitingOpponent: 'cripsum.waitingOpponent',
    inArena: 'cripsum.inArena',
    watchingReplay: 'cripsum.watchingReplay',
    buildingTeam: 'cripsum.buildingTeam',
    climbingTower: 'cripsum.climbingTower',
    highestFloor: 'cripsum.highestFloor',
    duelSeason: 'cripsum.duelSeason',
    matchSummary: 'cripsum.matchSummary',
    godoLobby: 'cripsum.godoLobby',
    lookingForRoom: 'cripsum.lookingForRoom',
    cardsInHand: 'cripsum.cardsInHand',
    waitingPlayers: 'cripsum.waitingPlayers',
    spectatingGame: 'cripsum.spectatingGame',
    atTheTable: 'cripsum.atTheTable',
    guessCount: 'cripsum.guessCount',
    solvedIn: 'cripsum.solvedIn',
    guessed: 'cripsum.guessed',
    outOfGuesses: 'cripsum.outOfGuesses',
    exploringGoonland: 'cripsum.exploringGoonland',
    animeGirlQuiz: 'cripsum.animeGirlQuiz',
    goonGenerator: 'cripsum.goonGenerator',
    smashOrPass: 'cripsum.smashOrPass',
    waifuArena: 'cripsum.waifuArena',
    wikiMainPage: 'general.wikiMainPage',
    search: 'general.search',
    viewCategory: 'general.viewCategory',
    writingArticle: 'cripsum.writingArticle',
    viewProduct: 'general.viewProduct',
    downloadingItem: 'cripsum.downloadingItem',
    checkingOut: 'cripsum.checkingOut',
    buyingItem: 'cripsum.buyingItem',
    giftingItem: 'cripsum.giftingItem',
    justBought: 'cripsum.justBought',
    buyingShards: 'cripsum.buyingShards',
    godosShop: 'cripsum.godosShop',
    shopShowcase: 'cripsum.shopShowcase',
    shopCatalog: 'cripsum.shopCatalog',
    shopSets: 'cripsum.shopSets',
    viewingCosmetic: 'cripsum.viewingCosmetic',
    viewingSet: 'cripsum.viewingSet',
    cosmeticsLab: 'cripsum.cosmeticsLab',
    tryingCosmetics: 'cripsum.tryingCosmetics',
    leaderboard: 'cripsum.leaderboard',
    lookingAtLeaderboard: 'cripsum.lookingAtLeaderboard',
    viewingLeaderboard: 'cripsum.viewingLeaderboard',
    friends: 'cripsum.friends',
    managingFriends: 'cripsum.managingFriends',
    privateChat: 'cripsum.privateChat',
    chattingPrivately: 'cripsum.chattingPrivately',
    chattingWith: 'cripsum.chattingWith',
    inbox: 'cripsum.inbox',
    readingNotifications: 'cripsum.readingNotifications',
    readingMail: 'cripsum.readingMail',
    inTicket: 'cripsum.inTicket',
    ticketOpen: 'cripsum.ticketOpen',
    ticketClosed: 'cripsum.ticketClosed',
    browsingTickets: 'cripsum.browsingTickets',
    lookingAtRewind: 'cripsum.lookingAtRewind',
    lookingAtSharedRewind: 'cripsum.lookingAtSharedRewind',
    lore: 'cripsum.lore',
    readingLore: 'cripsum.readingLore',
    esports: 'cripsum.esports',
    view: 'general.view',
    botDashboard: 'cripsum.botDashboard',
    configuringBot: 'cripsum.configuringBot',
    apiDocs: 'cripsum.apiDocs',
    readingDocs: 'cripsum.readingDocs',
    aura: 'cripsum.aura',
    checkingAura: 'cripsum.checkingAura',
    serviceStatus: 'cripsum.serviceStatus',
    checkingStatus: 'cripsum.checkingStatus',
    gettingFlashbanged: 'cripsum.gettingFlashbanged',
    maintenance: 'cripsum.maintenance',
    waitingMaintenance: 'cripsum.waitingMaintenance',
    bioPages: 'cripsum.bioPages',
    exploringBios: 'cripsum.exploringBios',
    editingBio: 'cripsum.editingBio',
    claimingName: 'cripsum.claimingName',
    collectionProgress: 'cripsum.collectionProgress',
    achievements: 'cripsum.achievements',
    unlockedAchievements: 'cripsum.unlockedAchievements',
    huntingAchievements: 'cripsum.huntingAchievements',
    downloads: 'cripsum.downloads',
    downloadingStuff: 'cripsum.downloadingStuff',
    store: 'general.store',
    buyingStuff: 'cripsum.buyingStuff',
    applyingForTeam: 'cripsum.applyingForTeam',
    sellingSoul: 'cripsum.sellingSoul',
    applyForTeam: 'cripsum.applyForTeam',
    profileEditor: 'cripsum.profileEditor',
    editingProfile: 'cripsum.editingProfile',
    editorProfile: 'cripsum.editorProfile',
    editorSections: 'cripsum.editorSections',
    editorAppearance: 'cripsum.editorAppearance',
    editorCosmetics: 'cripsum.editorCosmetics',
    editorMusic: 'cripsum.editorMusic',
    aboutUs: 'cripsum.aboutUs',
    lookingAtTeam: 'cripsum.lookingAtTeam',
    authentication: 'cripsum.authentication',
    signingUp: 'cripsum.signingUp',
    loggingIn: 'cripsum.loggingIn',
    verifyingAccount: 'cripsum.verifyingAccount',
    recoveringPassword: 'cripsum.recoveringPassword',
    donations: 'cripsum.donations',
    supportingCripsum: 'cripsum.supportingCripsum',
    gambling: 'cripsum.gambling',
    gamblingAway: 'cripsum.gamblingAway',
    merch: 'cripsum.merch',
    buyingMerch: 'cripsum.buyingMerch',
    legalStuff: 'cripsum.legalStuff',
    readingRules: 'cripsum.readingRules',
    support: 'cripsum.support',
    lookingForHelp: 'cripsum.lookingForHelp',
    notFound: 'cripsum.notFound',
    lookingForNothing: 'cripsum.lookingForNothing',
    quandel57: 'cripsum.quandel57',
    lookingAtQuandel: 'cripsum.lookingAtQuandel',
    topRimasti: 'cripsum.topRimasti',
    lookingAtRimasti: 'cripsum.lookingAtRimasti',
    shitposts: 'cripsum.shitposts',
    lookingAtShitposts: 'cripsum.lookingAtShitposts',
    globalChat: 'cripsum.globalChat',
    chatting: 'cripsum.chatting',
    inventory: 'cripsum.inventory',
    lookingAtInventory: 'cripsum.lookingAtInventory',
    missions: 'cripsum.missions',
    grindingMissions: 'cripsum.grindingMissions',
    banned: 'cripsum.banned',
    skillIssue: 'cripsum.skillIssue',
    settings: 'cripsum.settings',
    messingSetting: 'cripsum.messingSetting',
    adminPanel: 'cripsum.adminPanel',
    inAdminPanel: 'cripsum.inAdminPanel',
    exploringHomepage: 'cripsum.exploringHomepage',
    welcomeToSite: 'cripsum.welcomeToSite',
    exploringCripsum: 'cripsum.exploringCripsum',
    lookingForSecrets: 'cripsum.lookingForSecrets',
  })
}

presence.on('UpdateData', async () => {
  const strings = await getStrings()

  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  const { pathname, href, hostname } = document.location
  const path = pathname.toLowerCase()
  // Path parts without the .php extension, e.g. /it/duelli/arena.php -> ['it', 'duelli', 'arena']
  const segments = path.split('/').filter(Boolean).map(segment => segment.replace(/\.php$/, ''))
  const hasSegment = (...names: string[]) => names.some(name => segments.includes(name))
  // First part of the path after the language, e.g. /it/download/godocraft -> 'download'
  const page = segments[0] === 'it' || segments[0] === 'en'
    ? segments[1]
    : segments[0]
  const segmentAfter = (name: string) => {
    const index = segments.indexOf(name)
    return index === -1
      ? undefined
      : segments[index + 1]
  }
  const isBioSubdomain = /^bio(?:-prova)?\./.test(hostname)
  const profileUsername = getText('.bio-username')
  // Profile editor (edit-profile and bio.cripsum.com/editor): the active area in the side rail
  const editorTabs: Record<string, string> = {
    profile: strings.editorProfile,
    sections: strings.editorSections,
    appearance: strings.editorAppearance,
    cosmetics: strings.editorCosmetics,
    music: strings.editorMusic,
    settings: strings.settings,
  }
  const editorTab = editorTabs[document.querySelector<HTMLElement>('.pe-rail-btn.is-active[data-view]')?.dataset.view ?? '']
  const withEditorTab = (text: string) => editorTab
    ? `${text} - ${editorTab}`
    : text

  // Profiles also live on custom aliases (cripsum.com/<alias>) and on bio.cripsum.com/<name>
  if (profileUsername || path.includes('/u/') || path.includes('/user/') || path.includes('/profile/')) {
    presenceData.smallImageKey = Assets.Search
    presenceData.details = strings.userProfile

    presenceData.state = profileUsername
      ? `${strings.lookingAtProfile} ${profileUsername} ${strings.profile}`
      : strings.stalkingProfiles

    const avatarImg = document.querySelector<HTMLImageElement>('.bio-avatar')?.src
    if (avatarImg) {
      presenceData.largeImageKey = avatarImg
    }

    presenceData.buttons = [
      { label: strings.visitProfile, url: href },
    ]
  }

  else if (isBioSubdomain) {
    presenceData.details = strings.bioPages

    if (hasSegment('esplora')) {
      presenceData.state = strings.exploringBios
      presenceData.smallImageKey = Assets.Search
    }
    else if (hasSegment('editor')) {
      presenceData.state = withEditorTab(strings.editingBio)
      presenceData.smallImageKey = Assets.Writing
    }
    else if (hasSegment('prendi')) {
      presenceData.state = strings.claimingName
    }
    else if (hasSegment('accedi')) {
      presenceData.state = strings.loggingIn
    }
    else {
      presenceData.state = strings.exploringHomepage
    }
  }

  // Store pages come first: product slugs can contain words like godo or lootbox
  else if (page === 'download') {
    presenceData.details = strings.downloads

    // /it/download/<item> is the detail page of a single download
    const itemName = segmentAfter('download')
      ? getText('.shop-detail h1')
      : undefined
    if (itemName) {
      presenceData.state = strings.downloadingItem.replace('{{item}}', itemName)
      const itemImage = document.querySelector<HTMLImageElement>('.shop-detail__cover img')?.src
      if (itemImage)
        presenceData.largeImageKey = itemImage
    }
    else {
      presenceData.state = strings.downloadingStuff
    }
  }

  else if (page === 'checkout' || page === 'checkout-premium' || page === 'merch-checkout' || page === 'confirm') {
    presenceData.details = document.body.classList.contains('shop-theme-merch')
      ? strings.merch
      : strings.store
    presenceData.state = strings.checkingOut

    if (page === 'checkout-premium') {
      presenceData.state = document.querySelector('#optionGiftCard.is-active')
        ? strings.giftingItem.replace('{{item}}', 'Cripsum™ Premium')
        : strings.buyingItem.replace('{{item}}', 'Cripsum™ Premium')
    }
    else {
      // /it/checkout shows the product in the summary, /it/confirm in the order line
      const box = page === 'confirm'
        ? '.shop-confirm__line'
        : '.shop-summary__product'
      const itemName = getText(`${box} strong`)
      const itemImage = document.querySelector<HTMLImageElement>(`${box} img`)?.src
      const itemPrice = page === 'confirm'
        ? undefined
        : getText(`${box} span`)

      if (itemName) {
        presenceData.state = (page === 'confirm'
          ? strings.justBought
          : strings.buyingItem).replace('{{item}}', itemName)
      }
      if (itemImage)
        presenceData.largeImageKey = itemImage
      if (itemPrice) {
        presenceData.smallImageKey = Assets.Search
        presenceData.smallImageText = itemPrice
      }
    }
  }

  else if (page === 'negozio') {
    presenceData.details = strings.store

    const productName = segmentAfter('negozio')
      ? getText('.shop-product__info h1')
      : undefined
    if (productName) {
      presenceData.state = `${strings.viewProduct} ${productName}`
      const productImage = document.querySelector<HTMLImageElement>('[data-gallery-main]')?.src
      if (productImage)
        presenceData.largeImageKey = productImage
      presenceData.buttons = [
        { label: strings.viewPage, url: href },
      ]
    }
    else {
      presenceData.state = strings.buyingStuff
    }
  }

  else if (page === 'merch') {
    presenceData.details = strings.merch

    // /it/merch/<collection> and /it/merch/<collection>/<product>
    const collection = segmentAfter('merch')
    const product = collection
      ? segmentAfter(collection)
      : undefined
    const productName = product
      ? getText('.shop-product__info h1')
      : undefined
    const collectionName = collection
      ? getText('.shop-hero h1')
      : undefined

    if (productName) {
      presenceData.state = `${strings.viewProduct} ${productName}`
      const productImage = document.querySelector<HTMLImageElement>('[data-gallery-main]')?.src
      if (productImage)
        presenceData.largeImageKey = productImage
      presenceData.buttons = [
        { label: strings.viewPage, url: href },
      ]
    }
    else if (collectionName) {
      presenceData.state = `${strings.viewCategory} ${collectionName}`
    }
    else {
      presenceData.state = strings.buyingMerch
    }
  }

  else if (path.includes('lootbox') || path.includes('animazione_personaggio')) {
    presenceData.details = strings.openingLootbox
    presenceData.smallImageKey = Assets.Play

    const dropResult = document.querySelector('.gacha-card-name')?.textContent
    const avatarImg = document.querySelector<HTMLImageElement>('.card-img-godo')?.src

    if (dropResult) {
      presenceData.state = strings.justPulled.replace('{{item}}', dropResult)
      if (avatarImg)
        presenceData.largeImageKey = avatarImg
    }
    else {
      presenceData.state = strings.testingLuck
    }
  }

  else if (path.includes('cripsumpedia')) {
    presenceData.details = 'Cripsumpedia'
    const articleTitle = getText('.cp-article h1')

    if (articleTitle) {
      presenceData.smallImageKey = Assets.Reading
      presenceData.state = `${strings.readingArticle} ${articleTitle}`

      const articleImage = document.querySelector<HTMLImageElement>('.cp-side__img img')?.src
      if (articleImage) {
        presenceData.largeImageKey = articleImage
      }

      presenceData.buttons = [
        { label: strings.readArticle, url: href },
      ]
    }
    else if (hasSegment('search')) {
      presenceData.smallImageKey = Assets.Search
      presenceData.state = strings.search
    }
    else if (hasSegment('scrivi', 'editor', 'revisione')) {
      presenceData.smallImageKey = Assets.Writing
      presenceData.state = strings.writingArticle
    }
    else if (hasSegment('persone', 'people', 'eventi', 'events', 'meme', 'memes')) {
      // The heading is "<category> <small>count</small>": drop the counter
      const heading = document.querySelector('h1')?.cloneNode(true) as Element | undefined
      heading?.querySelector('small')?.remove()
      const category = heading?.textContent?.trim()
      presenceData.state = category
        ? `${strings.viewCategory} ${category}`
        : strings.wikiMainPage
    }
    else {
      presenceData.state = strings.wikiMainPage
    }
  }

  else if (path.includes('tiktokpedia')) {
    presenceData.smallImageKey = Assets.Reading
    presenceData.details = 'TikTokpedia'

    const articleTitle = document.querySelector('h1')?.textContent || document.title
    presenceData.state = `${strings.readingArticle} ${articleTitle}`

    presenceData.buttons = [
      { label: strings.readArticle, url: href },
    ]
  }

  else if (path.includes('edits')) {
    presenceData.smallImageKey = Assets.Play

    // The open edit is always in the URL (/it/edits/28): it follows the arrows and goes back to /it/edits when closed
    const editFromUrl = path.match(/\/edits\/(\d+)/)?.[1]
    const editCard = editFromUrl
      ? document.querySelector(`.edit-card[data-edit-id="${editFromUrl}"]`)
      : null

    if (editCard) {
      const title = editCard.querySelector('.character-name span')?.textContent?.trim()
      const music = editCard.querySelector('.music-info span')?.textContent?.trim()
      const editId = editCard.getAttribute('data-edit-id')
      const rpcimg = editCard.querySelector<HTMLImageElement>('.rpcimg')?.src

      presenceData.details = title
        ? `${strings.watchingEdit} ${title}`
        : strings.watchingEdits
      presenceData.state = music
        ? `🎵 ${music}`
        : strings.listeningToTrack

      if (editId && rpcimg) {
        presenceData.largeImageKey = rpcimg
      }
    }
    else {
      presenceData.details = strings.editsGallery
      presenceData.state = strings.choosingEdit
    }
  }

  else if (page === 'duelli' && hasSegment('arena', 'replay')) {
    presenceData.details = 'Cripsum Duel'
    presenceData.smallImageKey = Assets.Play

    const mode = getText('#d2-mode')
    const turn = getText('#d2-turn')
    const roomCode = getText('#d2-code')

    if (hasSegment('replay')) {
      if (mode)
        presenceData.details = `Cripsum Duel · ${mode}`
      presenceData.state = strings.watchingReplay
    }

    else if (isShown('#d2-end')) {
      presenceData.state = getText('#d2-end-t') ?? strings.matchEnded
    }

    else if (isShown('#d2-wait')) {
      presenceData.state = strings.waitingOpponent
      presenceData.startTimestamp = timestampFor(`duel-wait-${href}`)
      if (roomCode)
        presenceData.smallImageText = strings.room.replace('{{room}}', roomCode)
    }

    else if (isShown('#d2-app')) {
      const player = getDuelPlayerName('#d2-head-you')
      const opponent = getDuelPlayerName('#d2-head-foe')
      const opponentAvatar = document.querySelector<HTMLImageElement>('#d2-head-foe .d2-hpfp img')?.src

      presenceData.details = ['Cripsum Duel', mode, turn].filter(Boolean).join(' · ')

      // Spectators get the reactions bar instead of the chat
      if (isShown('#d2-react-bar')) {
        presenceData.state = strings.spectating.replace('{{p1}}', player ?? '').replace('{{p2}}', opponent ?? '')
        presenceData.smallImageKey = Assets.Viewing
      }
      else {
        presenceData.state = strings.vsOpponent.replace('{{opponent}}', opponent || strings.opponent)
        if (opponentAvatar)
          presenceData.largeImageKey = opponentAvatar
      }
    }

    else {
      presenceData.state = strings.inArena
    }
  }

  else if (page === 'duelli') {
    if (hasSegment('squadra')) {
      presenceData.details = 'Cripsum Duel'
      presenceData.state = strings.buildingTeam
    }
    else if (hasSegment('torre')) {
      presenceData.details = 'Cripsum Duel'
      const floor = getAttempt('#d2p-tw-prog b')
      presenceData.state = floor
        ? strings.highestFloor.replace('{{floor}}', `${floor.current}/${floor.max}`)
        : strings.climbingTower
    }
    else if (hasSegment('stagione')) {
      presenceData.details = 'Cripsum Duel'
      presenceData.state = strings.duelSeason
    }
    else if (hasSegment('fine')) {
      presenceData.details = 'Cripsum Duel'
      presenceData.state = strings.matchSummary
    }
    else {
      presenceData.details = strings.duelLobby

      if (document.querySelector('#d2p-search-t')) {
        presenceData.state = strings.searchingOpponent
        presenceData.startTimestamp = timestampFor('duel-queue')
      }
      else {
        presenceData.state = strings.inLobby
      }
      presenceData.buttons = [
        { label: strings.playNow, url: href },
      ]
    }
  }

  else if (page === 'godo' && hasSegment('tavolo', 'table')) {
    presenceData.details = 'GODO!'
    presenceData.smallImageKey = Assets.Play

    const roomCode = getText('#gdt-code')
    if (roomCode && roomCode !== 'GODO!')
      presenceData.smallImageText = strings.room.replace('{{room}}', roomCode)

    const cardsInHand = document.querySelectorAll('#gdt-hand .gc').length

    if (isShown('#gdt-end')) {
      presenceData.state = getText('.gdt-end-t') ?? strings.matchEnded
    }
    else if (isShown('#gdt-wait')) {
      presenceData.state = strings.waitingPlayers
      presenceData.startTimestamp = timestampFor(`godo-wait-${roomCode}`)
    }
    else if (cardsInHand > 0) {
      presenceData.state = strings.cardsInHand.replace('{{count}}', `${cardsInHand}`)
    }
    // Only seated players get the reaction button
    else if (document.querySelector('#gdt-seats')?.childElementCount && !isShown('#gdt-btn-react')) {
      presenceData.state = strings.spectatingGame
      presenceData.smallImageKey = Assets.Viewing
    }
    else {
      presenceData.state = strings.atTheTable
    }
  }

  else if (page === 'godo') {
    presenceData.details = strings.godoLobby
    presenceData.state = strings.lookingForRoom
    presenceData.buttons = [
      { label: strings.playNow, url: href },
    ]
  }

  else if (path.includes('cripsumdle') || path.includes('animespot') || path.includes('pullspot')) {
    presenceData.smallImageKey = Assets.Question

    // The answer is never shown, so the daily puzzle is not spoiled for others
    if (path.includes('cripsumdle')) {
      presenceData.details = 'Cripsumdle'
      const result = document.querySelector('#cdResult:not([hidden])')
      const attempt = getAttempt('#cdPips .cd-pips-txt')

      if (result?.classList.contains('is-win')) {
        presenceData.state = attempt
          ? strings.solvedIn.replace('{{tries}}', attempt.current).replace('{{max}}', attempt.max)
          : strings.guessed
      }
      else if (result?.classList.contains('is-loss')) {
        presenceData.state = strings.outOfGuesses
      }
      else if (attempt) {
        presenceData.state = strings.guessCount.replace('{{guess}}', attempt.current).replace('{{max}}', attempt.max)
      }
    }
    else {
      const prefix = path.includes('animespot')
        ? 'as'
        : 'ps'
      presenceData.details = path.includes('animespot')
        ? 'AnimeSpot'
        : 'PullSpot'
      const result = document.querySelector(`.${prefix}-pill`)
      const attempt = getAttempt(`[data-${prefix}-meta-left]`)

      if (result) {
        presenceData.state = result.classList.contains(`${prefix}-pill--lost`)
          ? strings.outOfGuesses
          : strings.guessed
      }
      else if (attempt) {
        presenceData.state = strings.guessCount.replace('{{guess}}', attempt.current).replace('{{max}}', attempt.max)
      }
    }
  }

  else if (path.includes('goonland')) {
    presenceData.details = 'Goonland'

    if (path.includes('anime-girl-quiz')) {
      presenceData.state = strings.animeGirlQuiz
    }
    else if (path.includes('goon-generator')) {
      presenceData.state = strings.goonGenerator
    }
    else if (path.includes('smash-or-pass')) {
      presenceData.state = strings.smashOrPass
    }
    else if (path.includes('waifu-arena')) {
      presenceData.state = strings.waifuArena
    }
    else {
      presenceData.state = strings.exploringGoonland
    }
  }

  else if (path.includes('achievement') || path.includes('obiettivi')) {
    presenceData.details = strings.achievements
    const unlocked = document.querySelector('.statUnlocked')?.textContent
    const totalAchievements = document.querySelector('.statTotal')?.textContent
    presenceData.state = unlocked
      ? strings.unlockedAchievements.replace('{{unlocked}}', unlocked).replace('{{total}}', totalAchievements ?? '')
      : strings.huntingAchievements
  }

  else if (path.includes('shop-lab')) {
    presenceData.details = strings.cosmeticsLab
    presenceData.state = strings.tryingCosmetics
  }

  else if (page === 'shop') {
    presenceData.details = strings.godosShop
    presenceData.state = strings.buyingShards

    // Active tab of the Godos Shop: showcase, cosmetics catalog, sets or shards
    const tab = document.querySelector<HTMLElement>('.sg-tab[aria-selected="true"]')?.dataset.sgTab
    const tabStates: Record<string, string> = {
      vetrina: strings.shopShowcase,
      catalogo: strings.shopCatalog,
      set: strings.shopSets,
      shards: strings.buyingShards,
    }
    if (tab && tabStates[tab])
      presenceData.state = tabStates[tab]

    // An open cosmetic or set: sets list their pieces as toggles
    const dialog = document.querySelector('#sgDialog:not([hidden])')
    const itemName = dialog?.querySelector('#sgDialogTitle')?.textContent?.replace(/\s+/g, ' ').trim()
    if (dialog && itemName) {
      presenceData.state = (dialog.querySelector('.sg-toggles')
        ? strings.viewingSet
        : strings.viewingCosmetic)
        .replace('{{item}}', itemName)
      const details = dialog.querySelector('.sg-dlg-head p')?.textContent?.trim()
      if (details) {
        presenceData.smallImageKey = Assets.Search
        presenceData.smallImageText = details
      }
    }
  }

  else if (path.includes('candidatura-chisiamo')) {
    presenceData.details = strings.applyingForTeam
    presenceData.state = strings.sellingSoul
    presenceData.buttons = [
      { label: strings.applyForTeam, url: href },
    ]
  }

  else if (path.includes('edit-profile')) {
    presenceData.details = strings.profileEditor
    presenceData.state = withEditorTab(strings.editingProfile)
    const avatarImg = document.querySelector<HTMLImageElement>('.bio-avatar')?.src
    if (avatarImg) {
      presenceData.largeImageKey = avatarImg
    }
  }

  else if (path.includes('chisiamo')) {
    presenceData.details = strings.aboutUs
    presenceData.state = strings.lookingAtTeam
  }

  else if (path.includes('accedi') || path.includes('registrati') || path.includes('login')) {
    presenceData.details = strings.authentication
    presenceData.state = path.includes('registrati')
      ? strings.signingUp
      : strings.loggingIn
  }

  else if (hasSegment('verifica-2fa', 'verifica-email', 'conferma-registrazione', 'confirm-google-password', 'google_callback')) {
    presenceData.details = strings.authentication
    presenceData.state = strings.verifyingAccount
  }

  else if (hasSegment('password-dimenticata', 'reset_password', 'imposta_password', 'salva_nuova_password', 'invia_link')) {
    presenceData.details = strings.authentication
    presenceData.state = strings.recoveringPassword
  }

  else if (path.includes('donazioni')) {
    presenceData.details = strings.donations
    presenceData.state = strings.supportingCripsum
  }

  else if (path.includes('gambling')) {
    presenceData.details = strings.gambling
    presenceData.state = strings.gamblingAway
  }

  else if (path.includes('privacy') || path.includes('tos') || hasSegment('cookie', 'chat-policy', 'opendata')) {
    presenceData.details = strings.legalStuff
    presenceData.state = strings.readingRules
  }

  else if (path.includes('supporto')) {
    presenceData.details = strings.support
    presenceData.state = strings.lookingForHelp
  }

  else if (path.includes('404')) {
    presenceData.details = strings.notFound
    presenceData.state = strings.lookingForNothing
  }

  else if (path.includes('quandel57')) {
    presenceData.details = strings.quandel57
    presenceData.state = strings.lookingAtQuandel
  }

  else if (path.includes('rimasti') || path.includes('shitpost')) {
    const isRimasti = path.includes('rimasti')
    presenceData.details = isRimasti
      ? strings.topRimasti
      : strings.shitposts
    presenceData.state = isRimasti
      ? strings.lookingAtRimasti
      : strings.lookingAtShitposts

    // An open post is shown in the viewer dialog
    const viewer = document.querySelector('dialog.cm-viewer[open]')
    if (viewer) {
      const postImage = viewer.querySelector<HTMLImageElement>('.cm-stage__img')?.src
      const postTitle = viewer.querySelector('#cmViewerTitle')?.textContent?.trim()
      if (postTitle) {
        presenceData.state = `${strings.readingArticle} ${postTitle}`
        if (postImage)
          presenceData.largeImageKey = postImage
      }
    }
  }

  else if (path.includes('global-chat')) {
    presenceData.details = strings.globalChat
    presenceData.state = strings.chatting
  }

  else if (hasSegment('chat')) {
    presenceData.details = strings.privateChat
    presenceData.state = strings.chattingPrivately

    // An open conversation shows the other user (or the group) in the header
    if (isShown('#pcConversation')) {
      const header = document.querySelector('#pcHeadName')
      const chatName = (header?.firstElementChild ?? header)?.textContent?.replace(/\s+/g, ' ').trim()
      const chatAvatar = document.querySelector<HTMLImageElement>('#pcHeadAvatar img')?.src

      if (chatName)
        presenceData.state = strings.chattingWith.replace('{{name}}', chatName)
      if (chatAvatar)
        presenceData.largeImageKey = chatAvatar
    }
  }

  else if (hasSegment('inbox')) {
    presenceData.details = strings.inbox
    presenceData.state = strings.readingNotifications

    const ticketTitle = getText('#ibReader:not([hidden]) .ib-ticket__title strong')
    const mailTitle = getText('#ibReader:not([hidden]) .ib-reader__body h2')

    if (ticketTitle) {
      presenceData.state = strings.inTicket.replace('{{title}}', ticketTitle)
      presenceData.smallImageKey = Assets.Writing
      presenceData.smallImageText = document.querySelector('#ibReader .ib-state.is-open')
        ? strings.ticketOpen
        : strings.ticketClosed
    }
    else if (mailTitle) {
      presenceData.state = strings.readingMail.replace('{{title}}', mailTitle)
      presenceData.smallImageKey = Assets.Reading
    }
    else if (document.querySelector('.ib-section.is-active[data-section="tickets"]')) {
      presenceData.state = strings.browsingTickets
    }
  }

  else if (hasSegment('amici')) {
    presenceData.details = strings.friends
    presenceData.state = strings.managingFriends
  }

  else if (hasSegment('classifica', 'leaderboard')) {
    presenceData.details = strings.leaderboard
    presenceData.state = strings.lookingAtLeaderboard

    // Active tab (e.g. Duels) and, when the tab has them, the active sub-tab (e.g. Active Season)
    const board = getText('.lb-tab.is-active span')
    const subBoard = isShown('#lbSubbar')
      ? getText('#lbSubtabs .lb-subtab.is-active')
      : undefined

    if (board) {
      presenceData.state = strings.viewingLeaderboard.replace('{{board}}', [board, subBoard].filter(Boolean).join(' · '))
    }
    if (document.querySelector('.lb-scope__btn.is-active[data-lb-scope="friends"]')) {
      presenceData.details = `${strings.leaderboard} · ${strings.friends}`
    }
  }

  else if (path.includes('inventario')) {
    presenceData.details = strings.inventory
    const progress = getText('[data-progress-pct]')
    presenceData.state = progress && progress !== '0%'
      ? strings.collectionProgress.replace('{{percent}}', progress)
      : strings.lookingAtInventory
  }

  else if (path.includes('mission')) {
    presenceData.details = strings.missions
    presenceData.state = strings.grindingMissions
  }

  else if (hasSegment('rewind')) {
    presenceData.details = 'Cripsum Rewind'
    // /rewind/<token> is a Rewind shared by someone else
    presenceData.state = segmentAfter('rewind')
      ? strings.lookingAtSharedRewind
      : strings.lookingAtRewind
  }

  else if (hasSegment('lore')) {
    presenceData.details = strings.lore
    presenceData.state = strings.readingLore
    presenceData.smallImageKey = Assets.Reading
  }

  else if (hasSegment('ohpy')) {
    presenceData.details = strings.esports

    const playerName = getText('#es-player-title')
    const teamName = getText('#es-team-title')

    if (playerName) {
      presenceData.state = `${strings.view} ${playerName}`
      const playerPhoto = document.querySelector<HTMLImageElement>('.es-phero__photo')?.src
      if (playerPhoto)
        presenceData.largeImageKey = playerPhoto
      presenceData.buttons = [
        { label: strings.viewPage, url: href },
      ]
    }
    else {
      presenceData.state = teamName
        ? `${strings.view} ${teamName}`
        : 'OHPY'
    }
  }

  else if (hasSegment('bot')) {
    presenceData.details = strings.botDashboard
    presenceData.state = strings.configuringBot
  }

  else if (hasSegment('api-docs')) {
    presenceData.details = strings.apiDocs
    presenceData.state = strings.readingDocs
    presenceData.smallImageKey = Assets.Reading
  }

  else if (hasSegment('aura')) {
    presenceData.details = strings.aura
    presenceData.state = strings.checkingAura
  }

  else if (hasSegment('status')) {
    presenceData.details = strings.serviceStatus
    presenceData.state = strings.checkingStatus
  }

  else if (hasSegment('uwu')) {
    presenceData.details = 'uwu'
    presenceData.state = strings.gettingFlashbanged
  }

  else if (path.includes('maintenance')) {
    presenceData.details = strings.maintenance
    presenceData.state = strings.waitingMaintenance
  }

  else if (path.includes('banned')) {
    presenceData.details = strings.banned
    presenceData.state = strings.skillIssue
    presenceData.largeImageKey = 'https://cdn.rcd.gg/PreMiD/websites/C/Cripsum.com/assets/0.jpeg'
  }

  else if (path.includes('impostazioni') || path.includes('notifiche-disattiva')) {
    presenceData.details = strings.settings
    presenceData.state = strings.messingSetting
  }

  else if (path.includes('admin')) {
    presenceData.details = strings.adminPanel
    presenceData.state = strings.inAdminPanel
  }

  else if (path === '/' || path.includes('home')) {
    presenceData.details = strings.exploringHomepage
    presenceData.state = strings.welcomeToSite
  }

  else {
    presenceData.details = strings.exploringCripsum
    presenceData.state = strings.lookingForSecrets
  }

  presence.setActivity(presenceData)
})
