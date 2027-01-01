import { Assets } from 'premid'

// Never use document.title here. Several FAČR pages include the member's name.
const sections = new Map([
  ['/public', 'Prohlíží úvodní stránku'],
  ['/navigation/documents', 'Prohlíží dokumenty a podatelnu'],
  ['/public/kluby/licence-neprofi-kluby.aspx', 'Prohlíží hodnocení kvality klubů'],
  ['/public/klub/info', 'Prohlíží detail klubu'],
  ['/members', 'Prohlíží databázi členů'],
  ['/public/clenove/databaze-clenu.aspx', 'Prohlíží databázi členů'],
  ['/public/hraci/hraci-prehled', 'Prohlíží databázi hráčů'],
  ['/public/hraci/osoby-detail', 'Prohlíží profil'],
  ['/public/hraci/hraci-passport', 'Prohlíží pas hráče'],
  ['/public/hraci/hraci-zapasy', 'Prohlíží utkání hráče'],
  ['/public/hraci/rozhodnuti-stk-dk', 'Prohlíží rozhodnutí komisí'],
  ['/public/hraci/foto', 'Prohlíží profil'],
  ['/public/home/finance', 'Prohlíží finanční přehled'],
  ['/public/finance/platby-clena', 'Prohlíží platby členství'],
  ['/public/finance/sberny-ucet-osoby', 'Prohlíží finanční přehled'],
  ['/public/finance/faktury-osoby', 'Prohlíží fakturaci'],
  ['/anonymous-payment', 'Prohlíží platbu členství'],
  ['/public/souteze/souteze-prehled', 'Prohlíží přehled soutěží'],
  ['/public/souteze/souteze-detail', 'Prohlíží utkání soutěže'],
  ['/public/souteze/souteze-tabulky', 'Prohlíží tabulky soutěže'],
  ['/public/souteze/souteze-statistiky', 'Prohlíží statistiky hráčů'],
  ['/public/souteze/souteze-rozhodci', 'Prohlíží rozhodčí soutěže'],
  ['/public/souteze/souteze-divaci', 'Prohlíží návštěvnost'],
  ['/public/souteze/souteze-druzstva', 'Prohlíží družstva soutěže'],
  ['/clubs', 'Prohlíží přehled klubů'],
  ['/club-unions', 'Prohlíží sdružení klubů'],
  ['/clubs/:id/competitions', 'Prohlíží soutěže klubu'],
  ['/clubs/:id/financial_support', 'Prohlíží podporu klubů'],
  ['/clubs/:id/licence_management', 'Prohlíží licence klubu'],
  ['/clubs/:id/management', 'Prohlíží vedení klubu'],
  ['/clubs/:id/matches', 'Prohlíží utkání klubu'],
  ['/clubs/:id/persons', 'Prohlíží členy klubu'],
  ['/clubs/:id/pitches', 'Prohlíží hřiště klubu'],
  ['/clubs/:id/players', 'Prohlíží hráče klubu'],
  ['/clubs/:id/signatures', 'Prohlíží správu klubu'],
  ['/compare/clubs', 'Porovnává kluby'],
  ['/compare/players', 'Porovnává hráče'],
  ['/players', 'Prohlíží přehled hráčů'],
  ['/players/:id/matches', 'Prohlíží utkání hráče'],
  ['/agents', 'Prohlíží přehled agentů'],
  ['/coaches', 'Prohlíží přehled trenérů'],
  ['/coaches/:id/matches', 'Prohlíží utkání trenéra'],
  ['/delegates', 'Prohlíží přehled delegátů'],
  ['/delegates/:id/licences', 'Prohlíží licence delegáta'],
  ['/delegates/:id/matches', 'Prohlíží utkání delegáta'],
  ['/referees', 'Prohlíží přehled rozhodčích'],
  ['/referees/:id/licences', 'Prohlíží licence rozhodčího'],
  ['/referees/:id/matches', 'Prohlíží utkání rozhodčího'],
  ['/delegations', 'Prohlíží delegace na utkání'],
  ['/matches', 'Prohlíží přehled utkání'],
  ['/leagues', 'Prohlíží přehled soutěží'],
  ['/leagues/create/new', 'Připravuje soutěž'],
  ['/leagues/:id/dates', 'Prohlíží termíny soutěže'],
  ['/leagues/:id/matches', 'Prohlíží utkání soutěže'],
  ['/leagues/:id/reports_requests', 'Prohlíží žádosti k zápisům'],
  ['/leagues/:id/stats/players', 'Prohlíží statistiky hráčů'],
  ['/leagues/:id/stats/teams', 'Prohlíží statistiky družstev'],
  ['/leagues/:id/teams', 'Prohlíží družstva soutěže'],
  ['/organisation-units/:id/members', 'Prohlíží členy organizace'],
  ['/clenstvi-podminky', 'Prohlíží podmínky členství'],
  ['/my/proceedings', 'Prohlíží agendu komisí'],
  ['/my/subsidies', 'Prohlíží dotace'],
  ['/public/zapasy/zapis-o-utkani.aspx', 'Zápis o utkání'],
])

