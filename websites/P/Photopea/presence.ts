const presence = new Presence({
  clientId: '685559589625659492',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

presence.on('UpdateData', () => {
  const presenceData: PresenceData = {
    largeImageKey: 'https://cdn.rcd.gg/PreMiD/websites/P/Photopea/assets/logo.png',
    startTimestamp: browsingTimestamp,
  }
  const Path = document.location.pathname

  if (Path.startsWith('/learn')) {
    presenceData.details = 'Learning new cool tricks :'
    presenceData.state = `${
      Path.replace('/learn/', '').length < 1
        ? 'Main Section'
        : `${document.querySelector('div.post > h1')?.textContent || Path.replace('/learn/', '').toUpperCase()} Section`
    }`
  }
  else if (Path === '/') {
    const tabsNumber = document.querySelector('body > div[class="flexrow app"] > div:nth-child(1) > div.flexrow div.panelblock.mainblock div.panelhead')?.children.length
    const isFileOpen = !!document.querySelector('body > div[class="flexrow app"] > div:nth-child(1) > div.flexrow div.panelblock.mainblock canvas')
    if ((tabsNumber && tabsNumber >= 0) || isFileOpen) {
      const name = document.querySelector<HTMLDivElement>('body > div[class="flexrow app"] > div:nth-child(1) > div.flexrow div.panelblock.mainblock div.panelhead div.active')?.title || document.querySelector('div.active > span')?.textContent
      presenceData.details = `Editing a ${
        name && name.split('.').length > 1
          ? name.split('.')[name.split('.').length - 1]
          : name?.split('.')[1]
      } file :`
      presenceData.state = name
    }
    else {
      presenceData.details = 'Viewing the home page'
    }
  }
  else if (Path.startsWith('/api')) {
    presenceData.details = 'Consulting the api docs :'
    presenceData.state = `${
      Path.replace('/api/', '').length < 1
        ? 'Main Section'
        : `${document.querySelector('div.post > h1')?.textContent || Path.replace('/api/', '').toUpperCase()} Section`
    }`
  }
  else if (Path.startsWith('/tuts')) {
    presenceData.details = 'Consulting the tutorials :'
    presenceData.state = `${
      Path.replace('/tuts/', '').length < 1
        ? 'Main Section'
        : document.querySelector('div.post > h1')?.textContent || document.title
    }`
  }
  else {
    presenceData.details = 'Browsing the site'
  }

  presence.setActivity(presenceData)
})
