import { Assets, StatusDisplayType } from 'premid'

const presence = new Presence({
  clientId: '1550487889195049100',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/S/StaffMeets/assets/logo.png',
}

interface JobData {
  title?: string
  org?: string
  orgUrl?: string
  orgLogo?: string
  employmentType?: string
}

interface ProjectData {
  name?: string
  logo?: string
}

const RESTRICTED_PREFIXES = [
  '/admin',
  '/api',
  '/invite',
  '/preview',
]
const ERROR_HEADINGS = /^(?:403|404|500|502|503|not found|page not found|page introuvable|access denied|accès refusé|forbidden|interdit)$/i
const logoValidityCache = new Map<string, boolean>()

async function getStrings() {
  return presence.getStrings({
    browsing: 'general.browsing',
    viewHome: 'general.viewHome',
    viewPage: 'general.viewPage',
    search: 'general.search',
    searchFor: 'general.searchFor',
    reading: 'general.reading',
    writing: 'general.writing',
    terms: 'general.terms',
    privacy: 'general.privacy',
    cookie: 'general.cookie',
    support: 'general.support',
    accountSettings: 'staffmeets.accountSettings',
    browsingJobs: 'staffmeets.browsingJobs',
    buttonBrowseJobs: 'staffmeets.buttonBrowseJobs',
    buttonViewOffer: 'staffmeets.buttonViewOffer',
    buttonViewProject: 'staffmeets.buttonViewProject',
    candidateProfile: 'staffmeets.candidateProfile',
    candidateSpace: 'staffmeets.candidateSpace',
    configuringAccount: 'staffmeets.configuringAccount',
    connectingDiscord: 'staffmeets.connectingDiscord',
    creatingAnnouncement: 'staffmeets.creatingAnnouncement',
    dashboard: 'staffmeets.dashboard',
    editingProfile: 'staffmeets.editingProfile',
    evaluatingCandidates: 'staffmeets.evaluatingCandidates',
    exploringOpportunities: 'staffmeets.exploringOpportunities',
    forOrganization: 'staffmeets.forOrganization',
    forOrganizationWithType: 'staffmeets.forOrganizationWithType',
    gettingStarted: 'staffmeets.gettingStarted',
    legalNotice: 'staffmeets.legalNotice',
    managingActivities: 'staffmeets.managingActivities',
    managingApplications: 'staffmeets.managingApplications',
    managingJobPostings: 'staffmeets.managingJobPostings',
    managingListings: 'staffmeets.managingListings',
    managingProjects: 'staffmeets.managingProjects',
    myApplications: 'staffmeets.myApplications',
    newJobPosting: 'staffmeets.newJobPosting',
    projectOverview: 'staffmeets.projectOverview',
    publishedListings: 'staffmeets.publishedListings',
    recruiterSpace: 'staffmeets.recruiterSpace',
    recruitmentOffer: 'staffmeets.recruitmentOffer',
    reviewingApplicants: 'staffmeets.reviewingApplicants',
    settingUpAccount: 'staffmeets.settingUpAccount',
    signingIn: 'staffmeets.signingIn',
    trackingApplications: 'staffmeets.trackingApplications',
    typeContract: 'staffmeets.typeContract',
    typeFullTime: 'staffmeets.typeFullTime',
    typeInternship: 'staffmeets.typeInternship',
    typePartTime: 'staffmeets.typePartTime',
    typeVolunteer: 'staffmeets.typeVolunteer',
    viewingAProject: 'staffmeets.viewingAProject',
    viewingJobOffer: 'staffmeets.viewingJobOffer',
    viewingOffer: 'staffmeets.viewingOffer',
    viewingProject: 'staffmeets.viewingProject',
  })
}

type Strings = Awaited<ReturnType<typeof getStrings>>

function formatString(template: string, ...values: string[]): string {
  return template.replace(/\{(\d+)\}/g, (match, index) => values[Number(index)] ?? match)
}

function isValidHttpUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim())
}

