const presence = new Presence({
  // Applicazione Discord del sito: il suo nome compare come «Sta giocando a …»
  clientId: '1329118940110127204',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  // stesso logo GIF del metadata (CDN PreMiD, non toccato)
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/V/Vinili%20%26%20Caff%C3%A8/assets/logo.gif',
}

/** Stato scritto dal sito in <html data-vc-presence="…"> (Music Quiz, Serata film, …) */
interface SitePresence {
  details: string
  state?: string
  image?: string
  imageText?: string
  startedAt?: number
}

function readSitePresence(): SitePresence | null {
  const raw = document.documentElement.dataset.vcPresence
  if (!raw)
    return null
  try {
    const parsed = JSON.parse(raw) as SitePresence
    return parsed && typeof parsed.details === 'string'
      ? parsed
      : null
  }
  catch {
    return null
  }
}

/**
 * Percorsi del sito → testo Discord.
 * Chiavi più lunghe prima (match a prefisso su parts.join('/')).
 */
const ROUTES: Array<[string, string]> = [
  ['music-quiz/crea', 'Crea un Music Quiz'],
  ['music-quiz/party', 'Music Quiz in party'],
  ['music-quiz/pack', 'Sceglie un Music Quiz'],
  ['music-quiz', 'Music Quiz'],
  ['quiz/canzone', 'Indovina la canzone'],
  ['quiz/copertina', 'Indovina la copertina'],
  ['quiz/numeri/gioca', 'Gioca al quiz numeri'],
  ['quiz/numeri', 'Quiz numeri'],
  ['quiz/angle', 'Quiz Angle'],
  ['quiz', 'Hub dei quiz'],
  ['wordle/quattro', 'Gioca a Wordle Quattro'],
  ['wordle', 'Gioca a Wordle'],
  ['seratafilm/grazie', 'Serata film · grazie'],
  ['seratafilm/accesso-richiesto', 'Serata film · accesso'],
  ['seratafilm', 'Alla Serata film'],
  ['evento/gara', 'Evento · gara'],
  ['evento/accademia', 'Evento · Accademia'],
  ['evento/miniera', 'Evento · miniera'],
  ['evento/fazione', 'Evento · fazione'],
  ['evento/classifiche', 'Evento · classifiche'],
  ['evento/avvento', 'Evento · calendario'],
  ['evento/smistamento', 'Evento · smistamento'],
  ['evento', 'All’evento'],
  ['vetrina/vota', 'Vota in vetrina'],
  ['vetrina/scheda', 'Scheda in vetrina'],
  ['vetrina/le-mie', 'Le sue schede in vetrina'],
  ['vetrina/invia', 'Invia in vetrina'],
  ['vetrina/modifica', 'Modifica scheda vetrina'],
  ['vetrina/confronta', 'Confronta in vetrina'],
  ['vetrina/embed', 'Embed vetrina'],
  ['vetrina/bot', 'Vetrina bot'],
  ['vetrina/server', 'Vetrina server'],
  ['vetrina/mod', 'Moderazione vetrina'],
  ['vetrina/linee-guida-recensioni', 'Linee guida recensioni'],
  ['vetrina', 'Guarda la vetrina'],
  ['dashboard/server', 'Dashboard · server'],
  ['dashboard/faq', 'Dashboard · FAQ'],
  ['dashboard/recensioni', 'Dashboard · recensioni'],
  ['dashboard/feedback', 'Dashboard · feedback'],
  ['dashboard/sviluppatore', 'Dashboard · sviluppatore'],
  ['dashboard/profilo/abbonamento', 'Dashboard · abbonamento'],
  ['dashboard/profilo', 'Dashboard · profilo'],
  ['dashboard/premium/vantaggi', 'Dashboard · vantaggi Premium'],
  ['dashboard/premium/crediti', 'Dashboard · crediti'],
  ['dashboard/premium', 'Dashboard · Premium'],
  ['dashboard/guild', 'Dashboard · guild'],
  ['dashboard/transcript', 'Dashboard · transcript'],
  ['dashboard', 'Nella dashboard'],
  ['staff/ordini', 'Staff · ordini'],
  ['staff/vendite', 'Staff · vendite'],
  ['staff/referral', 'Staff · referral'],
  ['staff/guida', 'Staff · guida'],
  ['staff/compiti', 'Staff · compiti'],
  ['staff/gestione', 'Staff · gestione'],
  ['staff/punti-tolti', 'Staff · punti tolti'],
  ['staff/pause', 'Staff · pause'],
  ['staff/pm', 'Staff · PM'],
  ['staff/profilo', 'Staff · profilo'],
  ['staff/inbox', 'Staff · inbox'],
  ['staff', 'Area staff'],
  ['wiki', 'Legge la Wiki'],
  ['bacheca', 'Guarda la bacheca'],
  ['classifiche', 'Guarda le classifiche'],
  ['regole', 'Legge le regole'],
  ['faq', 'Legge le domande frequenti'],
  ['chi-siamo', 'Scopre la community'],
  ['sponsor', 'Guarda gli sponsor'],
  ['vote', 'Vota il server'],
  ['recensioni', 'Legge le recensioni'],
  ['donazioni', 'Sostiene il server'],
  ['perks', 'Guarda i vantaggi'],
  ['ruoli', 'Guarda i ruoli'],
  ['feedback', 'Manda un suggerimento'],
  ['tickets', 'Apre un ticket'],
  ['candidature', 'Si candida allo staff'],
  ['appelli', 'Scrive un appello'],
  ['confessionale', 'Nel confessionale'],
  ['albero', 'Decora l’albero'],
  ['rewind', 'Guarda il suo Rewind'],
  ['wrapped', 'Guarda il suo Wrapped'],
  ['puzzle', 'Risolve un puzzle'],
  ['propositi', 'Scrive i propositi'],
  ['personalizza', 'Personalizza il profilo'],
  ['profilo', 'Guarda un profilo'],
  ['user', 'Guarda un profilo'],
  ['notifications', 'Guarda le notifiche'],
  ['status', 'Controlla lo status'],
  ['app', 'Scarica l’app'],
  ['dati', 'Gestisce i suoi dati'],
  ['cookie', 'Legge i cookie'],
  ['privacy', 'Legge la privacy'],
  ['terms', 'Legge i termini'],
  ['copyright', 'Legge il copyright'],
  ['r', 'Apre un link referral'],
  ['server-discord-italiano', 'Server Discord italiano'],
]

// separatori: «Pagina ǀ Vinili & Caffè», «Pagina | …» e «Nome · Vinili» (profili)
const TITLE_SEPARATOR = /\s*[ǀ|]\s*|\s+·\s+/

function pageTitle(): string {
  const parts = (document.title || '').split(TITLE_SEPARATOR)
  if (parts.length < 2)
    return 'Home'
  const page = parts
    .map(part => part.trim())
    .find(part => part && !part.startsWith('Vinili & Caffè') && part !== 'Vinili')
  return page || 'Home'
}

function pathParts(): string[] {
  const parts = document.location.pathname.split('/').filter(Boolean)
  if (parts[0] && /^[a-z]{2}$/.test(parts[0]))
    parts.shift()
  return parts
}

function routeActivity(parts: string[]): { details: string, state?: string } {
  if (!parts.length)
    return { details: 'Nella home' }

  const joined = parts.join('/')
  for (const [prefix, label] of ROUTES) {
    if (joined === prefix || joined.startsWith(`${prefix}/`)) {
      const deeper = joined.length > prefix.length
      return {
        details: label,
        state: deeper || parts.length > 1
          ? pageTitle()
          : undefined,
      }
    }
  }
  return {
    details: 'Sul sito',
    state: pageTitle(),
  }
}

presence.on('UpdateData', async () => {
  const [showButtons, showQuiz] = await Promise.all([
    presence.getSetting<boolean>('showButtons'),
    presence.getSetting<boolean>('showQuiz'),
  ])

  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  const parts = pathParts()
  const section = parts[0] || ''

  const site = showQuiz
    ? readSitePresence()
    : null
  if (site) {
    presenceData.details = site.details
    if (site.state)
      presenceData.state = site.state
    if (site.image && /^https:\/\//.test(site.image)) {
      presenceData.largeImageKey = site.image
      presenceData.smallImageKey = ActivityAssets.Logo
      presenceData.smallImageText = site.imageText || 'Vinili & Caffè'
    }
    if (site.startedAt)
      presenceData.startTimestamp = Math.floor(site.startedAt / 1000)
  }
  else {
    const route = routeActivity(parts)
    presenceData.details = route.details
    if (route.state)
      presenceData.state = route.state
  }

  // regole PreMiD: niente pulsante verso la sola home
  if (showButtons && section) {
    presenceData.buttons = [
      {
        label: 'Apri la pagina',
        url: document.location.href,
      },
    ]
  }

  presence.setActivity(presenceData)
})
