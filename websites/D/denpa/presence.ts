import { ActivityType, Assets, getTimestampsFromMedia } from 'premid'

const presence = new Presence({
  clientId: '1571280418056183980',
})

const LOGO = 'https://cdn.rcd.gg/PreMiD/websites/D/denpa/assets/logo.png'
const browsingTimestamp = Math.floor(Date.now() / 1000)

// UpdateData の世代。非同期処理中に新しい呼び出しが来たら、古い側は公開しない
let updateSeq = 0

interface ProgramInfo {
  id: number
  title: string
  startAt: number
  endAt: number
  reserved: boolean
  recording: boolean
}

interface ServiceInfo {
  id: number
  type: string
  name: string
  airing: boolean
  now: ProgramInfo | null
}

interface RecordingInfo {
  id: number
  title: string
  name: string
  serviceId: number
  serviceName: string
  startAt: number
  endAt: number
  durationMs: number | null
  recording: boolean
}

// 局ロゴ: KonomiTV に同梱されている 256x256 のロゴ (GitHub 上で公開されている) の URL を使う
// denpa の局 ID は NID * 100000 + SID で構成されるため、KonomiTV と同じファイル名で引ける
const LOGO_BASE = 'https://raw.githubusercontent.com/tsukumijima/KonomiTV/master/server/static/logos/'
// 同梱ロゴの一覧 (KonomiTV リポジトリの server/static/logos から生成)
const BUNDLED = new Set<string>([
  'NID1-SID400',
  'NID10-SID33286',
  'NID10-SID33289',
  'NID10-SID33291',
  'NID10-SID33293',
  'NID10-SID33295',
  'NID10-SID33296',
  'NID10-SID33297',
  'NID10-SID33303',
  'NID10-SID33304',
  'NID10-SID33305',
  'NID10-SID33308',
  'NID10-SID33310',
  'NID10-SID33312',
  'NID10-SID33314',
  'NID10-SID33328',
  'NID10-SID33333',
  'NID10-SID33334',
  'NID10-SID33335',
  'NID10-SID33336',
  'NID10-SID33338',
  'NID10-SID33339',
  'NID10-SID33340',
  'NID10-SID33347',
  'NID10-SID33348',
  'NID10-SID33349',
  'NID10-SID33352',
  'NID10-SID33353',
  'NID10-SID33354',
  'NID10-SID33355',
  'NID10-SID33356',
  'NID10-SID33357',
  'NID10-SID33358',
  'NID10-SID33359',
  'NID10-SID33360',
  'NID10-SID33361',
  'NID10-SID33362',
  'NID10-SID33364',
  'NID10-SID33367',
  'NID10-SID33368',
  'NID10-SID33369',
  'NID10-SID33370',
  'NID10-SID33371',
  'NID10-SID33372',
  'NID10-SID33373',
  'NID10-SID33374',
  'NID10-SID33375',
  'NID10-SID33376',
  'NID10-SID33377',
  'NID10-SID33379',
  'NID10-SID33380',
  'NID10-SID33381',
  'NID10-SID33382',
  'NID10-SID33383',
  'NID10-SID33384',
  'NID10-SID33385',
  'NID10-SID33386',
  'NID10-SID33387',
  'NID10-SID33388',
  'NID10-SID33389',
  'NID10-SID33390',
  'NID10-SID33391',
  'NID10-SID33393',
  'NID10-SID33394',
  'NID10-SID33395',
  'NID10-SID33396',
  'NID10-SID33397',
  'NID10-SID33398',
  'NID10-SID33399',
  'NID10-SID33400',
  'NID10-SID33401',
  'NID10-SID33402',
  'NID10-SID33403',
  'NID10-SID33404',
  'NID10-SID33406',
  'NID10-SID33408',
  'NID10-SID33409',
  'NID10-SID33410',
  'NID10-SID33411',
  'NID10-SID33412',
  'NID10-SID33413',
  'NID10-SID33415',
  'NID10-SID33417',
  'NID10-SID33418',
  'NID10-SID33419',
  'NID10-SID33422',
  'NID10-SID33423',
  'NID10-SID33424',
  'NID10-SID33425',
  'NID10-SID33426',
  'NID10-SID33427',
  'NID10-SID33428',
  'NID10-SID33429',
  'NID10-SID33430',
  'NID10-SID33431',
  'NID10-SID33432',
  'NID10-SID33433',
  'NID10-SID33435',
  'NID10-SID33436',
  'NID10-SID33437',
  'NID10-SID33438',
  'NID10-SID33440',
  'NID10-SID33442',
  'NID10-SID33443',
  'NID10-SID33444',
  'NID10-SID33445',
  'NID10-SID33446',
  'NID10-SID33448',
  'NID10-SID33449',
  'NID10-SID33450',
  'NID10-SID33451',
  'NID10-SID33452',
  'NID10-SID33456',
  'NID10-SID33457',
  'NID10-SID33458',
  'NID10-SID33459',
  'NID10-SID33460',
  'NID10-SID33461',
  'NID10-SID33462',
  'NID10-SID33463',
  'NID10-SID33469',
  'NID10-SID33470',
  'NID10-SID33471',
  'NID10-SID33710',
  'NID10-SID33711',
  'NID10-SID33712',
  'NID10-SID33713',
  'NID10-SID33714',
  'NID10-SID33715',
  'NID10-SID33725',
  'NID10-SID33726',
  'NID10-SID33727',
  'NID10-SID33728',
  'NID10-SID33731',
  'NID10-SID33732',
  'NID10-SID33733',
  'NID10-SID33734',
  'NID10-SID33735',
  'NID11-SID101',
  'NID11-SID102',
  'NID11-SID141',
  'NID11-SID151',
  'NID11-SID161',
  'NID11-SID171',
  'NID11-SID181',
  'NID11-SID211',
  'NID11-SID221',
  'NID11-SID231',
  'NID31762-SID63504',
  'NID31764-SID63520',
  'NID31767-SID63544',
  'NID31778-SID62480',
  'NID31794-SID61456',
  'NID31795-SID61464',
  'NID31796-SID61472',
  'NID31810-SID60432',
  'NID31811-SID60440',
  'NID31826-SID59408',
  'NID31827-SID59416',
  'NID31828-SID59424',
  'NID31829-SID59432',
  'NID31842-SID58384',
  'NID31843-SID58392',
  'NID31844-SID58400',
  'NID31845-SID58408',
  'NID31858-SID57360',
  'NID31859-SID57368',
  'NID31860-SID57376',
  'NID31861-SID57384',
  'NID31874-SID56336',
  'NID31875-SID56344',
  'NID31876-SID56352',
  'NID31877-SID56360',
  'NID31878-SID56368',
  'NID31890-SID59312',
  'NID31891-SID55320',
  'NID31892-SID55328',
  'NID31906-SID54288',
  'NID31938-SID52240',
  'NID31939-SID52248',
  'NID31940-SID52256',
  'NID31941-SID52264',
  'NID31954-SID51216',
  'NID31955-SID51224',
  'NID31956-SID51232',
  'NID32018-SID47120',
  'NID32019-SID47128',
  'NID32020-SID47136',
  'NID32021-SID47144',
  'NID32038-SID46128',
  'NID32054-SID45104',
  'NID32070-SID44080',
  'NID32086-SID43056',
  'NID32102-SID42032',
  'NID32118-SID41008',
  'NID32118-SID41009',
  'NID32118-SID41010',
  'NID32134-SID39984',
  'NID32150-SID38960',
  'NID32150-SID38961',
  'NID32162-SID37904',
  'NID32163-SID37912',
  'NID32164-SID37920',
  'NID32178-SID36880',
  'NID32179-SID36888',
  'NID32194-SID35856',
  'NID32195-SID35864',
  'NID32196-SID35872',
  'NID32197-SID35880',
  'NID32210-SID34832',
  'NID32211-SID34840',
  'NID32212-SID34848',
  'NID32213-SID34856',
  'NID32230-SID33840',
  'NID32242-SID32784',
  'NID32243-SID32792',
  'NID32258-SID31760',
  'NID32259-SID31768',
  'NID32260-SID31776',
  'NID32261-SID31784',
  'NID32274-SID30736',
  'NID32275-SID30744',
  'NID32276-SID30752',
  'NID32277-SID30760',
  'NID32295-SID29752',
  'NID32311-SID28728',
  'NID32327-SID27704',
  'NID32359-SID25656',
  'NID32359-SID25657',
  'NID32375-SID24632',
  'NID32391-SID23608',
  'NID32391-SID23610',
  'NID32402-SID22544',
  'NID32403-SID22552',
  'NID32404-SID22560',
  'NID32418-SID21520',
  'NID32419-SID21528',
  'NID32420-SID21536',
  'NID32421-SID21544',
  'NID32434-SID20496',
  'NID32435-SID20504',
  'NID32436-SID20512',
  'NID32437-SID20520',
  'NID32450-SID19472',
  'NID32451-SID19480',
  'NID32452-SID19488',
  'NID32453-SID19496',
  'NID32466-SID18448',
  'NID32467-SID18456',
  'NID32468-SID18464',
  'NID32482-SID17424',
  'NID32483-SID17432',
  'NID32484-SID17440',
  'NID32485-SID17448',
  'NID32658-SID6160',
  'NID32659-SID6168',
  'NID32660-SID6176',
  'NID32674-SID5136',
  'NID32675-SID5144',
  'NID32676-SID5152',
  'NID32677-SID5160',
  'NID32678-SID5168',
  'NID32690-SID4112',
  'NID32691-SID4120',
  'NID32692-SID4128',
  'NID32693-SID4136',
  'NID32694-SID4144',
  'NID32706-SID3088',
  'NID32707-SID3096',
  'NID32708-SID3104',
  'NID32709-SID3112',
  'NID32722-SID2064',
  'NID32723-SID2072',
  'NID32724-SID2080',
  'NID32725-SID2088',
  'NID32736-SID1024',
  'NID32737-SID1032',
  'NID32738-SID1040',
  'NID32739-SID1048',
  'NID32740-SID1056',
  'NID32741-SID1064',
  'NID32741-SID1065',
  'NID32741-SID1066',
  'NID32742-SID1072',
  'NID4-SID101',
  'NID4-SID103',
  'NID4-SID141',
  'NID4-SID151',
  'NID4-SID161',
  'NID4-SID171',
  'NID4-SID181',
  'NID4-SID191',
  'NID4-SID192',
  'NID4-SID193',
  'NID4-SID200',
  'NID4-SID201',
  'NID4-SID202',
  'NID4-SID211',
  'NID4-SID222',
  'NID4-SID231',
  'NID4-SID232',
  'NID4-SID234',
  'NID4-SID236',
  'NID4-SID241',
  'NID4-SID242',
  'NID4-SID243',
  'NID4-SID244',
  'NID4-SID245',
  'NID4-SID251',
  'NID4-SID252',
  'NID4-SID255',
  'NID4-SID256',
  'NID4-SID260',
  'NID4-SID263',
  'NID4-SID265',
  'NID4-SID531',
  'NID6-SID055',
  'NID6-SID218',
  'NID6-SID219',
  'NID6-SID296',
  'NID6-SID298',
  'NID6-SID299',
  'NID6-SID317',
  'NID6-SID318',
  'NID6-SID339',
  'NID6-SID349',
  'NID6-SID800',
  'NID6-SID801',
  'NID7-SID161',
  'NID7-SID223',
  'NID7-SID227',
  'NID7-SID240',
  'NID7-SID250',
  'NID7-SID254',
  'NID7-SID257',
  'NID7-SID262',
  'NID7-SID290',
  'NID7-SID292',
  'NID7-SID293',
  'NID7-SID294',
  'NID7-SID295',
  'NID7-SID297',
  'NID7-SID300',
  'NID7-SID301',
  'NID7-SID305',
  'NID7-SID307',
  'NID7-SID308',
  'NID7-SID309',
  'NID7-SID310',
  'NID7-SID311',
  'NID7-SID312',
  'NID7-SID314',
  'NID7-SID316',
  'NID7-SID321',
  'NID7-SID322',
  'NID7-SID323',
  'NID7-SID324',
  'NID7-SID325',
  'NID7-SID329',
  'NID7-SID330',
  'NID7-SID331',
  'NID7-SID333',
  'NID7-SID340',
  'NID7-SID341',
  'NID7-SID342',
  'NID7-SID343',
  'NID7-SID351',
  'NID7-SID353',
  'NID7-SID354',
  'NID7-SID363',
])

