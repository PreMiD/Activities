import { ActivityType, Assets, getTimestamps } from 'premid'

const presence = new Presence({ clientId: '1585764254940659864' })
const logo = 'https://raw.githubusercontent.com/aspectra00/Activities/4f9de4248a483fd62269dd497548eff1a4c2cee7/animix/logo.png'
const pages: Record<string, [string, string]> = {
  '/': ['Выбирает аниме', 'Choosing anime'],
  '/all': ['Листает каталог', 'Browsing the catalog'],
  '/categories': ['Изучает подборки', 'Exploring categories'],
  '/category': ['Смотрит подборку', 'Browsing a category'],
  '/collection': ['Листает коллекцию', 'Browsing a collection'],
  '/calendar': ['Смотрит расписание серий', 'Checking the release calendar'],
  '/search': ['Ищет тайтл', 'Searching the catalog'],
  '/manga': ['Выбирает мангу', 'Choosing manga'],
  '/manga/studio': ['В студии манги', 'In the manga studio'],
  '/manga/rules': ['Читает правила публикации', 'Reading the publishing guidelines'],
  '/manga/teams': ['Смотрит команду перевода', 'Viewing a translation team'],
  '/manga/lists': ['Листает список манги', 'Browsing a manga list'],
  '/clubs': ['В клубах', 'Browsing clubs'],
  '/community': ['В сообществе', 'Exploring the community'],
  '/leaderboard': ['Смотрит рейтинг пользователей', 'Viewing the leaderboard'],
  '/profile': ['В своём профиле', 'Viewing their profile'],
  '/settings': ['Настраивает Animix', 'Adjusting settings'],
  '/upload': ['В разделе загрузки', 'Viewing uploads'],
  '/about': ['О проекте', 'Learning about Animix'],
  '/contact': ['В разделе поддержки', 'Visiting support'],
  '/legal': ['Читает правила сервиса', 'Reading the terms of service'],
  '/privacy': ['Читает о конфиденциальности', 'Reading the privacy policy'],
  '/recap': ['Смотрит итоги года', 'Viewing the yearly recap'],
  '/tv': ['В разделе ТВ', 'Browsing TV'],
  '/together': ['Совместный просмотр', 'Watching together'],
  '/chats': ['В чатах', 'Browsing chats'],
}

interface Title {
  name: string
  cover?: string
}

function mangaPath(slug: string) {
  try {
    const name = decodeURIComponent(slug)
    if (/^[\p{L}\p{N}_-]+$/u.test(name))
      return `/manga/${encodeURIComponent(name)}`
  }
  catch {
    // Ignore malformed links.
  }
}

// Both APIs are used by Animix. The player and fullscreen reader omit age labels.
async function publicTitle(path: string): Promise<Title | null> {
  const options: RequestInit = {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(6000),
  }
  if (path.startsWith('/anime/')) {
    const id = path.slice(7)
    // Animix requires this literal guest header even for public catalog entries.
    options.headers = { Authorization: 'Bearer unknown' }
    const response = await fetch(`https://api.whitewhale.help/anime/get?id=${id}`, options)
    if (!response.ok)
      return null
    const { data } = await response.json()
    if (String(data?.id) !== id || !Number.isInteger(data.pg) || data.pg < 0 || data.pg >= 18)
      return null
    return { name: data.name, cover: `https://api.whitewhale.help/anime/getThumb/${id}_thumb.png` }
  }

  const slug = path.slice(7)
  const response = await fetch(`https://manga.whitewhale.help/mangas/${slug}`, options)
  if (!response.ok)
    return null
  const manga = await response.json()
  if (manga?.nsfw !== false || manga.slug !== decodeURIComponent(slug))
    return null
  const title: Title = { name: manga.title }
  if (/^[\w-]+$/.test(manga.coverStorageBucket ?? '') && Number.isSafeInteger(manga.coverFileId))
    title.cover = `https://manga-storage.whitewhale.help/buckets/${manga.coverStorageBucket}/files/${manga.coverFileId}`
  return title
}

let catalog: { path: string, title: Promise<Title | null>, expires: number } | undefined
let lastChapter: { path: string, id: string | null, number: string } | undefined

function read(selector: string) {
  return document.querySelector(selector)?.textContent?.trim() ?? ''
}

function reading(path: string, en: boolean) {
  const id = new URLSearchParams(document.location.search).get('chapterId')
  const fullscreen = read('.manga-reader-fullscreen-count')
  // Fullscreen removes the entire chapter header.
  if (!fullscreen || lastChapter?.path !== path || lastChapter.id !== id) {
    const number = read('.manga-reader-head__title strong').match(/глава\s*(?:№\s*)?(\d+(?:[.,]\d+)?)/i)?.[1]
    lastChapter = number
      ? { path, id, number }
      : undefined
  }
  const counter = fullscreen || read('.manga-reader-counter')
  const page = counter.match(/(\d+)\s*(?:\/|из)\s*(\d+)/i)
  const label = lastChapter
    ? (en ? 'Chapter ' : 'Глава ') + lastChapter.number
    : en ? 'Reading manga' : 'Читает мангу'
  if (!page || Number(page[1]) < 1 || Number(page[1]) > Number(page[2]))
    return label
  return label + (en ? ' · Page ' : ' · Стр. ') + page[1] + (en ? ' of ' : ' из ') + page[2]
}

function clock(seconds: number) {
  const time = Math.floor(seconds)
  const parts = [Math.floor(time / 60) % 60, time % 60].map(n => String(n).padStart(2, '0'))
  if (time >= 3600)
    parts.unshift(String(Math.floor(time / 3600)))
  return parts.join(':')
}