// Match only route segments. Do not copy IDs, search terms or messages into Discord.
const groups: [RegExp, string][] = [
  [/^\/clubs\/[^/]+\/competitions\/[^/]+\/team\/[^/]+\/player_autumn$/u, 'Prohlíží podzimní soupisku'],
  [/^\/clubs\/[^/]+\/competitions\/[^/]+\/team\/[^/]+\/player_spring$/u, 'Prohlíží jarní soupisku'],
  [/^\/clubs\/[^/]+\/competitions\/[^/]+\/team\/[^/]+\/stats$/u, 'Prohlíží statistiky družstva'],
  [/^\/clubs\/[^/]+\/transfers\b/u, 'Prohlíží přestupy'],
  [/^\/(?:bulk-memberships|memberships|renew-membership|clubs\/[^/]+\/bulk_memberships)\b/u, 'Prohlíží členství'],
  [/^\/(?:accounts|(?:clubs|members|organisation-units)\/[^/]+\/(?:accounts|transactions|billing))\b/u, 'Prohlíží finanční přehled'],
  [/^\/(?:applications|(?:clubs|members|organisation-units)\/[^/]+\/(?:applications|requests))\b/u, 'Prohlíží žádosti'],
  [/^\/(?:nominations|organisation-units\/[^/]+\/[^/]+\/nominations)\b/u, 'Prohlíží nominace'],
  [/^\/organisation-units\b/u, 'Prohlíží organizační jednotky'],
  [/^\/clubs\//u, 'Prohlíží detail klubu'],
  [/^\/leagues\//u, 'Prohlíží detail soutěže'],
  [/^\/compare\/clubs\//u, 'Porovnává kluby'],
  [/^\/compare\/players\//u, 'Porovnává hráče'],
  [/^\/(?:members|agents|referees|delegates|players|coaches)\//u, 'Prohlíží profil'],
  [/^\/competitionrewards\b/u, 'Prohlíží odměny v soutěži'],
  [/^\/decisions\b/u, 'Prohlíží rozhodnutí komisí'],
  [/^\/proceedings-dk\b/u, 'Prohlíží agendu disciplinární komise'],
  [/^\/proceedings-stk\b/u, 'Prohlíží agendu sportovně-technické komise'],
  [/^\/regulations\b/u, 'Prohlíží předpisy'],
  [/^\/subsidies\b/u, 'Prohlíží dotace'],
  [/^\/legal-persons\b/u, 'Prohlíží právnické osoby'],
  [/^\/my\/messages\b/u, 'Prohlíží podatelnu'],
  [/^\/local\/export\/pdf\//u, 'Prohlíží dokument'],
  [/^\/(?:audit-log|users|group-users)\b/u, 'Prohlíží správu systému'],
  [/^\/players_contracts\b/u, 'Prohlíží agendu hráčů'],
  [/^\/public\/rozhodci\//u, 'Prohlíží agendu rozhodčích'],
  [/^\/public\/souteze\//u, 'Prohlíží soutěže'],
  [/^\/public\/zapasy\//u, 'Prohlíží utkání'],
  [/^\/public\/hraci\//u, 'Prohlíží databázi hráčů'],
  [/^\/public\/kluby?\//u, 'Prohlíží kluby'],
  [/^\/public\/finance\//u, 'Prohlíží finanční přehled'],
]

export function sectionActivity(path: string): PresenceData {
  if (path === '/public/home' || path === '/home') {
    const data: PresenceData = {
      details: 'Prohlíží úvodní stránku',
      smallImageKey: Assets.Viewing,
      smallImageText: 'Úvod',
    }
    if (document.querySelector('#MainContent_UvodOsobaInfo_linkZapasy'))
      data.state = 'Utkání a rychlé odkazy'
    return data
  }
  if (path === '/public/rozhodci/zapasy-rozhodciho') {
    const data: PresenceData = {
      details: 'Přehled mých utkání',
      smallImageKey: Assets.Search,
      smallImageText: 'Utkání rozhodčího a delegáta',
    }
    const season = document.querySelector('#select2-MainContent_listSearchRocnik-container, #MainContent_listSearchRocnik option:checked')?.textContent?.trim()
    if (season && /^20\d{2}$/u.test(season))
      data.state = `Ročník ${season}`
    return data
  }

  const route = path.replace(/^\/(clubs|players|coaches|delegates|referees|leagues|organisation-units)\/[^/]+\//u, '/$1/:id/')
  const details = sections.get(path) ?? sections.get(route)
  if (details) {
    const data: PresenceData = { details }
    if (path === '/public/souteze/souteze-detail') {
      if (document.querySelector('#MainContent_btnVysledky.active, .active > #MainContent_btnVysledky'))
        data.state = 'Výsledky'
      else if (document.querySelector('#MainContent_btnProgram.active, .active > #MainContent_btnProgram'))
        data.state = 'Program'
    }
    return data
  }
  // Keep the activity alive on login pages, payment redirects and future routes.
  return { details: groups.find(([pattern]) => pattern.test(path))?.[1] ?? 'Prochází IS FAČR' }
}
