import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1501871470559756398',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/A/adobe-acrobat/assets/logo.png',
}

function isDocumentPage(pathname: string): boolean {
  return pathname.includes('/id/') || pathname.includes('/document/')
}

function parseBookString(raw: string): { title: string | null, author: string | null } {
  const openIdx = raw.indexOf('(')
  let title: string | null, author: string | null

  if (openIdx !== -1) {
    const closeIdx = raw.indexOf(')', openIdx)
    if (closeIdx !== -1) {
      author = raw.slice(openIdx + 1, closeIdx).trim() || null
      title = raw.slice(0, openIdx).trim()
    }
    else {
      author = null
      title = raw.trim()
    }

    if (title.toLowerCase().endsWith('.pdf'))
      title = title.slice(0, -4).trim() || null
  }
  else {
    author = null
    const pdfIdx = raw.toLowerCase().indexOf('.pdf')
    title = (pdfIdx !== -1
      ? raw.slice(0, pdfIdx)
      : raw).trim() || null
  }

  return { title, author }
}

function parseDocumentTitle() {
  return parseBookString(document.title?.trim() ?? '')
}

function applyPlaceholders(
  template: string,
  vars: Record<string, string | number | undefined>,
): string {
  let result = template
  for (const [key, val] of Object.entries(vars)) {
    if (val !== undefined) {
      result = result.split(`%${key}%`).join(String(val))
      result = result.split(`%${key}`).join(String(val))
    }
  }
  return result.trim()
}

async function updatePresence() {
  const presenceData: PresenceData = {
    name: 'Adobe Acrobat',
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  const { pathname } = document.location

  if (
    pathname === '/' || pathname === ''
    || pathname === '/link/home/' || pathname === '/link/home'
  ) {
    presenceData.details = 'Browsing Homepage'
    presenceData.state = ''
  }

  else if (isDocumentPage(pathname)) {
    const { title: pdfTitle, author } = parseDocumentTitle()

    const currentPage = document.querySelector<HTMLInputElement>(
      '[class*=PageNumberUI__pageNumberInputModern]',
    )?.value

    const totalPages = (
      document.querySelector('.PageNumberUI__totalPagesModern___wcFXK') as HTMLDivElement | null
    )?.textContent?.trim()

    const detailsTemplate = (await presence.getSetting<string>('details')) ?? '%title%'
    const stateTemplate = (await presence.getSetting<string>('state')) ?? 'Page %page% of %total%'

    const placeholders = {
      title: pdfTitle ?? undefined,
      author: author ?? undefined,
      page: currentPage ?? undefined,
      total: totalPages ?? undefined,
    }

    presenceData.details = applyPlaceholders(detailsTemplate, placeholders) || pdfTitle || 'Reading a PDF'
    presenceData.state = applyPlaceholders(stateTemplate, placeholders)
    presenceData.smallImageKey = Assets.Reading
    presenceData.smallImageText = 'Reading'
  }

  else if (pathname.includes('/files')) {
    presenceData.details = 'Browsing files'
    presenceData.state = 'Viewing uploaded files'
  }
  else if (pathname.includes('/spaces')) {
    presenceData.details = 'Browsing Spaces'
    presenceData.state = 'Viewing cloud documents'
  }
  else if (pathname.includes('/scans')) {
    presenceData.details = 'Browsing Scans'
    presenceData.state = 'Viewing scanned documents'
  }
  else if (pathname.includes('/online')) {
    presenceData.details = 'Browsing Adobe Acrobat'
    presenceData.state = 'Online Tools'
  }
  else if (pathname.includes('/signin') || pathname.includes('/login')) {
    presenceData.details = 'Signing in to Adobe Acrobat'
    presenceData.state = 'Login page'
  }
  else {
    presenceData.details = 'Browsing Adobe Acrobat'
    delete presenceData.state
  }

  presence.setActivity(presenceData)
}

presence.on('UpdateData', () => void updatePresence())
