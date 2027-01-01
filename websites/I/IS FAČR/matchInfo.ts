// FAČR gives local Czech time. Keep that value even if the viewer is abroad.
function normalize(raw: string): string | undefined {
  const match = raw.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*((?:19|20)\d{2})\s+(\d{1,2}):([0-5]\d)$/u)
  if (!match)
    return
  const [, day, month, year, hour, minute] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  if (date.getUTCDate() !== Number(day) || date.getUTCMonth() + 1 !== Number(month) || Number(hour) > 23)
    return
  const pad = (part: string) => part.padStart(2, '0')
  return `${pad(day!)}.${pad(month!)}.${year} ${pad(hour!)}:${minute}`
}

interface MatchInfo {
  kickoff?: string
  competition?: string
}

function competitionName(text: string): string | undefined {
  const name = text.split(/(?:kód|kolo|ročník|číslo|den)\s*:/iu)[0]?.trim()
  if (name && name.length <= 110 && /\p{L}/u.test(name) && !/[@<>:|=]|\d{6}|https?\/\//iu.test(name))
    return name
}

// Only the labelled match header fields qualify. The sidebar lists other dates.
export function matchInfo(root: ParentNode): MatchInfo {
  const info: MatchInfo = {}
  let day: string | undefined
  let time: string | undefined
  for (const cell of root.querySelectorAll('th, td, dt, label, span, b, strong, div, p, li')) {
    const raw = cell.textContent
    if (!raw || raw.length > 700)
      continue
    const text = raw.replace(/\s+/gu, ' ').trim()
    if (text.length > 250)
      continue
    // A single column can hold Kolo, Číslo utkání, Den and Čas with only <br> between them.
    const combined = text.match(/den\s*:\s*(\d{1,2}\.\s*\d{1,2}\.\s*\d{4})\s*čas\s*:\s*(\d{1,2}:\d{2})/iu)
    if (combined)
      info.kickoff ??= normalize(`${combined[1]} ${combined[2]}`)
    const label = text.match(/^(soutěž|den|datum utkání|čas|výkop)\s*:(.*)$/iu)
    if (!label)
      continue
    const value = (label[2] || cell.nextElementSibling?.textContent || '').trim().replace(/\s+/gu, ' ')
    if (/^soutěž$/iu.test(label[1]!)) {
      info.competition ??= competitionName(value)
    }
    else if (/^(?:den|datum utkání)$/iu.test(label[1]!)) {
      info.kickoff ??= normalize(value)
      if (/^\d{1,2}\.\s*\d{1,2}\.\s*\d{4}$/u.test(value))
        day = value
    }
    else if (/^\d{1,2}:\d{2}$/u.test(value)) {
      time = value
    }
    if (day && time)
      info.kickoff ??= normalize(`${day} ${time}`)
    if (info.kickoff && info.competition)
      break
  }
  return info
}

const cacheKey = 'PMD_ISFACR_matchInfo'
let lastLookup = ''
let local: { id: string, value: MatchInfo } | undefined

function remember(id: string, value: MatchInfo) {
  if (local?.id === id && local.value.kickoff === value.kickoff && local.value.competition === value.competition)
    return
  local = { id, value }
  try {
    sessionStorage.setItem(cacheKey, JSON.stringify({
      id,
      value,
      saved: Date.now(),
    }))
  }
  catch {
    // Session storage is optional.
  }
}

function recalled(id: string): MatchInfo {
  if (local?.id === id)
    return local.value
  try {
    const entry = JSON.parse(sessionStorage.getItem(cacheKey) || 'null')
    if (entry?.id === id && typeof entry.saved === 'number' && Date.now() >= entry.saved && Date.now() - entry.saved < 30 * 60 * 1000) {
      return {
        kickoff: normalize(entry.value.kickoff || ''),
        competition: competitionName(entry.value.competition || ''),
      }
    }
  }
  catch {
    // Ignore stale or unavailable page storage.
  }
  return {}
}

// A deep link to Hráči, etc. may have no prior basic information page in this tab.
// Use the anonymous report for this match once, without the editor URL or cookies.
async function lookup(id: string) {
  try {
    const url = new URL('/public/zapasy/zapis-o-utkani-report.aspx', document.location.origin)
    url.searchParams.set('zapas', id)
    url.searchParams.set('sport', new URLSearchParams(document.location.search).get('sport') === 'futsal'
      ? 'futsal'
      : 'fotbal')
    const response = await fetch(url.href, {
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok)
      return
    const template = document.createElement('template')
    template.innerHTML = await response.text()
    const info = matchInfo(template.content)
    if (lastLookup === id && new URLSearchParams(document.location.search).get('zapas') === id) {
      const known = recalled(id)
      remember(id, { kickoff: known.kickoff ?? info.kickoff, competition: known.competition ?? info.competition })
    }
  }
  catch {
    // The match may have no public report yet.
  }
}

export function editorInfo(step: string): MatchInfo {
  const id = new URLSearchParams(document.location.search).get('zapas')
  const visible = matchInfo(document)
  if (!id || !/^(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|\d{1,12})$/iu.test(id))
    return visible
  if (local?.id !== id)
    local = undefined
  if (step === '1') {
    remember(id, visible)
    return visible
  }
  const cached = recalled(id)
  const info = {
    kickoff: visible.kickoff ?? cached.kickoff,
    competition: visible.competition ?? cached.competition,
  }
  if (visible.kickoff || visible.competition)
    remember(id, info)
  if ((!info.kickoff || !info.competition) && lastLookup !== id) {
    lastLookup = id
    void lookup(id)
  }
  return info
}

function clip(text: string, limit: number): string {
  return text.length > limit
    ? `${text.slice(0, limit - 1).trimEnd()}…`
    : text
}

export function matchText(teams: [string, string] | undefined, label: string, info: MatchInfo): PresenceData {
  const [home, away] = teams ?? ['Zápis o utkání', '']
  const meta = [info.competition, info.kickoff].filter(Boolean).join(', ')
  const date = info.kickoff ?? ''
  const datePart = info.competition && date
    ? `, ${date}`
    : date
  // Keep the entire kickoff and both sides of the pairing within the Discord field limit.
  const room = 128 - (teams ? 3 : 0) - (meta ? 3 : 0) - datePart.length
  const league = clip(info.competition ?? '', Math.max(32, room - home.length - away.length))
  const available = room - league.length
  const left = clip(home, Math.max(Math.floor(available / 2), available - away.length))
  const right = clip(away, available - left.length)
  const pair = teams
    ? `${left} - ${right}`
    : left
  const data: PresenceData = {
    details: meta
      ? `${pair} (${league}${datePart})`
      : pair,
    state: label,
  }
  return data
}