const logoCache = new Map<number, string | null>()

function logoKey(id: number): string {
  return `NID${Math.floor(id / 100000)}-SID${id % 100000}`
}

function formatProgramTitle(title: string): string {
  return title
    .replaceAll('🈑', '［字］')
    .replaceAll('🈓', '［デ］')
}

// denpa の局名は全角英字で返るため、名前で照合するときは半角へ寄せる
function normalizeName(name: string): string {
  return name
    .replace(/[\uFF01-\uFF5E]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
    .replace(/\u3000/g, ' ')
}

interface LogoTarget {
  id: number
  name: string
  type?: string
}

function resolveLogo(target: LogoTarget, all: ServiceInfo[]): string | null {
  const candidates = [
    logoKey(target.id),
  ]
  const name = normalizeName(target.name)
  // 地域局の NHK は同梱ロゴに無いことがあるため、全国共通のロゴへフォールバックする
  if (target.type !== 'BS' && target.type !== 'CS' && target.type !== 'SKY' && name.startsWith('NHK総合'))
    candidates.push('NID32736-SID1024')
  if (target.type !== 'BS' && target.type !== 'CS' && target.type !== 'SKY' && name.startsWith('NHKEテレ'))
    candidates.push('NID32737-SID1032')
  // ケーブルテレビのコミュニティチャンネルは地域ごとに ID が違うため、チャンネル名で決め打ち
  const community = [
    'J:COMテレビ',
    'J:COMチャンネル',
    'イッツコムch10',
    'イッツコムch11',
    'スカパー！ナビ1',
    'スカパー！ナビ2',
    'eo光チャンネル',
    'ZTV',
    'BaycomCH',
    'ベイコム12CH',
  ]
    .find(n => name.startsWith(normalizeName(n)))
  if (community)
    return `${LOGO_BASE}community-channels/${encodeURIComponent(community.replace(':', '：'))}.png`
  // スターデジオは 100 チャンネルすべて同じロゴ
  const sid = target.id % 100000
  if (target.type === 'SKY' && sid >= 400 && sid <= 499)
    candidates.push('NID1-SID400')
  // サブチャンネルは本チャンネル (同じネットワークで一番若いサービス ID) のロゴを使う
  // ただし BS / CS / スカパー! は 1 つのネットワーク ID に無関係な放送局が同居するため、
  // 同じネットワーク ID というだけで他局のロゴは流用しない (地上波はネットワーク ID が放送局ごとに割り当てられる)
  const selfType = target.type ?? all.find(s => s.id === target.id)?.type
  const nid = Math.floor(target.id / 100000)
  const isSatelliteNetwork = selfType === 'BS' || selfType === 'CS' || selfType === 'SKY'
    || (selfType === undefined && nid < 1000)
  if (!isSatelliteNetwork) {
    const siblings = all
      .filter(s => Math.floor(s.id / 100000) === nid)
      .sort((a, b) => a.id - b.id)
    for (const s of siblings)
      candidates.push(logoKey(s.id))
  }
  const hit = candidates.find(key => BUNDLED.has(key))
  return hit
    ? `${LOGO_BASE}${hit}.png`
    : null
}

function getLogo(target: LogoTarget, all: ServiceInfo[]): string | null {
  const cached = logoCache.get(target.id)
  if (cached !== undefined)
    return cached
  const url = resolveLogo(target, all)
  // 局一覧の取得に失敗している間の結果は保存せず、取得できた後に引き直す
  if (url || all.length > 0)
    logoCache.set(target.id, url)
  return url
}

async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${location.origin}${path}`, { credentials: 'include' })
    if (!res.ok)
      return null
    return await res.json() as T
  }
  catch {
    return null
  }
}

// API 結果のキャッシュ (局/録画ごと)
let cacheKey = ''
let cacheTime = 0
let serviceCache: ServiceInfo | null = null
let servicesCache: ServiceInfo[] = []
const recordingCache = new Map<number, RecordingInfo>()

async function getService(id: number): Promise<ServiceInfo | null> {
  const nowMs = Date.now()
  const end = serviceCache?.now ? serviceCache.now.endAt : 0
  // 局が変わった・30秒経った・番組が終わった ときに取り直す
  if (cacheKey !== `svc:${id}` || nowMs - cacheTime > 30000 || (end && nowMs > end)) {
    servicesCache = await fetchJson<ServiceInfo[]>('/api/services') ?? []
    serviceCache = servicesCache.find(s => s.id === id) ?? null
    cacheKey = `svc:${id}`
    cacheTime = nowMs
  }
  return serviceCache
}

// /live は入り方で URL の形が変わる: 番組表からは ?service=<複合ID> で開くが、
// ナビの「ライブ」からはパラメータなしの /live で開くため、URL だけでは局を特定できない。
// 再生中の局はチャンネル一覧のボタンが data-current="true" と data-service=<複合ID> を
// 持っているので (実機で確認済み)、それを最優先の手がかりにする
function findServiceBySid(sid: number): ServiceInfo | null {
  return servicesCache.find(s => s.id % 100000 === sid) ?? null
}

function readLiveServiceIdFromDom(): number | null {
  const el = document.querySelector('[data-testid="live-channel"][data-current="true"]')
  const v = el?.getAttribute('data-service')
  const id = v
    ? Number(v)
    : Number.NaN
  return Number.isInteger(id) && id > 0
    ? id
    : null
}

async function resolveLiveService(param: number): Promise<ServiceInfo | null> {
  const candidates: number[] = []
  const dom = readLiveServiceIdFromDom()
  if (dom)
    candidates.push(dom)
  if (Number.isInteger(param) && param > 0)
    candidates.push(param)
  for (const id of candidates) {
    const exact = await getService(id)
    if (exact)
      return exact
    // SID だけが渡ってきた場合は、複合 ID の下 5 桁と一致する局を探す
    const bySid = findServiceBySid(id)
    if (bySid)
      return await getService(bySid.id) ?? bySid
  }
  return null
}

// 見つからなかった・取得に失敗した録画は、しばらく探し直さない (更新のたびに一覧を最大 20 回取らないため)
const RECORDING_RETRY_MS = 60000
const recordingMisses = new Map<number, number>()
// 探している最中の録画。続けて来た更新は同じ結果を待つ
const recordingRequests = new Map<number, Promise<RecordingInfo | null>>()

function getRecording(id: number): Promise<RecordingInfo | null> {
  const cached = recordingCache.get(id)
  if (cached)
    return Promise.resolve(cached)
  const missedAt = recordingMisses.get(id)
  if (missedAt !== undefined && Date.now() - missedAt < RECORDING_RETRY_MS)
    return Promise.resolve(null)
  let request = recordingRequests.get(id)
  if (!request) {
    request = findRecording(id)
      .then((rec) => {
        if (rec)
          recordingMisses.delete(id)
        else
          recordingMisses.set(id, Date.now())
        return rec
      })
      .finally(() => recordingRequests.delete(id))
    recordingRequests.set(id, request)
  }
  return request
}

async function findRecording(id: number): Promise<RecordingInfo | null> {
  // 録画の一覧は新しい順。観ている録画が見つかるまでページをたどる (上限 2000 件)
  for (let offset = 0; offset < 2000; offset += 100) {
    const page = await fetchJson<RecordingInfo[]>(`/api/recordings?limit=100&offset=${offset}`)
    if (!page)
      return null
    for (const rec of page)
      recordingCache.set(rec.id, rec)
    const hit = recordingCache.get(id)
    if (hit)
      return hit
    if (page.length < 100)
      return null
  }
  return null
}

const pageNames: Record<string, string> = {
  '/': '録画ライブラリ',
  '/guide': '番組表',
  '/clips': 'クリップ',
  '/rules': '録画ルール',
  '/search': '検索',
}

// denpa の画面のタイトルは必ず「… - denpa」で終わる (読み込み直後は「denpa」)。
// regExp は localhost やプライベート IP のページ全般に一致するので、ルーターの管理画面など
// denpa 以外のページでは何も表示しない
function isDenpaPage(): boolean {
  return /(?:^| - )denpa$/.test(document.title.trim())
}

presence.on('UpdateData', async () => {
  const seq = ++updateSeq
  if (!isDenpaPage()) {
    presence.clearActivity()
    return
  }
  const [showTimestamp, showProgram, browsing] = await Promise.all([
    presence.getSetting<boolean>('timestamp'),
    presence.getSetting<boolean>('showProgram'),
    presence.getSetting<boolean>('browsing'),
  ])
  const presenceData: PresenceData = {
    name: 'denpa',
    type: ActivityType.Watching,
    largeImageKey: LOGO,
    largeImageText: 'denpa',
  }

  const { pathname, search } = document.location

  // /live ではパスを変えずにクエリの service だけが切り替わる
  const publish = () => {
    const current = document.location
    if (seq === updateSeq && current.pathname === pathname && current.search === search)
      presence.setActivity(presenceData)
  }

  const media = Array.from(document.querySelectorAll<HTMLMediaElement>('audio, video'))
  const video = media.find(item => !item.paused && item.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA)
    ?? media.find(item => item.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA)
    ?? media.find(item => !item.paused)
    ?? media[0]

  // ***** テレビのライブ視聴 *****
  if (pathname === '/live') {
    const serviceId = Number(new URLSearchParams(search).get('service'))
    const service = await resolveLiveService(serviceId)
    const prog = service?.now ?? null
    presenceData.details = showProgram && prog
      ? formatProgramTitle(prog.title)
      : 'ライブ視聴中'
    presenceData.state = service?.name ?? 'ライブ'
    const liveLogo = service
      ? getLogo(service, servicesCache)
      : null
    if (liveLogo) {
      presenceData.largeImageKey = liveLogo
      presenceData.largeImageText = service?.name ?? 'denpa'
    }
    presenceData.smallImageKey = video?.paused ? Assets.Pause : Assets.Live
    presenceData.smallImageText = video?.paused ? '一時停止中' : 'ライブ視聴中'
    if (showTimestamp && prog && !video?.paused) {
      presenceData.startTimestamp = Math.floor(prog.startAt / 1000)
      presenceData.endTimestamp = Math.floor(prog.endAt / 1000)
    }
    publish()
    return
  }

  // ***** 録画番組の再生 *****
  const rec = pathname.match(/^\/watch\/(\d+)/)
  if (rec) {
    const recording = await getRecording(Number(rec[1]!))
    const service = recording
      ? await getService(recording.serviceId)
      : null
    presenceData.details = showProgram && recording
      ? formatProgramTitle(recording.title)
      : '録画番組を視聴中'
    presenceData.state = service?.name ?? recording?.serviceName ?? '録画番組'
    const recLogo = service
      ? getLogo(service, servicesCache)
      : recording
        ? getLogo({ id: recording.serviceId, name: recording.serviceName }, servicesCache)
        : null
    if (recLogo) {
      presenceData.largeImageKey = recLogo
      presenceData.largeImageText = service?.name ?? recording?.serviceName ?? 'denpa'
    }
    presenceData.smallImageKey = video?.paused ? Assets.Pause : Assets.Play
    presenceData.smallImageText = video?.paused ? '一時停止中' : '再生中'
    if (showTimestamp && video && !video.paused && Number.isFinite(video.duration))
      [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestampsFromMedia(video)
    publish()
    return
  }

  // ***** 追っかけ再生 *****
  const chase = pathname.match(/^\/chase\/(\d+)/)
  if (chase) {
    const recording = await getRecording(Number(chase[1]!))
    const service = recording
      ? await getService(recording.serviceId)
      : null
    presenceData.details = showProgram && recording
      ? formatProgramTitle(recording.title)
      : '追っかけ再生中'
    presenceData.state = service?.name ?? recording?.serviceName ?? '録画番組'
    const chaseLogo = service
      ? getLogo(service, servicesCache)
      : recording
        ? getLogo({ id: recording.serviceId, name: recording.serviceName }, servicesCache)
        : null
    if (chaseLogo) {
      presenceData.largeImageKey = chaseLogo
      presenceData.largeImageText = service?.name ?? recording?.serviceName ?? 'denpa'
    }
    presenceData.smallImageKey = video?.paused ? Assets.Pause : Assets.Play
    presenceData.smallImageText = video?.paused ? '一時停止中' : '追っかけ再生中'
    // 追っかけは尺が伸び続けるので、放送開始からの経過だけを出す
    if (showTimestamp && recording && !video?.paused)
      presenceData.startTimestamp = Math.floor(recording.startAt / 1000)
    publish()
    return
  }

  // ***** その他のページ *****
  if (!browsing) {
    if (seq === updateSeq)
      presence.clearActivity()
    return
  }

  presenceData.details = pathname.startsWith('/settings')
    ? '設定'
    : (pageNames[pathname] ?? 'ブラウジング中')
  if (pathname === '/search') {
    presenceData.smallImageKey = Assets.Search
    presenceData.smallImageText = '検索中'
  }
  else {
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = 'ブラウジング中'
  }
  if (showTimestamp)
    presenceData.startTimestamp = browsingTimestamp
  publish()
})
