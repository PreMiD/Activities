import { ActivityType } from 'premid'

const presence = new Presence({
  clientId: '782358522628145153',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)
const projectRoute = /^\/jira\/(?:[a-z-]+\/)?(?:[cn]\/)?projects\/([\w-]+)(?:\/(.*))?$/i
const issueKey = /^[a-z]\w*-\d+$/i
const projectKey = /^[a-z]\w*$/i

const sections: Record<string, string> = {
  backlog: 'Viewing a backlog',
  board: 'Viewing a board',
  boards: 'Viewing a board',
  calendar: 'Viewing a calendar',
  code: 'Reviewing code',
  components: 'Browsing components',
  deployments: 'Viewing deployments',
  forms: 'Viewing project forms',
  issues: 'Browsing work items',
  list: 'Viewing a work list',
  pages: 'Viewing project pages',
  releases: 'Viewing releases',
  reports: 'Viewing reports',
  roadmap: 'Viewing a roadmap',
  summary: 'Viewing a project summary',
  timeline: 'Viewing a timeline',
  versions: 'Viewing releases',
  work: 'Browsing work items',
}

const settingsSections: Record<string, string> = {
  access: 'Managing project access',
  apps: 'Managing project apps',
  automation: 'Managing project automation',
  details: 'Editing project details',
  features: 'Managing project features',
  issuetypes: 'Managing work item types',
  notifications: 'Managing project notifications',
  permissions: 'Managing project permissions',
  workflows: 'Managing project workflows',
}

presence.on('UpdateData', async () => {
  const { hostname, pathname, searchParams } = new URL(document.location.href)
  const path = pathname.replace(/\/+$/, '')
  const root = path.toLowerCase()
  const jiraPage = /^(?:\/jira(?:\/|$)|\/browse(?:\/|$)|\/issues(?:\/|$)|\/projects(?:\/|$)|\/secure\/(?:BrowseProjects|CreateIssue|CreateIssueDetails|ManageFilters|Dashboard|ViewPersonalSettings|RapidBoard)\.jspa$)/i

  if (!/^[a-z0-9-]+\.atlassian\.net$/i.test(hostname) || !jiraPage.test(path)
    || /^\/jira\/(?:servicedesk|service-management)(?:\/|$)/i.test(path)) {
    presence.clearActivity()
    return
  }

  const data: PresenceData = {
    name: 'Atlassian Jira',
    type: ActivityType.Playing,
    largeImageKey: 'https://raw.githubusercontent.com/OI1ver/Activities/eba699b88035dca2cbd22050c4391b1b569b1b63/jira-logo.png',
    startTimestamp: browsingTimestamp,
    details: 'Browsing Jira',
  }

  const project = path.match(projectRoute)
  const parts = (project?.[2] ?? '').toLowerCase().split('/')
  const firstSection = parts[0] ?? ''
  const boardSection = /^(?:board|boards)$/.test(firstSection) && /^\d+$/.test(parts[1] ?? '')
    ? parts[2]
    : undefined
  const section = boardSection && Object.hasOwn(sections, boardSection)
    ? boardSection
    : firstSection
  const directIssue = path.match(/^\/browse\/([^/]+)$/i)?.[1]
    ?? (project && /^(?:issues|work)$/.test(section)
      ? project[2]?.split('/')[1]
      : undefined)
  const selectedIssue = project
    ? searchParams.get('selectedIssue')
    : null
  const key = [directIssue, selectedIssue].find(part => part && issueKey.test(part))

  if (/^create (?:an? )?(?:issue|work item)(?:\s*[-–]\s*jira)?$/i.test(document.title)
    || /^\/secure\/CreateIssue(?:Details)?\.jspa$/i.test(path)
    || document.querySelector('[role="dialog"][aria-label="Create issue"], [role="dialog"][aria-label="Create work item"]')) {
    data.details = 'Creating a work item'
  }
  else if (key) {
    data.details = 'Viewing a work item'
  }
  else if (project) {
    if (section === 'settings') {
      const showSections = await presence.getSetting<boolean>('showSettingsSections')
      data.details = (showSections && Object.hasOwn(settingsSections, parts[1] ?? '')
        ? settingsSections[parts[1]!]
        : null)
      ?? 'Editing project settings'
    }
    else {
      data.details = Object.hasOwn(sections, section)
        ? sections[section]
        : 'Viewing a project'
    }
  }
  else if (/^\/projects\/[^/]+\/(?:releases|versions)(?:\/|$)/i.test(path)) {
    data.details = 'Viewing releases'
  }
  else if (/^\/projects\/[^/]+(?:\/|$)/i.test(path)) {
    data.details = 'Viewing a project'
  }
  else if (/^\/(?:jira\/(?:[a-z-]+\/)?projects|projects|secure\/browseprojects\.jspa)$/.test(root)) {
    data.details = 'Browsing projects'
  }
  else if (/^\/jira\/(?:your-work|for-you)(?:\/|$)/.test(root)) {
    data.details = 'Viewing your work'
  }
  else if (/^\/jira\/(?:work|issues|filters)(?:\/|$)/.test(root) || /^\/issues(?:\/|$)/.test(root)) {
    data.details = 'Searching work items'
  }
  else if (/^\/jira\/dashboards?(?:\/|$)/.test(root) || root === '/secure/dashboard.jspa') {
    data.details = 'Viewing dashboards'
  }
  else if (/^\/jira\/people(?:\/|$)/.test(root)) {
    data.details = 'Browsing people and teams'
  }
  else if (root === '/secure/managefilters.jspa') {
    data.details = 'Managing filters'
  }
  else if (root === '/secure/rapidboard.jspa') {
    data.details = 'Viewing a board'
  }
  else if (root === '/secure/viewpersonalsettings.jspa' || /^\/jira\/settings(?:\/|$)/.test(root)) {
    data.details = 'Editing Jira settings'
  }

  if (await presence.getSetting<boolean>('privacyMode') === false && data.details !== 'Creating a work item') {
    if (key) {
      data.state = key.toUpperCase()
    }
    else if (project?.[1] && projectKey.test(project[1])) {
      data.state = `Project: ${project[1].toUpperCase()}`
    }
  }

  presence.setActivity(data)
})
