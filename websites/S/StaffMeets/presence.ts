import type StaffMeetsStrings from './StaffMeets.json'
import { Assets, StatusDisplayType } from 'premid'

declare global {
  interface StringKeys {
    staffmeets: keyof typeof StaffMeetsStrings
  }
}

const presence = new Presence({
  clientId: '1550487889195049100',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.imgur.com/RUDOez4.png',
}

interface JobData {
  title?: string
  org?: string
  orgUrl?: string
  logo?: string
  employmentType?: string
}

interface ProjectData {
  name?: string
  logo?: string
}

const INACCESSIBLE_PREFIXES = ['/admin', '/api', '/invite', '/preview']
const ERROR_PAGE_REGEX = /^(?:401|403|404|500|502|503)\b|\b(?:page not found|not found|page introuvable|access denied|accès refusé|unauthorized|forbidden)\b/i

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
    browsingJobs: 'staffmeets.browsingJobs',
    exploringOpportunities: 'staffmeets.exploringOpportunities',
    viewingJobOffer: 'staffmeets.viewingJobOffer',
    viewingOffer: 'staffmeets.viewingOffer',
    forOrganization: 'staffmeets.forOrganization',
    forOrganizationWithType: 'staffmeets.forOrganizationWithType',
    recruitmentOffer: 'staffmeets.recruitmentOffer',
    viewingAProject: 'staffmeets.viewingAProject',
    viewingProject: 'staffmeets.viewingProject',
    projectCommunity: 'staffmeets.projectCommunity',
    dashboard: 'staffmeets.dashboard',
    managingActivities: 'staffmeets.managingActivities',
    candidateSpace: 'staffmeets.candidateSpace',
    managingApplications: 'staffmeets.managingApplications',
    candidateProfile: 'staffmeets.candidateProfile',
    editingProfile: 'staffmeets.editingProfile',
    myApplications: 'staffmeets.myApplications',
    trackingApplications: 'staffmeets.trackingApplications',
    recruiterSpace: 'staffmeets.recruiterSpace',
    managingListings: 'staffmeets.managingListings',
    managingJobPostings: 'staffmeets.managingJobPostings',
    publishedListings: 'staffmeets.publishedListings',
    reviewingApplicants: 'staffmeets.reviewingApplicants',
    evaluatingCandidates: 'staffmeets.evaluatingCandidates',
    newJobPosting: 'staffmeets.newJobPosting',
    creatingAnnouncement: 'staffmeets.creatingAnnouncement',
    gettingStarted: 'staffmeets.gettingStarted',
    settingUpAccount: 'staffmeets.settingUpAccount',
    signingIn: 'staffmeets.signingIn',
    connectingDiscord: 'staffmeets.connectingDiscord',
    legalNotice: 'staffmeets.legalNotice',
    buttonViewOffer: 'staffmeets.buttonViewOffer',
    buttonViewProject: 'staffmeets.buttonViewProject',
    buttonBrowseJobs: 'staffmeets.buttonBrowseJobs',
    typeVolunteer: 'staffmeets.typeVolunteer',
    typeFullTime: 'staffmeets.typeFullTime',
    typePartTime: 'staffmeets.typePartTime',
    typeContract: 'staffmeets.typeContract',
    typeInternship: 'staffmeets.typeInternship',
  })
}

type Strings = Awaited<ReturnType<typeof getStrings>>

function formatString(template: string, ...values: string[]): string {
  return template.replace(/\{(\d+)\}/g, (match, index) => values[Number(index)] ?? match)
}

function isValidImageUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !/^https:\/\//.test(url) || url.endsWith('/og-image.png'))
    return false

  try {
    const parsed = new URL(url)
    // Discord Rich Presence cannot proxy external images hosted on Discord's own CDN
    if (parsed.hostname === 'cdn.discordapp.com' || parsed.hostname === 'media.discordapp.net')
      return false
    return /\.(?:png|jpe?g|webp|gif)$/i.test(parsed.pathname)
  }
  catch {
    return false
  }
}

