import { ActivityType } from 'premid'

interface PathnamesType {
  name: string
  default: string
  builder: (data: PathnamesType) => Promise<any>
}

interface PathnamesMapType {
  '/': PathnamesType
  '/jogadores': PathnamesType
  'trade_modal': PathnamesType
  [key: string]: PathnamesType
}

const presence = new Presence({
  clientId: '1553389835258175488',
})

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/C/Cartinha.net/assets/logo.png',
}

const cacheConfig = {
  lastPathname: '/',
  browsingTimestamp: Math.floor(Date.now() / 1000),
  username_trade: undefined as string | undefined,
  profile_name: undefined as string | undefined,
}

function checkCacheConfig(privateMode: boolean = false) {
  const { pathname } = document.location

  if (!privateMode && cacheConfig.lastPathname !== pathname)
    cacheConfig.lastPathname = pathname

  const entryForm = document.querySelector('.entrar__form')

  if (entryForm) {
    delete cacheConfig.username_trade
    delete cacheConfig.profile_name
  }
  else if (!cacheConfig.username_trade || !cacheConfig.profile_name) {
    const pessoaNome = document.querySelector('.pessoa__nome')?.textContent?.trim()
    const pessoaApelido = document.querySelector('.pessoa__apelido')?.textContent?.trim()
    cacheConfig.username_trade = pessoaApelido
    cacheConfig.profile_name = pessoaNome
  }
}

async function defaultBuilderPage(data: PathnamesType) {
  return {
    details: data.default,
    state: null,
  }
}

async function builderPerfilPage(data: PathnamesType) {
  const [hideMe, usernameType] = await Promise.all([
    presence.getSetting<boolean>('hideMe'),
    presence.getSetting<boolean>('usernameType'),
  ])

  const presenceData: any = {
    details: data.default,
    state: null,
  }

  if (hideMe)
    return presenceData

  const username = usernameType ? cacheConfig.username_trade : cacheConfig.profile_name
  if (username)
    presenceData.state = username

  return presenceData
}

async function builderColecaoPage(data: PathnamesType) {
  const hideCardsStatus = await presence.getSetting<boolean>('hideCardsStatus')

  const presenceData: any = {
    details: data.default,
    state: null,
  }

  if (!hideCardsStatus) {
    const cardsCountElement = document.querySelector('.tela__resumo')
    const cardsCount = cardsCountElement?.textContent?.trim()
    if (cardsCount)
      presenceData.state = cardsCount
  }

  return presenceData
}

async function builderTrocaPage(data: PathnamesType) {
  const hideTradeStatus = await presence.getSetting<boolean>('hideTradeStatus')

  const presenceData: any = {
    details: data.default,
    state: null,
  }

  if (!hideTradeStatus) {
    const seals = Array.from(document.querySelectorAll('.casca__conteudo .abas__aba'))
      .slice(0, 2)
      .map(tab => tab.querySelector('.selo')?.textContent?.trim() || '0')

    while (seals.length < 2)
      seals.push('0')

    presenceData.state = `Trocas: ${seals[0]} recebidas, ${seals[1]} enviadas`
  }

  return presenceData
}

async function builderAmigosPage(data: PathnamesType) {
  const hideFriendsStatus = await presence.getSetting<boolean>('hideFriendsStatus')

  const presenceData: any = {
    details: data.default,
    state: null,
  }

  if (!hideFriendsStatus) {
    const friendsCountElement = document.querySelector('.amigos__coluna .secao__titulo')
    const friendsCount = friendsCountElement?.textContent?.trim()
    if (friendsCount)
      presenceData.state = friendsCount
  }

  return presenceData
}

async function builderJogadoresPage(data: PathnamesType) {
  const presenceData: any = {
    details: data.default,
    state: null,
  }

  const usernameElement = document.querySelector('.perfil__nome')
  const username = usernameElement?.textContent?.trim()
  if (username)
    presenceData.state = username

  return presenceData
}

async function builderTradeModalPage(data: PathnamesType) {
  const presenceData: any = {
    details: data.default,
    state: null,
  }

  const statesElement = document.querySelector('.modal.escolha .modal__sub')
  const states = statesElement?.textContent?.trim()
  if (states)
    presenceData.state = states

  return presenceData
}