function normalizeLogoUrl(value: unknown): string | undefined {
  if (!isValidHttpUrl(value))
    return undefined

  try {
    const parsed = new URL(value.trim())
    if (parsed.protocol !== 'https:')
      return undefined

    // Reject SVG/ICO (unsupported by Discord Rich Presence) and expiring Discord attachment links
    if (/\.(?:svg|ico)$/i.test(parsed.pathname))
      return undefined
    if (
      (parsed.hostname === 'media.discordapp.net' || parsed.hostname === 'cdn.discordapp.com')
      && parsed.pathname.startsWith('/attachments/')
    ) {
      return undefined
    }

    if (parsed.hostname === 'cdn.discordapp.com' && parsed.pathname.startsWith('/icons/') && !parsed.searchParams.has('size'))
      parsed.searchParams.set('size', '512')

    return parsed.toString()
  }
  catch {
    return undefined
  }
}

function isLogoLoadable(url: string): boolean {
  const cached = logoValidityCache.get(url)
  if (cached !== undefined)
    return cached

  for (const img of document.querySelectorAll<HTMLImageElement>('img')) {
    if (img.complete && (img.src === url || img.currentSrc === url)) {
      const valid = img.naturalWidth > 0
      logoValidityCache.set(url, valid)
      return valid
    }
  }

  logoValidityCache.set(url, false)
  const probe = new Image()
  probe.onload = () => {
    logoValidityCache.set(url, probe.naturalWidth > 0)
  }
  probe.onerror = () => {
    logoValidityCache.set(url, false)
  }
  probe.src = url
  return false
}

function isErrorPage(): boolean {
  if (document.documentElement.id === '__next_error__')
    return true

  const h1Text = document.querySelector('h1')?.textContent?.trim()
  if (h1Text && ERROR_HEADINGS.test(h1Text))
    return true

  const title = document.title.trim()
  if (/^(?:404|403|500)\b|page not found|page introuvable/i.test(title))
    return true

  return false
}