function playback(data: PresenceData, en: boolean, timer: boolean, episodes: boolean) {
  const heading = read('h1.series-title, .watch-series-header .series-title')
  const season = heading.match(/(\d+)\s*сезон/i)?.[1]
  const episode = heading.match(/(\d+(?:[.,]\d+)?)\s*серия/i)?.[1]
  const labels: string[] = []
  if (episodes && season)
    labels.push((en ? 'Season ' : 'Сезон ') + season)
  if (episodes && episode)
    labels.push((en ? 'Episode ' : 'Серия ') + episode)
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('.watch-player-host video, video.video-player, video.video-player-theatre'))
    .filter(v => !v.closest('.native-player-hidden, [hidden], [aria-hidden="true"]') && v.getClientRects().length)
  const video = videos.find(v => !v.paused && !v.ended) ?? videos.find(v => v.currentTime > 0) ?? videos[0]
  const loading = en ? 'Loading' : 'Загрузка'
  if (video?.ended) {
    labels.push(en ? 'Finished' : 'Просмотрено')
  }
  else if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
    labels.push(loading)
  }
  else {
    const { duration, playbackRate: rate } = video
    const time = Math.min(duration, Math.max(0, video.currentTime))
    if (video.paused || rate <= 0 || video.seeking || video.readyState < 3) {
      const paused = video.paused || rate <= 0
      const status = paused
        ? en ? 'Paused' : 'Пауза'
        : loading
      labels.push(timer
        ? `${status} ${clock(time)} / ${clock(duration)}`
        : status)
      if (paused) {
        data.smallImageKey = Assets.Pause
        data.smallImageText = status
      }
    }
    else {
      data.smallImageKey = Assets.Play
      data.smallImageText = en ? 'Playing' : 'Воспроизведение'
      if (timer) {
        const [start, end] = getTimestamps(time / rate, duration / rate)
        data.startTimestamp = start
        data.endTimestamp = end
      }
    }
  }
  data.state = labels.join(' · ') || (en ? 'Watching anime' : 'Смотрит аниме')
}

let update = 0
presence.on('UpdateData', async () => {
  const current = ++update
  const [language, posters, timer, buttons, episodes, browsing, privacy] = await Promise.all([
    presence.getSetting<number>('language'),
    presence.getSetting<boolean>('posters'),
    presence.getSetting<boolean>('timer'),
    presence.getSetting<boolean>('buttons'),
    presence.getSetting<boolean>('episodes'),
    presence.getSetting<boolean>('browsing'),
    presence.getSetting<boolean>('privacy'),
  ])
  if (current !== update)
    return
  const en = language === 1
  const pathname = document.location.pathname
  const path = pathname.replace(/\/+$/, '') || '/'
  const watch = path.match(/^\/(?:watch|testwatch|testwatchadfox)\/(\d+)\/[^/]+$/)
  const anime = watch?.[1] ?? path.match(/^\/anime\/(\d+)$/)?.[1]
  const section = path.split('/').slice(0, 3).join('/')
  const manga = !pages[section] && path.match(/^\/manga\/([^/]+)(\/read)?$/)
  const reader = manga && manga[2]
  if (!reader || privacy)
    lastChapter = undefined
  if ((!browsing && !watch) || /^\/(?:login|register|appLogin|admin|account-deletion)(?:\/|$)/.test(path))
    return presence.clearActivity()

  const data: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: logo,
    details: en ? 'Browsing Animix' : 'На сайте Animix',
  }
  if (privacy)
    return presence.setActivity(data)

  const link = anime
    ? `/anime/${anime}`
    : manga && manga[1] && mangaPath(manga[1])
  if (!link) {
    const group = `/${path.split('/')[1]}`
    const page = pages[path] ?? pages[section] ?? pages[group]
    if (page)
      data.details = page[en ? 1 : 0]
    if (group === '/profile' && path !== group)
      data.details = en ? 'Viewing a profile' : 'Смотрит профиль'
    return presence.setActivity(data)
  }

  data.details = anime
    ? en ? 'Browsing anime' : 'Выбирает аниме'
    : en ? 'Browsing manga' : 'Выбирает мангу'
  if (catalog?.path !== link || catalog.expires < Date.now()) {
    const changed = catalog?.path !== link
    catalog = {
      path: link,
      title: publicTitle(link).catch(() => null),
      expires: Date.now() + 300000,
    }
    if (changed)
      await presence.setActivity({ ...data })
  }
  const title = await catalog.title
  if (current !== update || pathname !== document.location.pathname)
    return
  if (!title)
    catalog.expires = Math.min(catalog.expires, Date.now() + 30000)
  if (!title?.name || /18\s*\+|nsfw|хентай|hentai/i.test(title.name))
    return presence.setActivity(data)

  data.details = title.name.length === 1
    ? `${title.name} · Animix`
    : Array.from(title.name).slice(0, 120).join('')
  if (posters && title.cover)
    data.largeImageKey = title.cover
  if (buttons) {
    data.buttons = [
      {
        label: en ? 'Open on Animix' : 'Открыть на Animix',
        url: `https://animix.lol${link}`,
      },
    ]
  }
  if (watch)
    playback(data, en, timer, episodes)
  else if (reader)
    data.state = reading(link, en)
  else if (anime)
    data.state = en ? 'Viewing anime details' : 'Смотрит описание аниме'
  else data.state = en ? 'Viewing manga details' : 'О манге'
  presence.setActivity(data)
})
