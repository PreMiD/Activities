const presence = new Presence({
  clientId: '1281308669299920907',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://i.imgur.com/N4oReYS.png',
}

// First match wins, so specific paths come before the sections they belong to.
// Pages about a person never reveal whose page it is.
const pages: [path: RegExp, details: string][] = [
  [/^\/$/, 'Browsing the home page'],
  [/^\/values\/calculator/, 'Using the value calculator'],
  [/^\/values/, 'Checking the value list'],
  [/^\/items\/changelogs/, 'Viewing item value changes'],
  [/^\/items\/suggestions/, 'Viewing item suggestions'],
  [/^\/trading\/ad\//, 'Viewing a trade ad'],
  [/^\/trading/, 'Browsing trade ads'],
  [/^\/changelogs\/timeline/, 'Viewing the changelog timeline'],
  [/^\/changelogs/, 'Browsing changelogs'],
  [/^\/seasons/, 'Browsing seasons'],
  [/^\/robberies/, 'Tracking live robberies'],
  [/^\/bounties/, 'Tracking live bounties'],
  [/^\/servers/, 'Browsing private servers'],
  [/^\/inventories/, 'Checking an inventory'],
  [/^\/og/, 'Using the OG finder'],
  [/^\/dupes/, 'Using the dupe finder'],
  [/^\/hyperchrome-pity/, 'Calculating HyperChrome pity'],
  [/^\/leaderboard\/money/, 'Viewing the money leaderboard'],
  [/^\/themes\/competitions/, 'Viewing theme competitions'],
  [/^\/themes?(\/|$)/, 'Browsing community themes'],
  [/^\/users\/./, 'Viewing a profile'],
  [/^\/users/, 'Searching for users'],
  [/^\/friends/, 'Viewing friends'],
  [/^\/messages/, 'Viewing messages'],
  [/^\/settings/, 'Changing settings'],
  [/^\/app/, 'Viewing the desktop app'],
  [/^\/bot/, 'Viewing the Discord bot'],
  [/^\/faq/, 'Reading the FAQ'],
  [/^\/testimonials/, 'Reading testimonials'],
  [/^\/contributors/, 'Viewing the contributors'],
  [/^\/supporting/, 'Viewing ways to support the site'],
  [/^\/privacy/, 'Reading the privacy policy'],
  [/^\/tos/, 'Reading the terms of service'],
]

// Pages whose title names the item, changelog or season being viewed.
const namedPages: [path: RegExp, details: string, button: string][] = [
  [/^\/item\/[^/]+\/[^/]+/, 'Checking an item\'s value', 'View Item'],
  [/^\/changelogs\/\d+/, 'Reading a changelog', 'View Changelog'],
  [/^\/seasons\/\d+/, 'Viewing a season', 'View Season'],
]

presence.on('UpdateData', async () => {
  // Read together, before any await, so the title always belongs to this path.
  const { title, location: { pathname, origin } } = document
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  const namedPage = namedPages.find(([path]) => path.test(pathname))
  if (namedPage) {
    const [, details, label] = namedPage
    const [showNames, showButtons] = await Promise.all([
      presence.getSetting<boolean>('showNames'),
      presence.getSetting<boolean>('showButtons'),
    ])

    presenceData.details = details
    if (showNames) {
      presenceData.state = title.replace(/ \| Jailbreak Changelogs$/, '')
      // The button links to the named page, so it follows the same setting.
      if (showButtons) {
        presenceData.buttons = [
          { label, url: `${origin}${pathname}` },
        ]
      }
    }
  }
  else {
    presenceData.details = pages.find(([path]) => path.test(pathname))?.[1] ?? 'Browsing the site'
  }

  presence.setActivity(presenceData)
})
