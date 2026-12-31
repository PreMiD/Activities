import { ActivityType, Assets, getTimestamps } from 'premid'

/* Application ID do app no Discord Developer Portal (General Information → Application ID). */
const presence = new Presence({ clientId: '1581797806958715004' })

/* logo no imgur (o Discord não consegue baixar imagens do yok.digital) */
const LOGO = 'https://i.imgur.com/TH1H1SM.png'
const inicioNavegacao = Math.floor(Date.now() / 1000)

interface DadosEpisodio {
  tipo?: undefined
  anime: string
  filme: boolean
  temporada: number
  episodio: string
  ova: boolean
  titulo_ep: string
  capa: string
  capa_tmdb?: string
  link: string
}
interface DadosDetalhes {
  tipo: 'detalhes'
  anime?: string
  categoria?: string
  ano?: number
  status?: string
  temporadas?: number
  episodios?: number
  nota?: number
  generos?: string[]
  filme?: boolean
  capa_tmdb?: string
  link?: string
}
interface DadosVideo { atual: number, duracao: number, pausado: boolean, quando: number }

let video: DadosVideo | null = null

/* o vídeo do watch.php fica num iframe (play2/play3/players externos): o iframe.ts manda o tempo */
presence.on('iFrameData', (d: unknown) => {
  const v = d as Partial<DadosVideo>
  if (typeof v?.duracao === 'number' && v.duracao > 0 && typeof v.atual === 'number') {
    video = {
      atual: v.atual,
      duracao: v.duracao,
      pausado: !!v.pausado,
      quando: Date.now(),
    }
  }
})

/* dados que o site coloca na página (<script id="yk-presenca">) */
function dadosPagina(): DadosEpisodio | DadosDetalhes | null {
  const el = document.querySelector('#yk-presenca')
  if (!el?.textContent)
    return null
  try {
    return JSON.parse(el.textContent) as DadosEpisodio | DadosDetalhes
  }
  catch {
    return null
  }
}

function cortar(t: string, max = 120) {
  return t.length > max
    ? `${t.slice(0, max - 3)}...`
    : t
}

function textoEpisodio(d: DadosEpisodio): string {
  if (d.filme)
    return 'Filme'
  const partes: string[] = []
  if (d.temporada > 0)
    partes.push(`Temporada ${d.temporada}`)
  partes.push(d.ova
    ? 'OVA'
    : `Episódio ${d.episodio}`)
  let t = partes.join(' · ')
  if (d.titulo_ep)
    t += ` — ${d.titulo_ep}`
  return cortar(t)
}

function textoDetalhes(d: DadosDetalhes): string {
  const tipos: Record<string, string> = { anime: 'Anime', desenho: 'Desenho', movie: 'Filme' }
  const partes: string[] = [tipos[d.categoria ?? 'anime'] ?? 'Anime']
  if (d.ano)
    partes.push(String(d.ano))
  if (!d.filme && d.temporadas) {
    partes.push(`${d.temporadas} ${d.temporadas === 1
      ? 'temporada'
      : 'temporadas'}`)
  }
  if (!d.filme && d.episodios) {
    partes.push(`${d.episodios} ${d.episodios === 1
      ? 'episódio'
      : 'episódios'}`)
  }
  if (d.nota)
    partes.push(`★ ${String(d.nota).replace('.', ',')}`)
  return cortar(partes.join(' · '))
}

/* várias tags <video> na página (miniaturas, abertura…): vale a que está tocando; senão, a principal */
function escolherVideo(lista: HTMLVideoElement[], principal: string): HTMLVideoElement | null {
  const validos = lista.filter(v => Number.isFinite(v.duration) && v.duration > 0)
  return validos.find(v => !v.paused && !v.ended)
    ?? validos.find(v => v.matches(principal))
    ?? validos.sort((a, b) => b.duration - a.duration)[0]
    ?? null
}