function isInaccessiblePage(path: string): boolean {
  if (INACCESSIBLE_PREFIXES.some(prefix => path === prefix || path.startsWith(`${prefix}/`)))
    return true

  if (document.getElementById('__next_error__'))
    return true

  const h1 = document.querySelector('h1')?.textContent?.trim() ?? ''
  if (ERROR_PAGE_REGEX.test(h1) || ERROR_PAGE_REGEX.test(document.title))
    return true

  return false
}

function getJsonLdEntities(): Record<string, any>[] {
  const entities: Record<string, any>[] = []
  const jsonLdScripts = document.querySelectorAll<HTMLScriptElement>(
    'script[type="application/ld+json"]',
  )

  for (const script of jsonLdScripts) {
    try {
      const data = JSON.parse(script.textContent ?? '')
      if (Array.isArray(data?.['@graph'])) {
        for (const item of data['@graph']) {
          if (item && typeof item === 'object')
            entities.push(item)
        }
      }
      else if (data && typeof data === 'object') {
        entities.push(data)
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

function getOgImage(): string | undefined {
  const content = document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content
  return isValidImageUrl(content)
    ? content
    : undefined
}

function getJobData(strings: Strings): JobData | null {
  for (const entity of getJsonLdEntities()) {
    if (entity['@type'] === 'JobPosting') {
      const title = typeof entity.title === 'string'
        ? entity.title.trim()
        : undefined
      const org = typeof entity.hiringOrganization?.name === 'string'
        ? entity.hiringOrganization.name.trim()
        : undefined
      const orgUrl = typeof entity.hiringOrganization?.sameAs === 'string' && /^https:\/\//.test(entity.hiringOrganization.sameAs)
        ? entity.hiringOrganization.sameAs
        : undefined
      const logo = isValidImageUrl(entity.hiringOrganization?.logo)
        ? entity.hiringOrganization.logo
        : getOgImage()
      const employmentType = typeof entity.employmentType === 'string'
        ? normalizeEmploymentType(entity.employmentType, strings)
        : undefined
      if (title || org)
        return { title, org, orgUrl, logo, employmentType }
    }
  }

  const h1 = document.querySelector('h1')?.textContent?.trim()
  if (h1 && !ERROR_PAGE_REGEX.test(h1))
    return { title: h1, logo: getOgImage() }

  return null
}

function getProjectData(): ProjectData | null {
  for (const entity of getJsonLdEntities()) {
    if (entity['@type'] === 'Organization') {
      const name = typeof entity.name === 'string'
        ? entity.name.trim()
        : undefined
      const logo = isValidImageUrl(entity.logo)
        ? entity.logo
        : getOgImage()
      if (name)
        return { name, logo }
    }
  }

  const h1 = document.querySelector('h1')?.textContent?.trim()
  if (h1 && !ERROR_PAGE_REGEX.test(h1))
    return { name: h1, logo: getOgImage() }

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

  if (isInaccessiblePage(path)) {
    presence.clearActivity()
    return
  }

  const [strings, privacySetting, coverSetting, showRoleTypeSetting, timestampSetting, buttonsSetting] = await Promise.all([
    getStrings(),
    presence.getSetting<boolean>('privacy').catch(() => false),
    presence.getSetting<boolean>('cover').catch(() => true),
    presence.getSetting<boolean>('showRoleType').catch(() => true),
    presence.getSetting<boolean>('timestamp').catch(() => true),
    presence.getSetting<boolean>('buttons').catch(() => true),
  ])

  const privacy = privacySetting ?? false
  const showCover = (coverSetting ?? true) && !privacy
  const showRoleType = (showRoleTypeSetting ?? true) && !privacy
  const showTimestamp = timestampSetting ?? true
  const showButtons = (buttonsSetting ?? true) && !privacy

  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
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
    }
    else {
      presenceData.details = job.title
        ? formatString(strings.viewingOffer, job.title)
        : strings.viewingJobOffer
      presenceData.statusDisplayType = StatusDisplayType.Details
      presenceData.detailsUrl = href
      presenceData.largeImageUrl = href

      if (showCover && job.logo)
        presenceData.largeImageKey = job.logo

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

      if (showButtons) {
        presenceData.buttons = [
          {
            label: strings.buttonViewOffer,
            url: href,
          },
          {
            label: strings.buttonBrowseJobs,
            url: `${origin}/${urlLocale}/jobs`,
          },
        ]
      }
    }
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.viewingJobOffer
  }
  else if (path.startsWith('/projects/')) {
    const project = getProjectData()
    if (!project) {
      presence.clearActivity()
      return
    }

    if (privacy) {
      presenceData.details = strings.viewingAProject
      presenceData.state = strings.projectCommunity
    }
    else {
      presenceData.details = project.name
        ? formatString(strings.viewingProject, project.name)
        : strings.viewingAProject
      presenceData.state = strings.projectCommunity
      presenceData.statusDisplayType = StatusDisplayType.Details
      presenceData.detailsUrl = href
      presenceData.largeImageUrl = href

      if (showCover && project.logo)
        presenceData.largeImageKey = project.logo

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
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.viewingAProject
  }
  else if (path === '/dashboard' || path === '/app' || path.startsWith('/app/')) {
    if (privacy) {
      presenceData.details = strings.browsing
      presenceData.smallImageKey = Assets.Viewing
      presenceData.smallImageText = strings.browsing
    }
    else if (path.includes('/profile')) {
      presenceData.details = strings.candidateProfile
      presenceData.state = strings.editingProfile
      presenceData.smallImageKey = Assets.Writing
      presenceData.smallImageText = strings.writing
    }
    else if (path.includes('/applications')) {
      presenceData.details = path.includes('/recruiter')
        ? strings.reviewingApplicants
        : strings.myApplications
      presenceData.state = path.includes('/recruiter')
        ? strings.evaluatingCandidates
        : strings.trackingApplications
      presenceData.smallImageKey = Assets.Writing
      presenceData.smallImageText = strings.writing
    }
    else if (path.includes('/create') || path.includes('/new')) {
      presenceData.details = strings.newJobPosting
      presenceData.state = strings.creatingAnnouncement
      presenceData.smallImageKey = Assets.Writing
      presenceData.smallImageText = strings.writing
    }
    else if (path.includes('/jobs')) {
      presenceData.details = strings.managingJobPostings
      presenceData.state = strings.publishedListings
      presenceData.smallImageKey = Assets.Writing
      presenceData.smallImageText = strings.writing
    }
    else if (path.includes('/recruiter')) {
      presenceData.details = strings.recruiterSpace
      presenceData.state = strings.managingListings
      presenceData.smallImageKey = Assets.Writing
      presenceData.smallImageText = strings.writing
    }
    else if (path.includes('/candidate')) {
      presenceData.details = strings.candidateSpace
      presenceData.state = strings.managingApplications
      presenceData.smallImageKey = Assets.Writing
      presenceData.smallImageText = strings.writing
    }
    else {
      presenceData.details = strings.dashboard
      presenceData.state = strings.managingActivities
      presenceData.smallImageKey = Assets.Viewing
      presenceData.smallImageText = strings.dashboard
    }
  }
  else if (path.startsWith('/candidate')) {
    if (privacy) {
      presenceData.details = strings.browsing
      presenceData.smallImageKey = Assets.Viewing
      presenceData.smallImageText = strings.browsing
    }
    else {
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
  }
  else if (path.startsWith('/recruiter')) {
    if (privacy) {
      presenceData.details = strings.browsing
      presenceData.smallImageKey = Assets.Viewing
      presenceData.smallImageText = strings.browsing
    }
    else {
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
  else if (path.startsWith('/support')) {
    presenceData.details = strings.viewPage
    presenceData.state = strings.support
    presenceData.smallImageKey = Assets.Question
    presenceData.smallImageText = strings.support
  }
  else {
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
