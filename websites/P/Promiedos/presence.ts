import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '1582913813378900081',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

const promiedosLogo = 'https://i.imgur.com/RpYBAQP.jpeg'

function formatName(value: string): string {
  return decodeURIComponent(value)
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

presence.on('UpdateData', async () => {
  const english = await presence.getSetting<boolean>('english')
  const t = (es: string, en: string): string => english ? en : es
  const url = new URL(document.location.href)
  const path = url.pathname.replace(/\/+$/, '') || '/'

  let details = t('Explorando Promiedos', 'Exploring Promiedos')
  let state = t('Navegando por el fútbol', 'Browsing football')

  // Página principal
  if (path === '/') {
    details = t('Explorando Promiedos', 'Exploring Promiedos')
    state = t('Consultando fútbol', 'Checking football')
  }

  // Calendario
  else if (path === '/calendario') {
    details = t('Consultando calendario', 'Viewing the calendar')
    state = t('Revisando partidos y fechas', 'Checking matches and dates')
  }

  // Partidos de mañana
  else if (path === '/man') {
    details = t('Fixture de mañana', 'Tomorrow\'s fixtures')
    state = t('Consultando próximos partidos', 'Checking upcoming matches')
  }

  // Resultados de ayer
  else if (path === '/ayer') {
    details = t('Resultados de ayer', 'Yesterday\'s results')
    state = t('Consultando resultados', 'Checking results')
  }

  // Tabla histórica
  else if (path === '/tablahistorica') {
    details = t('Tabla histórica', 'All-time table')
    state = t('Consultando posiciones históricas', 'Checking all-time standings')
  }

  // Contacto
  else if (path === '/contacto') {
    details = t('Contacto', 'Contact')
    state = t('Consultando información de contacto', 'Viewing contact information')
  }

  // Información legal
  else if (path === '/legal') {
    details = t('Información legal', 'Legal information')
    state = t('Consultando términos legales', 'Reading legal terms')
  }

  // Privacidad
  else if (path === '/privacidad') {
    details = t('Política de privacidad', 'Privacy policy')
    state = t('Consultando políticas de privacidad', 'Reading the privacy policy')
  }

  // Competiciones
  else if (path.startsWith('/league/')) {
    const parts = path.split('/').filter(Boolean)
    const league = parts[1]
      ? formatName(parts[1])
      : 'Competición'
    const section = parts[3]

    if (section === 'historial') {
      details = t(`Historiales ${league}`, `${league} history`)
      state = t('Consultando historial de la competición', 'Viewing competition history')
    }
    else if (section === 'equipos') {
      details = t('Equipos y estadísticas', 'Teams and statistics')
      state = league
    }
    else {
      details = t('Fixture y tablas', 'Fixtures and tables')
      state = league
    }
  }

  // Equipos
  else if (path.startsWith('/team/')) {
    const parts = path.split('/').filter(Boolean)
    const team = parts[1]
      ? formatName(parts[1])
      : 'Equipo'
    const section = parts[3]

    if (section === 'stadium') {
      details = t(`Estadio ${team}`, `${team} stadium`)
      state = t('Consultando información del estadio', 'Viewing stadium information')
    }
    else {
      details = t(`Consultando ${team}`, `Viewing ${team}`)
      state = t('Explorando equipo', 'Exploring team')
    }
  }

  // Partidos
  else if (path.startsWith('/game/')) {
    const parts = path.split('/').filter(Boolean)
    const match = parts[1] || ''

    const teams = match.split('-vs-')
    const homeTeam = teams[0]
      ? formatName(teams[0])
      : 'Equipo'
    const awayTeam = teams[1]
      ? formatName(teams[1])
      : 'Equipo'

    details = t('Consultando partido', 'Viewing match')
    state = `${homeTeam} vs. ${awayTeam}`
  }

  const presenceData: PresenceData = {
    type: ActivityType.Playing,
    details,
    state,
    largeImageKey: promiedosLogo,
    startTimestamp: browsingTimestamp,
  }

  presence.setActivity(presenceData)
})
