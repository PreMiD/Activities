const presence = new Presence({
  clientId: '1584919501709901897',
})

const logo = 'https://i.imgur.com/Ju7TCo1.png'

const pufferLogo = 'https://i.imgur.com/wzBmqvo.png'

const commonKeys = {
  playing: 'general.playing',
  browsing: 'general.browsing',
  reading: 'general.reading',
}

const english = {
  playing: 'Playing',
  browsing: 'Browsing...',
  reading: 'Reading',
  daily: 'Daily Dive',
  unlimited: 'Unlimited',
  archive: 'Archive',
  packs: 'Themed Packs',
  party: 'Puffer Party',
  dailyNumber: 'Daily Dive #%number%',
  playingMode: 'Playing %mode%',
  browsingMode: 'Browsing %mode%',
  completedMode: 'Completed %mode%',
  ready: 'Ready to descend',
  round: 'Round %current% of %total%',
  score: 'Score: %score%',
  dailyScore: 'Score: %score%/700',
  depth: '%depth%m deep',
  complete: 'Dive complete',
  inDive: 'In a dive',
  pastDives: 'Replaying past dives',
  chapter: 'Choosing a chapter',
  anotherDive: 'Ready for another dive',
  words: 'Words & Language',
  movies: 'Movies',
  sports: 'Sports',
  geography: 'Geography',
  choosingPack: 'Choosing a themed pack',
  profile: 'Viewing My Krillion',
  logbook: 'Diver’s logbook',
  streak: 'Streak: %days%d',
  bestStreak: 'Best streak: %days%d',
  bestScore: 'Best score: %score%',
  totalDives: '%count% dives',
  friends: 'Viewing friends leaderboard',
  rank: 'Rank #%rank%',
  compare: 'Comparing daily scores',
  info: 'Reading about Krillion',
  lobby: 'Puffer Party · In lobby',
  waiting: 'Waiting to start',
  queue: 'Puffer Party · Matchmaking',
  finding: 'Finding a match',
  rooms: '%count% public rooms',
  choosingRoom: 'Choosing a room',
  category: 'Category %number%',
  players: '%current%/%total% players',
  playingCount: '%current%/%total% playing',
  remaining: '%current%/%total% remaining',
  lives: 'Lives left: %count%',
  place: 'Place #%rank%',
  rated: 'Rated',
  unrated: 'Unrated',
  win: 'Puffer Party · Won the match',
  loss: 'Puffer Party · Eliminated',
  over: 'Puffer Party · Game over',
  victory: 'Victory!',
  finished: 'Match finished',
  spectating: 'Spectating Puffer Party',
  eliminated: 'Eliminated · Watching the match',
  yourTurn: 'Your turn!',
  waitTurn: 'Waiting for turn',
  passing: 'Passing the puffer',
  multiplayer: 'Choosing multiplayer mode',
}

type StringKey = keyof typeof english
type Translation = Record<StringKey, string>
type Replacements = Record<string, string | number>
type Translate = (key: StringKey, replacements?: Replacements) => string

type Mode = 'daily' | 'unlimited' | 'archive' | 'packs' | 'party'
type Phase = 'idle' | 'queue' | 'lobby' | 'playing' | 'spectating' | 'finished'
interface PageState {
  mode: Mode | 'account' | 'friends' | 'info'
  phase: Phase
  details: string
  state?: string
}
interface Options {
  scores: boolean
  party: boolean
  profile: boolean
}
interface Fraction {
  current: number
  total: number
}

function translate(strings: Partial<Translation>): Translate {
  return (key, values = {}) => (strings[key] || english[key]).replace(/%([a-z]+)%/gi, (match, name: string) => String(values[name] ?? match))
}

