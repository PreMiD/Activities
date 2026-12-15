import { Assets } from 'premid'

const presence = new Presence({
  clientId: '846725225219489812',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

presence.on('UpdateData', async () => {
  const presenceData: PresenceData = {
    largeImageKey: 'https://raw.githubusercontent.com/OI1ver/Activities/737c2679ac229e46cdf39c56c5fc28529f45230a/teams-logo.png',
    startTimestamp: browsingTimestamp,
  }

  const route = `${document.location.pathname}${document.location.hash}`
  const selectedApp = document.querySelector<HTMLElement>('[data-tid="app-bar-wrapper"] button[aria-pressed="true"]')
  const selectedAppSetting = getAppSetting(selectedApp)
  const appSetting = selectedAppSetting === 'conversationsMessage'
    ? getEducationSetting() ?? selectedAppSetting
    : selectedAppSetting

  if (!appSetting && (route === '/' || route === '/v2/' || route === '/v2')) {
    presenceData.details = await getMessage('homepageMessage')
  }
  else if (route.includes('/calendar')) {
    presenceData.details = await getMessage('calendarMessage')
  }
  else if (route.includes('/my/file')) {
    presenceData.details = await getMessage('filesMessage')
  }
  else if (route.includes('/conversations/')) {
    presenceData.details = await getMessage(
      'conversationsMessage',
    )
  }
  else if (
    route.includes(
      '/apps/66aeee93-507d-479a-a3ef-8f494af43945',
    )
  ) {
    presenceData.details = await getMessage('homeworkMessage')
  }
  else if (route.includes('/analytics/')) {
    presenceData.details = await getMessage(
      'analyticsMessage',
    )
  }
  else if (route.includes('/manageteams/')) {
    presenceData.details = await getMessage('manageMessage')
  }
  else if (route.includes('/gradebook/')) {
    presenceData.details = await getMessage('gradesMessage')
  }
  else if (
    route.includes(
      '/tab::6f9be796-2b0f-441f-a79a-800563081010/',
    )
  ) {
    presenceData.details = await getMessage('notesMessage')
  }
  else if (route.includes('/school/classroom/')) {
    presenceData.details = await getMessage(
      'teamHomeworkMessage',
    )
  }
  else if (route.includes('/ClassNotebook/')) {
    presenceData.details = await getMessage('notebookMessage')
  }
  else if (route.includes('/school/files/')) {
    presenceData.details = await getMessage(
      'teamFilesMessage',
    )
  }
  else if (route.includes('/channelDashboard/')) {
    presenceData.details = await getMessage(
      'channelDashboardMessage',
    )
  }
  else if (route.includes('/teamDashboard/')) {
    presenceData.details = await getMessage(
      'teamDashboardMessage',
    )
  }
  else if (route.includes('/discover')) {
    presenceData.details = await getMessage('discoverMessage')
  }
  else if (route.includes('/apps')) {
    presenceData.details = await getMessage('appsMessage')
  }
  else if (
    route.includes(
      '/tab::18efb661-92b3-4a04-9c27-024c8c7bf70a',
    )
  ) {
    presenceData.details = await getMessage('testMessage')
  }
  else if (route.includes('calling/')) {
    const memberCount = document
      .querySelector('accordion-section:nth-child(2) span.toggle-number')
      ?.textContent
      ?.match(/\d+/)

    if (document.querySelector('#video-button')) {
      presenceData.details = 'In a meeting'
      presenceData.state = memberCount
        ? `${memberCount[0]} ${
          memberCount[0] === '1'
            ? 'participant'
            : 'participants'
        } in a room`
        : 'Unknown participant(s) in a room'

      presenceData.smallImageKey = document
        .querySelector('#video-button')
        ?.getAttribute('aria-label')
        ?.endsWith('off')
        ? Assets.VideoCall
        : Assets.Call
    }
    else {
      presenceData.details = 'Joining a meeting...'
    }
  }
  else if (appSetting) {
    presenceData.details = await getMessage(appSetting)
  }
  else {
    presenceData.details = await getMessage('noMessage')
  }

  if (presenceData.details)
    presence.setActivity(presenceData)
  else presence.clearActivity()
})

function getAppSetting(app: HTMLElement | null): string | undefined {
  if (!app)
    return

  // App IDs also work when Teams uses a translated interface.
  const appSettings: Record<string, string> = {
    '2a84919f-59d8-4441-a975-2a8c2643b741': 'conversationsMessage',
    '86fcd49b-61a2-4701-b771-54728cd291fb': 'chatMessage',
    'ef56c0de-36fc-4ef8-b417-3d82ba9d073c': 'calendarMessage',
    '66aeee93-507d-479a-a3ef-8f494af43945': 'homeworkMessage',
  }
  const setting = appSettings[app.id] ?? appSettings[app.dataset.tid ?? '']
  if (setting)
    return setting

  const appLabels: Record<string, string> = {
    Activity: 'activityMessage',
    Chat: 'chatMessage',
    Teams: 'conversationsMessage',
    Calendar: 'calendarMessage',
    Assignments: 'homeworkMessage',
    Calls: 'callsMessage',
    OneDrive: 'filesMessage',
    Files: 'filesMessage',
    Copilot: 'copilotMessage',
    Store: 'appsMessage',
    Apps: 'appsMessage',
  }
  return appLabels[app.getAttribute('aria-label') ?? ''] ?? 'noMessage'
}

async function getMessage(setting: string): Promise<string> {
  const educationSettings = new Set([
    'homeworkMessage',
    'teamHomeworkMessage',
    'notebookMessage',
    'classworkMessage',
    'gradesMessage',
    'testMessage',
  ])
  if (educationSettings.has(setting) && !(await presence.getSetting<boolean>('education')))
    return presence.getSetting<string>('noMessage')

  return presence.getSetting<string>(setting)
}

function getEducationSetting(): string | undefined {
  const selectedItem = document.querySelector('[data-app-name="schoolteams"] [role="treeitem"][aria-selected="true"]')
  const educationItems: Record<string, string> = {
    'Assignments': 'teamHomeworkMessage',
    'Classwork': 'classworkMessage',
    'Class Notebook': 'notebookMessage',
    'Grades': 'gradesMessage',
  }
  return educationItems[selectedItem?.textContent?.trim() ?? '']
}
