const presence = new Presence({
  clientId: '1581783441555587246',
})

const logo = 'https://i.postimg.cc/43f6HWrn/Gold-pixel-shield-with-rising-bars.png'
const publicPages: Record<string, [string, string]> = {
  '/': ['Browsing the server list', 'Comparing RSC & OSRS servers'],
  '/rsc-servers': ['Browsing RuneScape Classic servers', 'Comparing live server statistics'],
  '/osrs-servers': ['Browsing Old School RuneScape servers', 'Comparing live server statistics'],
  '/server-guides': ['Reading server guides', 'Exploring the community'],
  '/guides': ['Reading community rules', 'Exploring the community'],
  '/blog': ['Learning about RSCServerList.com', 'Exploring the community'],
  '/how-to': ['Reading the how-to guide', 'Exploring the community'],
}

let startTimestamp = 0

presence.on('UpdateData', () => {
  const { hostname, pathname, protocol } = document.location
  if (protocol !== 'https:' || !['rscserverlist.com', 'www.rscserverlist.com'].includes(hostname)) {
    startTimestamp = 0
    presence.clearActivity()
    return
  }

  const path = pathname.replace(/\/+$/, '') || '/'
  let activity = Object.hasOwn(publicPages, path)
    ? publicPages[path]
    : undefined

  if (/^\/server\/[^/]+$/.test(path))
    activity = ['Viewing server details', 'Exploring live player counts and uptime']

  if (/^\/vote(?:\/[^/]+)?$/.test(path))
    activity = ['Exploring community voting', 'Supporting RuneScape servers']

  if (!activity) {
    startTimestamp = 0
    presence.clearActivity()
    return
  }

  if (!startTimestamp)
    startTimestamp = Math.floor(Date.now() / 1000)

  presence.setActivity({
    details: activity[0],
    state: activity[1],
    largeImageKey: logo,
    startTimestamp,
  })
})
