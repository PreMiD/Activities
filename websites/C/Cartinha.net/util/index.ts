const presence = new Presence({
  clientId: '1553389835258175488',
});

export const cacheConfig = {
  lastPathname: '/',
  browsingTimestamp: Math.floor(Date.now() / 1000),
  username_trade: undefined as string | undefined,
  profile_name: undefined as string | undefined,
};

export const checkCacheConfig = (privateMode: boolean = false) => {
  const { pathname } = document.location;

  if (!privateMode && cacheConfig.lastPathname !== pathname)
    cacheConfig.lastPathname = pathname;

  const entryForm = document.querySelector('.entrar__form');

  if (entryForm) {
    delete cacheConfig.username_trade;
    delete cacheConfig.profile_name;
  } else if (!cacheConfig.username_trade || !cacheConfig.profile_name) {
    const pessoaNome = document.querySelector('.pessoa__nome')?.textContent?.trim();
    const pessoaApelido = document.querySelector('.pessoa__apelido')?.textContent?.trim();
    cacheConfig.username_trade = pessoaApelido;
    cacheConfig.profile_name = pessoaNome;
  }
};

type PathnamesType = {
  name: string;
  default: string;
  builder: (data: PathnamesType) => Promise<any>;
};

type PathnamesMapType = {
  "/": PathnamesType;
  "/jogadores": PathnamesType;
  "trade_modal": PathnamesType;
  [key: string]: PathnamesType;
};

const defaultBuilderPage = async (data: PathnamesType) => ({
  details: data.default,
  state: null,
});

const builderPerfilPage = async (data: PathnamesType) => {
  const [hideMe, usernameType] = await Promise.all([
    presence.getSetting<boolean>('hideMe'),
    presence.getSetting<boolean>('usernameType')
  ]);

  const presenceData: any = {
    details: data.default,
    state: null,
  };

  if (hideMe)
    return presenceData;

  const username = usernameType ? cacheConfig.username_trade : cacheConfig.profile_name;
  if (username)
    presenceData.state = username;

  return presenceData;
};

const builderColecaoPage = async (data: PathnamesType) => {
  const hideCardsStatus = await presence.getSetting<boolean>('hideCardsStatus');

  const presenceData: any = {
    details: data.default,
    state: null,
  };

  if (!hideCardsStatus) {
    const cardsCountElement = document.querySelector('.tela__resumo');
    const cardsCount = cardsCountElement?.textContent?.trim();
    if (cardsCount)
      presenceData.state = cardsCount;
  }

  return presenceData;
};

const builderTrocaPage = async (data: PathnamesType) => {
  const hideTradeStatus = await presence.getSetting<boolean>('hideTradeStatus');

  const presenceData: any = {
    details: data.default,
    state: null,
  };

  if (!hideTradeStatus) {
    const seals = Array.from(document.querySelectorAll('.casca__conteudo .abas__aba'))
      .slice(0, 2)
      .map(tab => tab.querySelector('.selo')?.textContent?.trim() || '0');

    while (seals.length < 2)
      seals.push('0');

    presenceData.state = `Trocas: ${seals[0]} recebidas, ${seals[1]} enviadas`;
  }

  return presenceData;
};

const builderAmigosPage = async (data: PathnamesType) => {
  const hideFriendsStatus = await presence.getSetting<boolean>('hideFriendsStatus');

  const presenceData: any = {
    details: data.default,
    state: null,
  };

  if (!hideFriendsStatus) {
    const friendsCountElement = document.querySelector(".amigos__coluna .secao__titulo");
    const friendsCount = friendsCountElement?.textContent?.trim();
    if (friendsCount)
      presenceData.state = friendsCount;
  }

  return presenceData;
};

const builderJogadoresPage = async (data: PathnamesType) => {
  const presenceData: any = {
    details: data.default,
    state: null,
  };

  const usernameElement = document.querySelector('.perfil__nome');
  const username = usernameElement?.textContent?.trim();
  if (username)
    presenceData.state = username;

  return presenceData;
};

const builderTradeModalPage = async (data: PathnamesType) => {
  const presenceData: any = {
    details: data.default,
    state: null,
  };

  const statesElement = document.querySelector(".modal.escolha .modal__sub");
  const states = statesElement?.textContent?.trim();
  if (states)
    presenceData.state = states;

  return presenceData;
};

export const PathnamesMap: PathnamesMapType = {
  '/': {
    name: 'Home',
    default: 'Navegando em Cartinha.net',
    builder: defaultBuilderPage
  },
  '/perfil': {
    name: 'Perfil',
    default: 'Verificando meu perfil',
    builder: builderPerfilPage
  },
  '/colecao': {
    name: 'Colecao',
    default: 'Contando minhas cartas',
    builder: builderColecaoPage
  },
  '/pacotes': {
    name: 'Pacotes',
    default: 'Abrindo pacotes',
    builder: defaultBuilderPage
  },
  '/trocas': {
    name: 'Trocas',
    default: 'Fazendo trocas',
    builder: builderTrocaPage
  },
  '/leilao': {
    name: 'Leilao',
    default: 'Dando lance no leilão',
    builder: defaultBuilderPage
  },
  '/memoria': {
    name: 'Memoria',
    default: 'Jogando jogo da memória',
    builder: defaultBuilderPage
  },
  '/catalogo': {
    name: 'Catalogo',
    default: 'Checando o catálogo',
    builder: defaultBuilderPage
  },
  '/desejos': {
    name: 'Desejos',
    default: 'Gerenciando minha lista de desejos',
    builder: defaultBuilderPage
  },
  '/feed': {
    name: 'Feed',
    default: 'Rolando o feed',
    builder: defaultBuilderPage
  },
  '/ranking': {
    name: 'Ranking',
    default: 'Conteplando o ranking dos campeões',
    builder: defaultBuilderPage
  },
  '/amigos': {
    name: 'Amigos',
    default: 'Verificando meus amigos',
    builder: builderAmigosPage
  },
  '/jogadores': {
    name: 'Jogadores',
    default: 'Acessando perfil de outro jogador:',
    builder: builderJogadoresPage
  },
  'trade_modal': {
    name: 'Troca',
    default: 'Realizando uma troca',
    builder: builderTradeModalPage
  }
};

export default presence;