function isRestrictedPath(path: string): boolean {
  return RESTRICTED_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`))
}

function getJsonLdEntities(): Record<string, unknown>[] {
  const entities: Record<string, unknown>[] = []
  const scripts = document.querySelectorAll<HTMLScriptElement>(
    'script[type="application/ld+json"]',
  )

  for (const script of scripts) {
    try {
      const parsed = JSON.parse(script.textContent ?? '')
      if (Array.isArray(parsed?.['@graph'])) {
        for (const item of parsed['@graph']) {
          if (item && typeof item === 'object')
            entities.push(item as Record<string, unknown>)
        }
      }
      else if (parsed && typeof parsed === 'object') {
        entities.push(parsed as Record<string, unknown>)
      }
    }
    catch {
      // Ignore invalid JSON-LD content
    }
  }

  return entities
}

function normalizeEmploymentType(raw: string | undefined, strings: Strings): string | undefined {
  if (!raw)
    return undefined

  const upper = raw.toUpperCase()
  if (upper.includes('VOLUNTEER') || upper.includes('BÉNÉVOLE') || upper.includes('BENEVOLE'))
    return strings.typeVolunteer
  if (upper.includes('FULL') || upper.includes('PLEIN'))
    return strings.typeFullTime
  if (upper.includes('PART') || upper.includes('PARTIEL'))
    return strings.typePartTime
  if (upper.includes('CONTRACT') || upper.includes('FREELANCE') || upper.includes('RÉMUNÉRÉ') || upper.includes('REMUNERE'))
    return strings.typeContract
  if (upper.includes('INTERN') || upper.includes('STAGE'))
    return strings.typeInternship

  return raw
}

function getJobData(strings: Strings): JobData | null {
  for (const entity of getJsonLdEntities()) {
    if (entity['@type'] === 'JobPosting') {
      const title = typeof entity.title === 'string'
        ? entity.title.trim()
        : undefined
      const hiringOrg = entity.hiringOrganization as Record<string, unknown> | undefined
      const org = typeof hiringOrg?.name === 'string'
        ? hiringOrg.name.trim()
        : undefined
      const orgUrl = isValidHttpUrl(hiringOrg?.sameAs)
        ? hiringOrg.sameAs.trim()
        : undefined
      const orgLogo = normalizeLogoUrl(hiringOrg?.logo)
      const employmentType = typeof entity.employmentType === 'string'
        ? normalizeEmploymentType(entity.employmentType, strings)
        : undefined
      if (title || org) {
        return {
          title,
          org,
          orgUrl,
          orgLogo,
          employmentType,
        }
      }
    }
  }

  const h1 = document.querySelector('h1')?.textContent?.trim()
  if (h1 && !ERROR_HEADINGS.test(h1))
    return { title: h1 }

  return null
}

function getProjectData(): ProjectData | null {
  for (const entity of getJsonLdEntities()) {
    if (entity['@type'] === 'Organization') {
      const name = typeof entity.name === 'string'
        ? entity.name.trim()
        : undefined
      const logo = normalizeLogoUrl(entity.logo)
      if (name)
        return { name, logo }
    }
  }

  const h1 = document.querySelector('h1')?.textContent?.trim()
  if (h1 && !ERROR_HEADINGS.test(h1))
    return { name: h1 }

  return null
}

function getSearchQuery(): string | null {
  const searchParams = new URLSearchParams(document.location.search)
  const searchParam = searchParams.get('q') ?? searchParams.get('search')
  if (searchParam?.trim())
    return searchParam.trim()

  const searchInput = document.querySelector<HTMLInputElement>(
    'input[type="search"], input[placeholder*="search" i], input[placeholder*="recherche" i]',
  )
  if (searchInput?.value?.trim())
    return searchInput.value.trim()

  return null
}

presence.on('UpdateData', async () => {
  const { pathname, href, origin } = document.location
  const localeMatch = pathname.match(/^\/([a-z]{2})(?:\/|$)/i)
  const urlLocale = localeMatch?.[1] ?? 'en'
  const path = pathname.replace(/^\/[a-z]{2}(?:\/|$)/i, '/').replace(/\/$/, '') || '/'

  // Never show presence on error (404/403/500) or restricted/inaccessible pages
  if (isErrorPage() || isRestrictedPath(path)) {
    presence.clearActivity()
    return
  }

  const [
    strings,
    privacySetting,
    showCoverSetting,
    showRoleTypeSetting,
    timestampSetting,
    buttonsSetting,
  ] = await Promise.all([
    getStrings(),
    presence.getSetting<boolean>('privacy').catch(() => false),
    presence.getSetting<boolean>('showCover').catch(() => true),
    presence.getSetting<boolean>('showRoleType').catch(() => true),
    presence.getSetting<boolean>('timestamp').catch(() => true),
    presence.getSetting<boolean>('buttons').catch(() => true),
  ])

  const privacy = privacySetting ?? false
  const showCover = (showCoverSetting ?? true) && !privacy
  const showRoleType = (showRoleTypeSetting ?? true) && !privacy
  const showTimestamp = timestampSetting ?? true
  const showButtons = (buttonsSetting ?? true) && !privacy

  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
    statusDisplayType: StatusDisplayType.Name,
  }

  if (path === '/') {
    presenceData.details = strings.viewHome
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.browsing
  }
  else if (path === '/jobs') {
    const query = getSearchQuery()
    if (query && !privacy) {
      presenceData.details = strings.searchFor
      presenceData.state = query
      presenceData.smallImageKey = Assets.Search
      presenceData.smallImageText = strings.search
    }
    else {
      presenceData.details = strings.browsingJobs
      presenceData.state = strings.exploringOpportunities
      presenceData.smallImageKey = Assets.Search
      presenceData.smallImageText = strings.browsing
    }

    if (!privacy) {
      presenceData.detailsUrl = href
      presenceData.largeImageUrl = href
    }

    if (showButtons) {
      presenceData.buttons = [
        {
          label: strings.buttonBrowseJobs,
          url: href,
        },
      ]
    }
  }
  else if (path.startsWith('/jobs/')) {
    const job = getJobData(strings)
    if (!job) {
      presence.clearActivity()
      return
    }

    if (privacy) {
      presenceData.details = strings.viewingJobOffer
      presenceData.state = strings.recruitmentOffer
      presenceData.smallImageKey = Assets.Viewing
      presenceData.smallImageText = strings.viewingJobOffer
    }
    else {
      presenceData.details = job.title
        ? formatString(strings.viewingOffer, job.title)
        : strings.viewingJobOffer
      presenceData.detailsUrl = href
      presenceData.statusDisplayType = StatusDisplayType.Details

      const typeDisplay = showRoleType ? job.employmentType : undefined
      if (job.org) {
        presenceData.state = typeDisplay
          ? formatString(strings.forOrganizationWithType, job.org, typeDisplay)
          : formatString(strings.forOrganization, job.org)
        if (job.orgUrl)
          presenceData.stateUrl = job.orgUrl
      }
      else {
        presenceData.state = strings.recruitmentOffer
      }

      if (showCover && job.orgLogo && isLogoLoadable(job.orgLogo)) {
        presenceData.largeImageKey = job.orgLogo
        presenceData.smallImageKey = ActivityAssets.Logo
        presenceData.smallImageText = 'StaffMeets'
      }
      else {
        presenceData.smallImageKey = Assets.Viewing
        presenceData.smallImageText = strings.viewingJobOffer
      }
      presenceData.largeImageUrl = job.orgUrl ?? href

      if (showButtons) {
        presenceData.buttons = [
          {
            label: strings.buttonViewOffer,
            url: href,
          },
          job.orgUrl
            ? {
                label: strings.buttonViewProject,
                url: job.orgUrl,
              }
            : {
                label: strings.buttonBrowseJobs,
                url: `${origin}/${urlLocale}/jobs`,
              },
        ]
      }
    }
  }
  else if (path.startsWith('/projects/')) {
    const project = getProjectData()
    if (!project) {
      presence.clearActivity()
      return
    }

    if (privacy) {
      presenceData.details = strings.viewingAProject
      presenceData.state = strings.projectOverview
      presenceData.smallImageKey = Assets.Viewing
      presenceData.smallImageText = strings.viewingAProject
    }
    else {
      presenceData.details = project.name
        ? formatString(strings.viewingProject, project.name)
        : strings.viewingAProject
      presenceData.state = strings.projectOverview
      presenceData.detailsUrl = href
      presenceData.largeImageUrl = href
      presenceData.statusDisplayType = StatusDisplayType.Details

      if (showCover && project.logo && isLogoLoadable(project.logo)) {
        presenceData.largeImageKey = project.logo
        presenceData.smallImageKey = ActivityAssets.Logo
        presenceData.smallImageText = 'StaffMeets'
      }
      else {
        presenceData.smallImageKey = Assets.Viewing
        presenceData.smallImageText = strings.viewingAProject
      }

      if (showButtons) {
        presenceData.buttons = [
          {
            label: strings.buttonViewProject,
            url: href,
          },
          {
            label: strings.buttonBrowseJobs,
            url: `${origin}/${urlLocale}/jobs`,
          },
        ]
      }
    }
  }
  else if (path === '/dashboard' || path === '/app' || path === '/app/dashboard') {
    presenceData.details = strings.dashboard
    presenceData.state = strings.managingActivities
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.dashboard
  }
  else if (path.startsWith('/app/projects')) {
    presenceData.details = strings.managingProjects
    presenceData.state = strings.managingActivities
    presenceData.smallImageKey = Assets.Writing
    presenceData.smallImageText = strings.writing
  }
  else if (path.startsWith('/app/jobs')) {
    presenceData.details = strings.managingJobPostings
    presenceData.state = strings.publishedListings
    presenceData.smallImageKey = Assets.Writing
    presenceData.smallImageText = strings.writing
  }
  else if (path.startsWith('/app/applications')) {
    presenceData.details = strings.myApplications
    presenceData.state = strings.trackingApplications
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.browsing
  }
  else if (path.startsWith('/app/profile')) {
    presenceData.details = strings.candidateProfile
    presenceData.state = strings.editingProfile
    presenceData.smallImageKey = Assets.Writing
    presenceData.smallImageText = strings.writing
  }
  else if (path.startsWith('/app/settings')) {
    presenceData.details = strings.accountSettings
    presenceData.state = strings.configuringAccount
    presenceData.smallImageKey = Assets.Writing
    presenceData.smallImageText = strings.writing
  }
  else if (path.startsWith('/app/')) {
    presenceData.details = strings.dashboard
    presenceData.state = strings.managingActivities
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.dashboard
  }
  else if (path.startsWith('/candidate')) {
    presenceData.smallImageKey = Assets.Writing
    presenceData.smallImageText = strings.writing
    if (path.includes('/profile')) {
      presenceData.details = strings.candidateProfile
      presenceData.state = strings.editingProfile
    }
    else if (path.includes('/applications')) {
      presenceData.details = strings.myApplications
      presenceData.state = strings.trackingApplications
    }
    else {
      presenceData.details = strings.candidateSpace
      presenceData.state = strings.managingApplications
    }
  }
  else if (path.startsWith('/recruiter')) {
    presenceData.smallImageKey = Assets.Writing
    presenceData.smallImageText = strings.writing
    if (path.includes('/jobs')) {
      presenceData.details = strings.managingJobPostings
      presenceData.state = strings.publishedListings
    }
    else if (path.includes('/applications')) {
      presenceData.details = strings.reviewingApplicants
      presenceData.state = strings.evaluatingCandidates
    }
    else if (path.includes('/create') || path.includes('/new')) {
      presenceData.details = strings.newJobPosting
      presenceData.state = strings.creatingAnnouncement
    }
    else {
      presenceData.details = strings.recruiterSpace
      presenceData.state = strings.managingListings
    }
  }
  else if (path.startsWith('/onboarding')) {
    presenceData.details = strings.gettingStarted
    presenceData.state = strings.settingUpAccount
    presenceData.smallImageKey = Assets.Writing
    presenceData.smallImageText = strings.writing
  }
  else if (path.startsWith('/login')) {
    presenceData.details = strings.signingIn
    presenceData.state = strings.connectingDiscord
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.signingIn
  }
  else if (path === '/terms' || path === '/legal/terms') {
    presenceData.details = strings.viewPage
    presenceData.state = strings.terms
    presenceData.smallImageKey = Assets.Reading
    presenceData.smallImageText = strings.reading
  }
  else if (path === '/privacy' || path === '/legal/privacy') {
    presenceData.details = strings.viewPage
    presenceData.state = strings.privacy
    presenceData.smallImageKey = Assets.Reading
    presenceData.smallImageText = strings.reading
  }
  else if (path === '/cookie-policy' || path === '/legal/cookies') {
    presenceData.details = strings.viewPage
    presenceData.state = strings.cookie
    presenceData.smallImageKey = Assets.Reading
    presenceData.smallImageText = strings.reading
  }
  else if (path === '/legal/mentions-legales') {
    presenceData.details = strings.viewPage
    presenceData.state = strings.legalNotice
    presenceData.smallImageKey = Assets.Reading
    presenceData.smallImageText = strings.reading
  }
  else if (path === '/support' || path.startsWith('/support/')) {
    presenceData.details = strings.viewPage
    presenceData.state = strings.support
    presenceData.smallImageKey = Assets.Question
    presenceData.smallImageText = strings.support
  }
  else {
    // Unknown or inaccessible page: do not display a misleading presence
    presence.clearActivity()
    return
  }

  if (!showTimestamp)
    delete presenceData.startTimestamp

  if (presenceData.details)
    presence.setActivity(presenceData)
  else
    presence.clearActivity()
})
