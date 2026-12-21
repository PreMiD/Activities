import { Assets } from 'premid'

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
  employmentType?: string
}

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
    previewingOffer: 'staffmeets.previewingOffer',
    reviewingAnnouncement: 'staffmeets.reviewingAnnouncement',
    signingIn: 'staffmeets.signingIn',
    connectingDiscord: 'staffmeets.connectingDiscord',
    buttonViewOffer: 'staffmeets.buttonViewOffer',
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
  const jsonLdScripts = document.querySelectorAll<HTMLScriptElement>(
    'script[type="application/ld+json"]',
  )

  for (const script of jsonLdScripts) {
    try {
      const data = JSON.parse(script.textContent ?? '')
      if (data?.['@type'] === 'JobPosting') {
        const title = typeof data.title === 'string'
          ? data.title.trim()
          : undefined
        const org = typeof data.hiringOrganization?.name === 'string'
          ? data.hiringOrganization.name.trim()
          : undefined
        const employmentType = typeof data.employmentType === 'string'
          ? normalizeEmploymentType(data.employmentType, strings)
          : undefined
        if (title || org)
          return { title, org, employmentType }
      }
    }
    catch {
      // Ignore invalid JSON-LD content
    }
  }

  const h1 = document.querySelector('h1')?.textContent?.trim()
  if (h1)
    return { title: h1 }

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

  const [strings, privacySetting, showRoleTypeSetting, timestampSetting, buttonsSetting] = await Promise.all([
    getStrings(),
    presence.getSetting<boolean>('privacy').catch(() => false),
    presence.getSetting<boolean>('showRoleType').catch(() => true),
    presence.getSetting<boolean>('timestamp').catch(() => true),
    presence.getSetting<boolean>('buttons').catch(() => true),
  ])

  const privacy = privacySetting ?? false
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
    if (privacy) {
      presenceData.details = strings.viewingJobOffer
      presenceData.state = strings.recruitmentOffer
    }
    else {
      presenceData.details = job?.title
        ? formatString(strings.viewingOffer, job.title)
        : strings.viewingJobOffer
      const typeDisplay = showRoleType ? job?.employmentType : undefined
      if (job?.org) {
        presenceData.state = typeDisplay
          ? formatString(strings.forOrganizationWithType, job.org, typeDisplay)
          : formatString(strings.forOrganization, job.org)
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
  else if (path === '/dashboard') {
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
  else if (path.startsWith('/preview')) {
    presenceData.details = strings.previewingOffer
    presenceData.state = strings.reviewingAnnouncement
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.browsing
  }
  else if (path.startsWith('/login')) {
    presenceData.details = strings.signingIn
    presenceData.state = strings.connectingDiscord
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.signingIn
  }
  else if (path.startsWith('/terms')) {
    presenceData.details = strings.viewPage
    presenceData.state = strings.terms
    presenceData.smallImageKey = Assets.Reading
    presenceData.smallImageText = strings.reading
  }
  else if (path.startsWith('/privacy')) {
    presenceData.details = strings.viewPage
    presenceData.state = strings.privacy
    presenceData.smallImageKey = Assets.Reading
    presenceData.smallImageText = strings.reading
  }
  else if (path.startsWith('/cookie-policy')) {
    presenceData.details = strings.viewPage
    presenceData.state = strings.cookie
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
    const heading = !privacy
      ? document.querySelector('h1')?.textContent?.trim()
      : undefined
    presenceData.details = heading ? strings.viewPage : strings.browsing
    if (heading)
      presenceData.state = heading
    presenceData.smallImageKey = Assets.Viewing
    presenceData.smallImageText = strings.browsing
  }

  if (!showTimestamp)
    delete presenceData.startTimestamp

  if (presenceData.details)
    presence.setActivity(presenceData)
  else
    presence.clearActivity()
})
