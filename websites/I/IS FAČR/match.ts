import { Assets } from 'premid'
import { editorInfo, matchInfo, matchText } from './matchInfo.js'

const editor = '/public/zapasy/zapis-o-utkani.aspx'
const report = '/public/zapasy/zapis-o-utkani-report.aspx'
const delegation = '/public/zapasy/zapas-delegace-report-v4.aspx'
const timerKey = 'PMD_ISFACR_opened'
const steps = new Map([
  ['1', 'Základní údaje'],
  ['2', 'Hráči'],
  ['5', 'Zpráva rozhodčího'],
  ['6', 'Odměny'],
  ['8', 'Souhrn'],
])

// The elapsed timer is independent of the scheduled kickoff.
export function pageStart(opened: number): number {
  if (document.location.pathname.toLowerCase() !== editor)
    return opened

  try {
    const current = new URL(document.location.href)
    const previous = document.referrer
      ? new URL(document.referrer)
      : null
    const id = current.searchParams.get('zapas')
    const last = Number(sessionStorage.getItem(timerKey))
    const navigation = typeof performance === 'undefined'
      ? undefined
      : performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined

    const sameMatch = id && previous?.origin === current.origin
      && previous.pathname.toLowerCase() === editor
      && previous.searchParams.get('zapas') === id
      && navigation?.type !== 'reload'
    const start = sameMatch && last > 0 && last <= opened
      ? last
      : opened
    sessionStorage.setItem(timerKey, String(start))
    return start
  }
  catch {
    return opened
  }
}

function clean(text: string): string {
  return text.replace(/\s+/gu, ' ').trim()
}

function team(text: string): string | undefined {
  // The editor shows the squad and then its legal club name in parentheses.
  const raw = clean(text)
  const club = raw.match(/\(([^()]+)\)$/u)?.[1] ?? raw
  const name = club.replace(/,?\s*\b(?:z\.\s*s|a\.\s*s|s\.\s*r\.\s*o)\.?$/iu, '').trim()
  if (name.length > 180 || !/\p{L}/u.test(name) || /[()@<>:|=]|\d{6}|https?\/\//iu.test(name))
    return
  return name
}

function pairing(home?: string, away?: string): [string, string] | undefined {
  if (!home || !away)
    return
  const a = team(home)
  const b = team(away)
  if (!a || !b)
    return
  return [a, b]
}

function editorTeams(): [string, string] | undefined {
  for (const heading of document.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, [role="heading"]')) {
    const text = clean(heading.textContent ?? '')
    const title = text.match(/^zápis (?:z|o) utkání\s*:(.+)$/iu)?.[1]
    if (!title)
      continue
    const names = title.replace(/\s*postupujte podle následujících kroků.*$/iu, '')
    const pair = names.split(/(?<=\))\s*[x×]\s*|\s+[x×]\s+/iu)
    if (pair.length === 2) {
      const match = pairing(pair[0], pair[1])
      if (match)
        return match
    }
  }
  // These two non-editable fields exist only on the basic information step.
  const club = (side: string) => document.querySelector<HTMLInputElement>(
    `#ctl00_MainContent_txtDruzstvo${side}_NazevKlubu`,
  )?.value
  return pairing(club('Domaci'), club('Hoste'))
}

function reportTeams(doc: Document): [string, string] | undefined {
  // Only accept the paired header cells, not player, score or referee rows.
  for (const cell of doc.querySelectorAll('td.hl1')) {
    const away = cell.nextElementSibling
    if (!away?.matches('td.hl1') || !/^Domácí\s/iu.test(`${clean(cell.textContent ?? '')} `))
      continue
    if (!/^Hosté\s/iu.test(`${clean(away.textContent ?? '')} `))
      continue
    const name = (el: Element) => clean(el.querySelector('b')?.textContent ?? '').replace(/^[A-Z0-9]{6,9}\s*-\s*/iu, '')
    return pairing(name(cell), name(away))
  }
}

function readReport(doc: Document | null): PresenceData {
  return {
    ...matchText(doc
      ? reportTeams(doc)
      : undefined, 'Prohlíží zápis', doc
      ? matchInfo(doc)
      : {}),
    smallImageKey: Assets.Reading,
    smallImageText: 'Zápis o utkání',
  }
}

const matchPages = new Map([
  ['', 'Prohlíží detail utkání'],
  ['audit-log', 'Prohlíží historii změn zápisu'],
  ['delegate_report', 'Prohlíží zprávu delegáta'],
  ['home', 'Prohlíží sestavu domácích'],
  ['visitor', 'Prohlíží sestavu hostů'],
  ['report', 'Prohlíží zápis'],
  ['rewards', 'Prohlíží odměny za utkání'],
])

function matchPage(path: string): PresenceData | undefined {
  const route = path.match(/^\/matches\/[^/]+(?:\/([^/]+))?$/u)
  if (!route)
    return
  const label = matchPages.get(route[1] ?? '') ?? 'Prohlíží utkání'
  const teams = reportTeams(document) ?? editorTeams()
  const info = matchInfo(document)
  return teams
    ? matchText(teams, label, info)
    : { details: label, state: [info.competition, info.kickoff].filter(Boolean).join(', ') || undefined }
}

export function matchActivity(path: string): PresenceData | undefined {
  if (path === editor && document.querySelector('#MainContent_menuProgressUl')) {
    const step = new URLSearchParams(document.location.search).get('step') || '1'
    const tab = steps.get(step)
    return {
      ...matchText(editorTeams(), tab
        ? `Upravuje zápis • ${tab}`
        : 'Upravuje zápis', editorInfo(step)),
      smallImageKey: Assets.Writing,
      smallImageText: tab ?? 'Zápis o utkání',
    }
  }
  if (path === report)
    return readReport(document)
  if (path === delegation)
    return { details: 'Prohlíží delegaci utkání' }

  for (const frame of document.querySelectorAll<HTMLIFrameElement>('iframe[src*="zapis-o-utkani" i], iframe[src*="zapas-delegace" i]')) {
    if (frame.closest('[hidden], [aria-hidden="true"]') || !frame.getClientRects().length)
      continue
    let url: URL
    try {
      url = new URL(frame.src, document.location.href)
    }
    catch {
      continue
    }
    if (url.origin !== document.location.origin)
      continue
    const framePath = url.pathname.toLowerCase()
    if (framePath === report)
      return readReport(frame.contentDocument)
    if (framePath === delegation)
      return { details: 'Prohlíží delegaci utkání' }
  }
  return matchPage(path)
}
