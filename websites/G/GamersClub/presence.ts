const presence = new Presence({
  clientId: '1576297047559110748',
})

enum ActivityAssets {
  Logo = 'https://pbs.twimg.com/profile_images/1532401372024512514/4x4Cr0j4_400x400.jpg',
}

type Mode = 'lobby' | 'pro'
type Status = 'browsing' | 'queue' | 'match'

// ---------------------------------------------------------------------------
// AJUSTE AQUI: textos e seletores que a GamersClub mostra na tela.
// Ative a opção "Debug logs" nas configurações da activity e abra o console
// (F12) para ver o que está sendo detectado em cada tela.
// ---------------------------------------------------------------------------

/** Textos que aparecem enquanto você está na fila procurando partida. */
const QUEUE_TEXTS = [
  'procurando partida',
  'buscando partida',
  'procurando jogadores',
  'na fila',
  'cancelar busca',
  'searching for match',
]

/** Textos que aparecem quando a partida já começou / sala da partida. */
const MATCH_TEXTS = [
  'conectar ao servidor',
  'copiar ip',
  'partida em andamento',
  'partida ao vivo',
  'connect to server',
]

/** Textos/URLs que indicam que o modo é Ranked PRO. */
const PRO_TEXTS = ['ranked pro']
const PRO_PATH_REGEX = /ranked[-_]?pro|\/pro(?:\/|$)/i

/** URLs da sala de partida (ex.: /lobby/partida/123456). */
const MATCH_PATH_REGEX = /\/(?:partida|match)\/\d+/i

/** Seletores onde o level costuma aparecer (o primeiro que der um número 1-21 vence). */
const LEVEL_SELECTORS = [
  '[class*="PlayerLevel" i]',
  '[class*="player-level" i]',
  '[class*="levelBadge" i]',
  '[class*="level-badge" i]',
  '[class*="gc-level" i]',
  '[data-level]',
]

/** Fallback: procura "Level 15" / "Nível 15" / "Lvl 15" no cabeçalho do site. */
const LEVEL_TEXT_REGEX = /(?:level|n[ií]vel|lvl)\s*(?:[:#]\s*)?(\d{1,2})\b/i
const HEADER_SELECTORS = [
  'header',
  'nav',
  '[class*="header" i]',
  '[class*="topbar" i]',
]

const MAP_REGEX = /\b(de_[a-z0-9]+)\b/i

// ---------------------------------------------------------------------------

const strings = {
  pt: {
    browsing: 'Navegando na GamersClub',
    queueLobby: 'Procurando partida no Lobby',
    matchLobby: 'Em partida no Lobby',
    queuePro: 'Procurando partida na Ranked PRO',
    matchPro: 'Jogando Ranked PRO',
    level: 'Level',
  },
  en: {
    browsing: 'Browsing GamersClub',
    queueLobby: 'Searching for a Lobby match',
    matchLobby: 'Playing a Lobby match',
    queuePro: 'Searching for a Ranked PRO match',
    matchPro: 'Playing Ranked PRO',
    level: 'Level',
  },
}

const browsingTimestamp = Math.floor(Date.now() / 1000)
let lastStateKey = ''
let stateTimestamp = browsingTimestamp
let cachedLevel: number | null = null

function isValidLevel(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= 21
}

function readLevel(): number | null {
  for (const selector of LEVEL_SELECTORS) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      const raw = el.dataset.level ?? el.textContent ?? ''
      const match = raw.match(/\d{1,2}/)
      if (match) {
        const n = Number(match[0])
        if (isValidLevel(n))
          return n
      }
    }
  }

  for (const selector of HEADER_SELECTORS) {
    const text = document.querySelector<HTMLElement>(selector)?.textContent ?? ''
    const match = text.match(LEVEL_TEXT_REGEX)
    if (match) {
      const n = Number(match[1])
      if (isValidLevel(n))
        return n
    }
  }

  return null
}

function includesAny(text: string, list: string[]): boolean {
  return list.some(t => text.includes(t))
}

/**
 * Acha um elemento VISÍVEL que contém um dos textos e devolve o texto do
 * "card" ao redor dele (sobe alguns níveis no DOM). Ignora elementos
 * escondidos e scripts, e serve para saber se o aviso de fila/partida é da
 * Ranked PRO sem confundir com o menu do site.
 */
function contextTextAround(list: string[], levelsUp = 5): string | null {
  if (!document.body)
    return null
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue?.toLowerCase() ?? ''
    if (!includesAny(value, list))
      continue
    let el = node.parentElement
    if (!el || el.offsetParent === null)
      continue // elemento escondido (ou <script>/<style>)
    for (let i = 0; i < levelsUp && el.parentElement; i++)
      el = el.parentElement
    return (el.textContent ?? '').toLowerCase()
  }
  return null
}

function detect(): { status: Status, mode: Mode, map?: string } {
  const path = document.location.pathname

  let status: Status = 'browsing'
  let context: string | null = null
  const matchContext = contextTextAround(MATCH_TEXTS)
  if (MATCH_PATH_REGEX.test(path) || matchContext !== null) {
    status = 'match'
    context = matchContext
  }
  else {
    const queueContext = contextTextAround(QUEUE_TEXTS)
    if (queueContext !== null) {
      status = 'queue'
      context = queueContext
    }
  }

  const mode: Mode = PRO_PATH_REGEX.test(path) || (context !== null && includesAny(context, PRO_TEXTS))
    ? 'pro'
    : 'lobby'

  const map = status === 'match'
    ? (context?.match(MAP_REGEX) ?? contextTextAround(['de_'], 0)?.match(MAP_REGEX))?.[1]
    : undefined

  return { status, mode, map }
}

presence.on('UpdateData', async () => {
  const [lang, showLevel, showTimestamp, debug] = await Promise.all([
    presence.getSetting<number>('lang'),
    presence.getSetting<boolean>('showLevel'),
    presence.getSetting<boolean>('showTimestamp'),
    presence.getSetting<boolean>('debug'),
  ])
  const s = lang === 1
    ? strings.en
    : strings.pt

  const level = readLevel()
  if (level !== null)
    cachedLevel = level

  const { status, mode, map } = detect()

  // Reinicia o cronômetro sempre que muda de estado (ex.: fila -> partida)
  const stateKey = `${status}:${mode}`
  if (stateKey !== lastStateKey) {
    lastStateKey = stateKey
    stateTimestamp = status === 'browsing'
      ? browsingTimestamp
      : Math.floor(Date.now() / 1000)
  }

  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    details: s.browsing,
    startTimestamp: stateTimestamp,
  }

  if (status === 'queue') {
    presenceData.details = mode === 'pro'
      ? s.queuePro
      : s.queueLobby
  }
  else if (status === 'match') {
    presenceData.details = mode === 'pro'
      ? s.matchPro
      : s.matchLobby
  }

  const stateParts: string[] = []
  if (showLevel && cachedLevel !== null)
    stateParts.push(`${s.level} ${cachedLevel}`)
  if (map)
    stateParts.push(map)
  if (stateParts.length)
    presenceData.state = stateParts.join(' • ')

  if (!showTimestamp)
    delete presenceData.startTimestamp

  if (debug)
    presence.info(`status=${status} mode=${mode} level=${cachedLevel} map=${map ?? '-'} path=${document.location.pathname}`)

  presence.setActivity(presenceData)
})
