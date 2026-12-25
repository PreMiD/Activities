import { ActivityType, Assets, getTimestampsFromMedia } from 'premid'

/*
 * Kyrua (kyrua.fr) : activité Discord.
 * Le site donne ce qu'on regarde dans un bloc JSON (#kyrua-presence) : anime, saison, épisode, affiche, liens.
 * Le lecteur indique la version en cours (VF ou VOSTFR) dans data-version.
 */

const presence = new Presence({
  clientId: '1582179864633413745',
})

const LOGO = 'https://kyrua.fr/images/icones/icone-512.png'
const debut = Math.floor(Date.now() / 1000)

interface DonneesKyrua {
  page?: string
  anime?: string
  saison?: string
  film?: boolean
  numero?: number
  titre?: string
  image?: string
  lien?: string
  lienAnime?: string
}

function lireDonnees(): DonneesKyrua {
  try {
    return JSON.parse(document.querySelector('#kyrua-presence')?.textContent ?? '{}') as DonneesKyrua
  }
  catch {
    return {}
  }
}

const PAGES: Record<string, string> = {
  accueil: 'Sur l\'accueil',
  nouveautes: 'Regarde les nouveautés',
  tendances: 'Regarde les tendances',
  simulcasts: 'Regarde les simulcasts',
  explorer: 'Explore le catalogue',
  catalogue: 'Explore le catalogue',
  scans: 'Lit des scans',
  evenements: 'Regarde les événements',
  kyrulists: 'Parcourt les KyruLists',
  profil: 'Regarde un profil',
  equipe: 'Regarde l\'équipe Kyrua',
  dashboard: 'Sur son espace',
  idees: 'Propose des idées',
  vip: 'Regarde l\'offre Premium',
  notifications: 'Lit ses notifications',
}

presence.on('UpdateData', async () => {
  const [confidentiel, montrerAffiche, montrerBoutons] = await Promise.all([
    presence.getSetting<boolean>('confidentiel'),
    presence.getSetting<boolean>('affiche'),
    presence.getSetting<boolean>('boutons'),
  ])
  const d = lireDonnees()
  const presenceData: PresenceData = {
    type: ActivityType.Watching,
    largeImageKey: LOGO,
    startTimestamp: debut,
  }

  if (d.page === 'episode' && !confidentiel) {
    const video = document.querySelector<HTMLVideoElement>('#video')
    const version = (document.querySelector<HTMLElement>('#lecteur')?.dataset.version ?? '').toUpperCase()
    presenceData.details = d.anime
    const suite = version
      ? ` · ${version}`
      : ''
    presenceData.state = d.film
      ? `${d.titre ?? 'Film'}${suite}`
      : `${d.saison ?? ''} · Épisode ${d.numero ?? ''}${suite}`
    if (montrerAffiche && d.image)
      presenceData.largeImageKey = d.image
    presenceData.largeImageText = d.titre ?? d.anime
    if (video && !Number.isNaN(video.duration) && video.duration > 0) {
      if (video.paused) {
        presenceData.smallImageKey = Assets.Pause
        presenceData.smallImageText = 'En pause'
        delete presenceData.startTimestamp
      }
      else {
        presenceData.smallImageKey = Assets.Play
        presenceData.smallImageText = 'En lecture'
        ;[presenceData.startTimestamp, presenceData.endTimestamp] = getTimestampsFromMedia(video)
      }
    }
    if (montrerBoutons && d.lien) {
      const boutonEpisode: ButtonData = { label: 'Regarder l\'épisode', url: d.lien }
      presenceData.buttons = d.lienAnime
        ? [
            boutonEpisode,
            { label: 'Voir l\'anime', url: d.lienAnime },
          ]
        : [boutonEpisode]
    }
  }
  else if (d.page === 'anime' && !confidentiel) {
    presenceData.details = 'Regarde une fiche'
    presenceData.state = d.anime
    if (montrerAffiche && d.image)
      presenceData.largeImageKey = d.image
    if (montrerBoutons && d.lien) {
      presenceData.buttons = [
        { label: 'Voir l\'anime', url: d.lien },
      ]
    }
  }
  else if (confidentiel) {
    presenceData.details = 'Sur Kyrua'
  }
  else {
    presenceData.details = PAGES[d.page ?? ''] ?? 'Parcourt Kyrua'
  }

  presence.setActivity(presenceData)
})