/* páginas sem dados do site: o texto vem do endereço da página */
function navegacao(atividade: PresenceData): void {
  const params = new URLSearchParams(document.location.search)
  const busca = (params.get('q') ?? '').trim()
  const genero = (params.get('genero') ?? params.get('g') ?? '').trim()
  const catalogos: Record<string, string> = {
    'catalogo_anime.php': 'Explorando o catálogo de animes',
    'catalogo_mov.php': 'Explorando o catálogo de filmes',
    'catalogo_cartoon.php': 'Explorando o catálogo de desenhos',
  }
  const pagina = document.location.pathname.split('/').pop() || 'home.php'

  if (pagina === 'search.php' || busca) {
    atividade.details = genero ? 'Explorando por gênero' : 'Procurando o que assistir'
    if (genero)
      atividade.state = cortar(genero)
    else if (busca)
      atividade.state = cortar(`“${busca}”`)
    atividade.smallImageKey = Assets.Search
    atividade.smallImageText = 'Pesquisando'
  }
  else if (catalogos[pagina]) {
    atividade.details = catalogos[pagina]
    if (genero)
      atividade.state = `Gênero: ${cortar(genero)}`
    atividade.smallImageKey = Assets.Search
    atividade.smallImageText = 'Explorando'
  }
  else if (pagina === 'calendar.php') {
    atividade.details = 'Vendo o calendário de lançamentos'
    atividade.state = 'O que sai esta semana'
  }
  else if (/minha_lista|watch_later|favorites|watch_history/.test(pagina)) {
    atividade.details = 'Organizando a lista'
    if (/favorites/.test(pagina))
      atividade.state = 'Favoritos'
    else if (/history/.test(pagina))
      atividade.state = 'Histórico'
    else
      atividade.state = 'Ver depois'
    atividade.smallImageKey = Assets.Reading
  }
  else if (pagina === 'profile.php') {
    atividade.details = 'Vendo um perfil'
  }
  else if (pagina === 'solicitar.php') {
    atividade.details = 'Pedindo um anime novo'
  }
  else {
    atividade.details = 'Na página inicial'
    atividade.state = 'Escolhendo o que assistir'
  }
}

presence.on('UpdateData', async () => {
  const atividade: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: LOGO,
    largeImageText: 'YokAnims',
    startTimestamp: inicioNavegacao,
  }

  const d = dadosPagina()

  if (d && d.tipo === 'detalhes' && d.anime) {
    /* anime.php / cartoon.php / movie.php */
    atividade.details = cortar(`Vendo: ${d.anime}`)
    atividade.state = textoDetalhes(d)
    if (d.capa_tmdb)
      atividade.largeImageKey = d.capa_tmdb
    atividade.largeImageText = d.generos?.length
      ? cortar(d.generos.join(', '))
      : d.anime
    atividade.smallImageKey = Assets.Viewing
    atividade.smallImageText = d.status
      ? cortar(d.status)
      : 'Vendo os detalhes'
    if (d.link) {
      atividade.buttons = [
        {
          label: d.filme ? 'Ver o filme' : 'Ver no YokAnims',
          url: d.link,
        },
      ]
    }
  }
  else if (d && d.tipo !== 'detalhes') {
    /* watch.php / viw_cartoon.php */
    const local = escolherVideo([
      ...document.querySelectorAll<HTMLVideoElement>('video'),
    ], '#neb-v')
    if (local) {
      video = {
        atual: local.currentTime,
        duracao: local.duration,
        pausado: local.paused,
        quando: Date.now(),
      }
    }
    if (video && Date.now() - video.quando > 15000)
      video = null // o iframe parou de mandar dados

    atividade.details = cortar(d.anime)
    atividade.state = textoEpisodio(d)
    atividade.largeImageText = d.anime
    if (d.capa_tmdb)
      atividade.largeImageKey = d.capa_tmdb
    if (d.link) {
      atividade.buttons = [
        {
          label: d.filme ? 'Ver o filme' : 'Ver no YokAnims',
          url: d.link,
        },
      ]
    }

    if (video) {
      if (video.pausado) {
        atividade.smallImageKey = Assets.Pause
        atividade.smallImageText = 'Pausado'
        delete atividade.startTimestamp
      }
      else {
        atividade.smallImageKey = Assets.Play
        atividade.smallImageText = 'Assistindo'
        /* o tempo pode ter chegado do player alguns segundos atrás: soma o que passou desde então */
        const atual = Math.min(video.duracao, video.atual + (Date.now() - video.quando) / 1000)
        ;[atividade.startTimestamp, atividade.endTimestamp] = getTimestamps(Math.floor(atual), Math.floor(video.duracao))
      }
    }
  }
  else {
    navegacao(atividade)
  }

  presence.setActivity(atividade)
})
