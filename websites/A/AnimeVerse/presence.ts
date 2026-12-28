import { ActivityType, Assets, getTimestamps } from 'premid'

const presence = new Presence({
  clientId: '1545588129266663526',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/A/AnimeVerse/assets/logo.png',
}

/**
 * O site publica este JSON em <meta name="animeverse:presence"> nas páginas de
 * anime e de episódio (src/lib/webPresence.ts). O player fica num iframe de
 * outro domínio, então o estado de play/pause também chega por aqui.
 */
interface SitePresence {
  v: number
  path: string
  page: 'anime' | 'watch'
  animeTitle: string
  cover?: string
  season?: number
  episode?: number
  totalEpisodes?: number
  roomName?: string
  playback?: {
    isPlaying: boolean
    position: number
    duration: number
    updatedAt: number
  }
}

function readSitePresence(): SitePresence | null {
  const raw = document.querySelector<HTMLMetaElement>('meta[name="animeverse:presence"]')?.content
  if (!raw)
    return null
  try {
    const data = JSON.parse(raw) as SitePresence
    // Dados de outra rota ficaram para trás numa navegação: ignore.
    if (data.v !== 1 || data.path !== document.location.pathname)
      return null
    return data
  }
  catch {
    return null
  }
}

/** Usuário do perfil em /profile/:username; vazio se o link estiver malformado. */
function profileUsername(pathname: string) {
  try {
    return decodeURIComponent(pathname.split('/')[2] ?? '').replace(/^@+/, '')
  }
  catch {
    return ''
  }
}

function episodeLabel(data: SitePresence) {
  const parts: string[] = []
  if (data.season && data.season > 1)
    parts.push(`Temporada ${data.season}`)
  if (data.episode) {
    parts.push(`Episódio ${data.episode}${data.totalEpisodes
      ? ` de ${data.totalEpisodes}`
      : ''}`)
  }
  return parts.join(' · ') || 'Assistindo'
}

presence.on('UpdateData', async () => {
  const [privacy, useAnimeCover, usePresenceName, showTimestamps, showButtons] = await Promise.all([
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('useAnimeCover'),
    presence.getSetting<boolean>('usePresenceName'),
    presence.getSetting<boolean>('timestamps'),
    presence.getSetting<boolean>('buttons'),
  ])
  const { pathname, origin } = document.location
  const site = readSitePresence()

  const presenceData: PresenceData = {
    // Fora do episódio o Discord mostra "Jogando AnimeVerse", o tipo neutro de app.
    type: site?.page === 'watch'
      ? ActivityType.Watching
      : ActivityType.Playing,
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
    details: 'Explorando o AnimeVerse',
  }

  if (site?.page === 'watch') {
    const playback = site.playback
    presenceData.details = privacy ? 'Assistindo um anime' : site.animeTitle
    presenceData.state = privacy
      ? undefined
      : site.roomName
        ? `${episodeLabel(site)} · Sala ${site.roomName}`
        : episodeLabel(site)
    if (!privacy) {
      if (useAnimeCover && site.cover)
        presenceData.largeImageKey = site.cover
      if (presenceData.type === ActivityType.Watching)
        presenceData.largeImageText = `${site.animeTitle} no AnimeVerse`
      if (usePresenceName)
        presenceData.name = site.animeTitle
    }

    if (playback?.isPlaying) {
      presenceData.smallImageKey = Assets.Play
      presenceData.smallImageText = 'Reproduzindo'
      if (playback.duration > 0) {
        const elapsed = playback.position + (Date.now() - playback.updatedAt) / 1000
        const [start, end] = getTimestamps(Math.min(elapsed, playback.duration), playback.duration)
        presenceData.startTimestamp = start
        presenceData.endTimestamp = end
      }
    }
    else if (playback) {
      presenceData.smallImageKey = Assets.Pause
      presenceData.smallImageText = 'Pausado'
      delete presenceData.startTimestamp
    }

    if (showButtons && !privacy) {
      presenceData.buttons = [
        { label: 'Assistir episódio', url: `${origin}${pathname}` },
      ]
    }
  }
  else if (site?.page === 'anime') {
    presenceData.details = 'Vendo detalhes de um anime'
    if (!privacy) {
      presenceData.state = site.animeTitle
      if (useAnimeCover && site.cover)
        presenceData.largeImageKey = site.cover
      if (showButtons) {
        presenceData.buttons = [
          { label: 'Ver anime', url: `${origin}${pathname}` },
        ]
      }
    }
    presenceData.smallImageKey = Assets.Reading
    presenceData.smallImageText = 'Escolhendo um episódio'
  }
  else if (pathname === '/') {
    presenceData.details = 'Na página inicial'
    presenceData.state = 'Escolhendo um anime'
  }
  else if (pathname.startsWith('/browse')) {
    presenceData.details = 'Explorando o catálogo'
    presenceData.state = 'Procurando a próxima aventura'
    presenceData.smallImageKey = Assets.Search
    presenceData.smallImageText = 'Procurando'
  }
  else if (pathname.startsWith('/rooms')) {
    presenceData.details = 'Procurando uma sala'
    presenceData.state = 'Para assistir com a galera'
    presenceData.smallImageKey = Assets.Search
    presenceData.smallImageText = 'Salas'
  }
  else if (pathname.startsWith('/profile/')) {
    const username = profileUsername(pathname)
    presenceData.details = 'Vendo um perfil'
    if (!privacy && username) {
      presenceData.state = `@${username}`
      if (showButtons) {
        presenceData.buttons = [
          { label: 'Ver perfil', url: `${origin}${pathname}` },
        ]
      }
    }
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = 'Comunidade'
  }
  else if (pathname.startsWith('/vip')) {
    presenceData.details = 'Conhecendo o AnimeVerse VIP'
  }
  else if (pathname.startsWith('/settings')) {
    presenceData.details = 'Ajustando as configurações'
  }
  else if (pathname.startsWith('/anime/') || pathname.startsWith('/watch/')) {
    // A página ainda está carregando os dados do anime.
    presenceData.details = 'Carregando um anime'
  }

  if (!showTimestamps) {
    delete presenceData.startTimestamp
    delete presenceData.endTimestamp
  }

  presence.setActivity(presenceData)
})