function normalized(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function numberAfter(text: string, label: string): number | undefined {
  const found = normalized(text).match(new RegExp(`\\b${label}\\s*:?\\s*(\\d{1,3}(?:,\\d{3})+|\\d+)\\b`, 'i'))
  return found?.[1] !== undefined
    ? Number(found[1].replaceAll(',', ''))
    : undefined
}

function joined(parts: (string | undefined)[], fallback: string): string {
  return parts.filter(Boolean).join(' · ') || fallback
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US')
}

function readRound(text: string): Fraction | undefined {
  const found = text.match(/\b(?:prompt|round|question)\s*(?:#\s*)?(\d{1,3})\s*(?:of|\/)\s*(\d{1,3})\b/i)
  if (!found)
    return
  const current = Number(found[1])
  const total = Number(found[2])
  if (current >= 1 && total >= current && total <= 100)
    return { current, total }
}

function labelledFraction(text: string, labels: string): Fraction | undefined {
  const forward = new RegExp(`\\b(?:${labels})\\s*[:·-]?\\s*(\\d{1,2})\\s*(?:/|of)\\s*(\\d{1,2})\\b`, 'gi')
  const backward = new RegExp(`(?:^|[^\\d])([0-9]{1,2})\\s*(?:/|of)\\s*(\\d{1,2})\\s*(?:·|:|-)?\\s*(?:${labels})\\b`, 'gi')
  for (const pattern of [forward, backward]) {
    for (const match of text.matchAll(pattern)) {
      const current = Number(match[1])
      const total = Number(match[2])
      if (total >= 1 && total <= 64 && current >= 0 && current <= total)
        return { current, total }
    }
  }
}

function resultScore(text: string, daily: boolean, t: Translate): string | undefined {
  const max = daily ? 700 : 10000
  const format = (score: number, depth?: number) => joined([
    t(daily ? 'dailyScore' : 'score', {
      score: formatNumber(score),
    }),
    depth !== undefined
      ? t('depth', {
          depth: formatNumber(depth),
        })
      : undefined,
  ], t('complete'))
  // A displayed score and matching depth are stronger evidence than chart labels.
  for (const match of text.matchAll(/(?:^|[^\d,])(\d{1,5})\s*[−–—-]\s*(\d[\d,]*)\s*m\b/gi)) {
    const score = Number(match[1])
    const depth = Number(match[2]?.replace(/[,\s]/g, ''))
    if (score >= 0 && score <= max && depth === score * 10)
      return format(score, depth)
  }
  const score = numberAfter(text, 'final score') ?? numberAfter(text, 'total score')
  if (score !== undefined && score <= max)
    return format(score)
  // On a completed daily card, one explicit negative depth can establish the score.
  if (daily) {
    const header = /\bDIVE\s*#\s*\d+\s*COMPLETE\b/i.exec(text)
    if (header) {
      const card = text.slice(header.index + header[0].length, header.index + header[0].length + 180)
      const depths = [
        ...card.matchAll(/[−–—-]\s*(\d[\d,]*)\s*m\b/gi),
      ]
      if (depths.length === 1) {
        const depth = Number(depths[0]?.[1]?.replace(/[,\s]/g, ''))
        if (depth >= 0 && depth <= 7000 && depth % 10 === 0)
          return format(depth / 10, depth)
      }
    }
  }
}

function modeFor(path: string): Mode {
  if (/^\/party(?:\/|$)/i.test(path))
    return 'party'
  if (/^\/unlimited(?:\/|$)/i.test(path))
    return 'unlimited'
  if (/^\/archive(?:\/|$)/i.test(path))
    return 'archive'
  if (/^\/(?:packs|lexicon|movies|sports|geography)(?:\/|$)/i.test(path))
    return 'packs'
  return 'daily'
}

function packFor(path: string): StringKey | undefined {
  const packNames: Record<string, StringKey> = {
    lexicon: 'words',
    movies: 'movies',
    sports: 'sports',
    geography: 'geography',
  }
  return packNames[path.split('/')[1] ?? '']
}

function partyState(text: string, buttons: string[], labels: string[], options: Options, t: Translate): PageState {
  const mode = 'party' as const
  const accessText = normalized(`${text} ${labels.join(' ')}`)
  const hasButton = (pattern: RegExp) => buttons.some(button => pattern.test(button))
  const publicRooms = /\bpublic rooms\b/i.test(text) && /\b(?:join by code|host a room|play now)\b/i.test(text)
  const category = numberAfter(text, 'category')
  const searching = hasButton(/^(?:cancel (?:search|matchmaking|queue)|leave queue)$/i)
    || /\b(?:searching for (?:a )?(?:match|players)|matchmaking in progress|finding (?:a )?match)\b/i.test(text)
  // A public room list contains other players' lobby counts, not our own.
  if (publicRooms && category === undefined) {
    const count = numberAfter(text, 'public rooms showing') ?? numberAfter(text, 'public rooms')
    return {
      mode,
      phase: searching ? 'queue' : 'idle',
      details: searching
        ? t('queue')
        : t('browsingMode', {
            mode: t('party'),
          }),
      state: searching
        ? t('finding')
        : options.party && count !== undefined
          ? t('rooms', {
              count: formatNumber(count),
            })
          : t('choosingRoom'),
    }
  }
  const matchMode = text.match(/\b(?:mode|match type|game type)\s*(?:[:·]\s*)?(1\s*v\s*1|3s|4\s*[-–]\s*6|8\s*[-–]\s*10)\b/i)?.[1]
    ?? (/\b1\s*v\s*1\b/i.test(text) && !/\b3s\b/i.test(text)
      ? '1v1'
      : undefined)
  const rating = /\b(?:rated match|ranked match)\b/i.test(text)
    ? t('rated')
    : /\b(?:unrated match|quick play match)\b/i.test(text)
      ? t('unrated')
      : undefined
  const playing = labelledFraction(accessText, 'playing|floating|alive|players remaining|still playing')
  const room = labelledFraction(accessText, 'players in (?:the )?(?:lobby|room)|players|in the lobby|lobby|room occupancy')
  const lives = numberAfter(accessText, 'your lives(?: left)?') ?? numberAfter(accessText, 'your hearts') ?? numberAfter(accessText, 'lives left') ?? numberAfter(accessText, 'lives remaining')
  const place = numberAfter(text, 'your placement') ?? numberAfter(text, 'your rank') ?? numberAfter(text, 'finished in')
  const won = /\b(?:you win|you won|you are the winner|you'?re the winner|victory)\b/i.test(text)
  const lost = /\b(?:you are out|you'?re out|you were eliminated|you have been eliminated|you lost|you were knocked out)\b/i.test(text)
  const over = /\b(?:game over|match over|match complete|party complete)\b/i.test(text) || won || hasButton(/^(?:play again|rematch)$/i)
  const categoryState = category !== undefined && category >= 1
    ? t('category', { number: category })
    : undefined
  const placeState = place !== undefined && place >= 1 && place <= 64
    ? t('place', { rank: place })
    : undefined
  const remainingState = playing
    ? t('remaining', { current: playing.current, total: playing.total })
    : undefined
  if (over) {
    return {
      mode,
      phase: 'finished',
      details: won
        ? t('win')
        : lost
          ? t('loss')
          : t('over'),
      state: options.party
        ? joined([
            placeState,
            matchMode,
            rating,
            categoryState,
            remainingState,
          ], won
            ? t('victory')
            : t('finished'))
        : t('finished'),
    }
  }
  if (lost) {
    return {
      mode,
      phase: 'spectating',
      details: t('spectating'),
      state: options.party
        ? joined([placeState, categoryState, remainingState], t('eliminated'))
        : t('eliminated'),
    }
  }
  if (category !== undefined || playing !== undefined || hasButton(/^send$/i) || /\bany answer passes the puffer\b/i.test(text)) {
    const yourTurn = /\b(?:your turn|you are up|you'?re up|you'?ve got the puffer|you have the puffer)\b/i.test(text)
    const waiting = /\b(?:is up|waiting for your turn|wait for your turn)\b/i.test(text)
    return {
      mode,
      phase: 'playing',
      details: t('playingMode', {
        mode: t('party'),
      }),
      state: options.party
        ? joined([
            matchMode,
            rating,
            categoryState,
            playing
              ? t('playingCount', { current: playing.current, total: playing.total })
              : room
                ? t('players', { current: room.current, total: room.total })
                : undefined,
            lives !== undefined && lives <= 20
              ? t('lives', { count: lives })
              : undefined,
            yourTurn
              ? t('yourTurn')
              : waiting
                ? t('waitTurn')
                : undefined,
          ], t('passing'))
        : t('passing'),
    }
  }
  if (room || /\b(?:waiting for (?:the )?host|waiting for players|room code|in the lobby|ready up|waiting to start)\b/i.test(text)
    || hasButton(/^(?:start game|start match|leave room|copy code|ready)$/i)) {
    const fractions = [
      ...text.matchAll(/\b(\d{1,2})\s*\/\s*(\d{1,2})\b/g),
    ]
      .map(match => ({
        current: Number(match[1]),
        total: Number(match[2]),
      }))
      .filter(value => value.total >= 2 && value.total <= 64 && value.current >= 1 && value.current <= value.total)
    const count = room ?? (fractions.length === 1
      ? fractions[0]
      : undefined)
    return {
      mode,
      phase: 'lobby',
      details: t('lobby'),
      state: options.party
        ? joined([
            count
              ? t('players', { current: count.current, total: count.total })
              : undefined,
            matchMode,
            rating,
            t('waiting'),
          ], t('waiting'))
        : t('waiting'),
    }
  }
  if (searching) {
    return {
      mode,
      phase: 'queue',
      details: t('queue'),
      state: t('finding'),
    }
  }
  return {
    mode,
    phase: 'idle',
    details: t('browsingMode', {
      mode: t('party'),
    }),
    state: t('multiplayer'),
  }
}

function detect(path: string, rawText: string, buttons: string[], labels: string[], options: Options, t: Translate): PageState {
  const text = normalized(rawText)
  const mode = modeFor(path)
  const pack = packFor(path)
  const dive = numberAfter(text, 'DIVE\\s*#')
  const modeName = mode === 'daily' && dive !== undefined
    ? t('dailyNumber', { number: dive })
    : t(pack ?? mode)
  const hasButton = (pattern: RegExp) => buttons.some(button => pattern.test(button))
  if (mode === 'party')
    return partyState(text, buttons, labels, options, t)
  if (/^\/account(?:\/|$)/i.test(path)) {
    const streak = numberAfter(text, 'current streak')
    const best = numberAfter(text, 'best streak')
    const score = numberAfter(text, 'best daily score')
    const count = numberAfter(text, 'daily dives')
    return {
      mode: 'account',
      phase: 'idle',
      details: t('profile'),
      state: options.profile
        ? joined([
            streak !== undefined
              ? t('streak', { days: streak })
              : undefined,
            best !== undefined
              ? t('bestStreak', { days: best })
              : undefined,
            score !== undefined
              ? t('bestScore', {
                  score: formatNumber(score),
                })
              : undefined,
            count !== undefined
              ? t('totalDives', {
                  count: formatNumber(count),
                })
              : undefined,
          ], t('logbook'))
        : t('logbook'),
    }
  }
  if (/^\/friends(?:\/|$)/i.test(path)) {
    const rank = numberAfter(text, 'your rank')
    return {
      mode: 'friends',
      phase: 'idle',
      details: t('friends'),
      state: options.profile && rank !== undefined
        ? t('rank', { rank })
        : t('compare'),
    }
  }
  if (/^\/(?:faq|privacy|terms)(?:\/|$)/i.test(path)) {
    return {
      mode: 'info',
      phase: 'idle',
      details: t('info'),
      state: t('reading'),
    }
  }

  const result = hasButton(/^(?:share|copy)\s+(?:your\s+)?(?:result|score|dive)s?(?:\b|$)/i)
    || /\b(?:dive complete|dive completed|dive\s*#\s*\d+\s*complete)\b/i.test(text)
  if (result) {
    return {
      mode,
      phase: 'finished',
      details: t('completedMode', { mode: modeName }),
      state: (options.scores
        ? resultScore(text, mode === 'daily', t)
        : undefined) ?? t('complete'),
    }
  }
  const round = readRound(text)
  if (round || hasButton(/^\s*(?:dive|descend)\s*(?:[▼↓!]+\s*)?$/i)) {
    const score = numberAfter(text, 'score')
    const depth = text.match(/\bdepth(?:\s*:\s*|\s+)(?:[−–—-]\s*)?(\d[\d,]*)\s*m\b/i)?.[1]
    return {
      mode,
      phase: 'playing',
      details: t('playingMode', { mode: modeName }),
      state: joined([
        round
          ? t('round', { current: round.current, total: round.total })
          : t('playing'),
        options.scores && score !== undefined
          ? t('score', {
              score: formatNumber(score),
            })
          : undefined,
        options.scores && depth !== undefined
          ? t('depth', { depth })
          : undefined,
      ], t('inDive')),
    }
  }
  if (mode === 'archive') {
    return {
      mode,
      phase: 'idle',
      details: t('browsingMode', { mode: modeName }),
      state: t('pastDives'),
    }
  }
  if (mode === 'packs') {
    return {
      mode,
      phase: 'idle',
      details: t('browsingMode', { mode: modeName }),
      state: pack
        ? t('chapter')
        : t('choosingPack'),
    }
  }
  if (mode === 'unlimited') {
    return {
      mode,
      phase: 'idle',
      details: t('browsingMode', { mode: modeName }),
      state: t('anotherDive'),
    }
  }
  return {
    mode,
    phase: 'idle',
    details: t('browsingMode', { mode: modeName }),
    state: dive !== undefined
      ? t('ready')
      : t('browsing'),
  }
}

let previousPhase = ''
let startedAt = Math.floor(Date.now() / 1000)
let strings: Partial<Translation> | undefined

presence.on('UpdateData', async () => {
  const [showTimestamps, showScores, showPartyDetails, showProfileStats] = await Promise.all([
    presence.getSetting<boolean>('showTimestamps').catch(() => true),
    presence.getSetting<boolean>('showScores').catch(() => true),
    presence.getSetting<boolean>('showPartyDetails').catch(() => true),
    presence.getSetting<boolean>('showProfileStats').catch(() => false),
  ])
  strings ??= await presence.getStrings(commonKeys).catch(() => ({}))
  const t = translate(strings)
  const { pathname } = document.location
  // Only rendered text is relevant; textContent includes hidden screens.
  // eslint-disable-next-line unicorn/prefer-dom-node-text-content
  const text = document.body?.innerText ?? ''
  // Never read answer input values, room codes from URLs, or hidden application state.
  const buttons = Array.from(document.querySelectorAll<HTMLElement>('button, [role="button"]'))
    .filter(element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden')
    // Buttons may have hidden labels, so use the rendered text here too.
    // eslint-disable-next-line unicorn/prefer-dom-node-text-content
    .map(element => normalized(element.innerText || element.getAttribute('aria-label') || ''))
  const labels = /^\/party(?:\/|$)/i.test(pathname)
    ? Array.from(document.querySelectorAll<HTMLElement>('[aria-label], [title]'))
        .filter(element => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden')
        .flatMap(element => [element.getAttribute('aria-label') ?? '', element.getAttribute('title') ?? ''])
        .filter(label => /your lives|your hearts|lives left|lives remaining|players|playing|floating|alive/i.test(label))
    : []
  const page = detect(pathname, text, buttons, labels, { scores: showScores, party: showPartyDetails, profile: showProfileStats }, t)
  const phase = `${page.mode}:${page.phase}`
  if (phase !== previousPhase) {
    startedAt = Math.floor(Date.now() / 1000)
    previousPhase = phase
  }
  const presenceData: PresenceData = {
    details: page.details,
    largeImageKey: page.mode === 'party'
      ? pufferLogo
      : logo,
  }
  if (page.state)
    presenceData.state = page.state
  if (showTimestamps && page.phase !== 'finished')
    presenceData.startTimestamp = startedAt
  presence.setActivity(presenceData)
})