const PathnamesMap: PathnamesMapType = {
  '/': {
    name: 'Home',
    default: 'Navegando em Cartinha.net',
    builder: defaultBuilderPage,
  },
  '/perfil': {
    name: 'Perfil',
    default: 'Verificando meu perfil',
    builder: builderPerfilPage,
  },
  '/colecao': {
    name: 'Colecao',
    default: 'Contando minhas cartas',
    builder: builderColecaoPage,
  },
  '/pacotes': {
    name: 'Pacotes',
    default: 'Abrindo pacotes',
    builder: defaultBuilderPage,
  },
  '/trocas': {
    name: 'Trocas',
    default: 'Fazendo trocas',
    builder: builderTrocaPage,
  },
  '/leilao': {
    name: 'Leilao',
    default: 'Dando lance no leilão',
    builder: defaultBuilderPage,
  },
  '/memoria': {
    name: 'Memoria',
    default: 'Jogando jogo da memória',
    builder: defaultBuilderPage,
  },
  '/catalogo': {
    name: 'Catalogo',
    default: 'Checando o catálogo',
    builder: defaultBuilderPage,
  },
  '/desejos': {
    name: 'Desejos',
    default: 'Gerenciando minha lista de desejos',
    builder: defaultBuilderPage,
  },
  '/feed': {
    name: 'Feed',
    default: 'Rolando o feed',
    builder: defaultBuilderPage,
  },
  '/ranking': {
    name: 'Ranking',
    default: 'Contemplando o ranking dos campeões',
    builder: defaultBuilderPage,
  },
  '/amigos': {
    name: 'Amigos',
    default: 'Verificando meus amigos',
    builder: builderAmigosPage,
  },
  '/jogadores': {
    name: 'Jogadores',
    default: 'Acessando perfil de outro jogador:',
    builder: builderJogadoresPage,
  },
  'trade_modal': {
    name: 'Troca',
    default: 'Realizando uma troca',
    builder: builderTradeModalPage,
  },
}

presence.on('UpdateData', async () => {
  const [privateMode, showBtnTradeMe, hideTradeModeStatus, hideMe] = await Promise.all([
    presence.getSetting<boolean>('privateMode'),
    presence.getSetting<boolean>('showBtnTradeMe'),
    presence.getSetting<boolean>('hideTradeModeStatus'),
    presence.getSetting<boolean>('hideMe'),
  ])
  const tradeMode = document.querySelector('.modal .resumo-troca__lado') !== null

  checkCacheConfig(privateMode)

  const presenceData: PresenceData = {
    ...await PathnamesMap['/'].builder(PathnamesMap['/']), // Default presence data
    largeImageKey: ActivityAssets.Logo, // Assets enum key or image url
    type: ActivityType.Playing, // ActivityType enum key
    startTimestamp: cacheConfig.browsingTimestamp,
  }

  if (showBtnTradeMe && !privateMode && cacheConfig.username_trade && !hideMe) {
    presenceData.buttons = [
      {
        label: 'Trocar comigo',
        url: `https://cartinha.net/jogadores/${cacheConfig.username_trade?.slice(1)}`,
      },
    ]
  }

  if (!privateMode) {
    let pageData = {}

    if (tradeMode && !hideTradeModeStatus) {
      pageData = await PathnamesMap.trade_modal.builder(PathnamesMap.trade_modal)
    }
    else if (cacheConfig.lastPathname.includes('/jogadores')) {
      pageData = await PathnamesMap['/jogadores'].builder(PathnamesMap['/jogadores'])
    }
    else if (cacheConfig.lastPathname && Object.hasOwn(PathnamesMap, cacheConfig.lastPathname)) {
      const pathnameData = PathnamesMap[cacheConfig.lastPathname]
      if (pathnameData)
        pageData = await pathnameData.builder(pathnameData)
    }

    Object.assign(presenceData, pageData)
  }

  if (presenceData.details) {
    presence.setActivity(presenceData)
    return
  }
  presence.clearActivity()
})
