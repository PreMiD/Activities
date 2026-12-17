import { Assets } from 'premid'

const presence = new Presence({
  clientId: '1581004354754711604',
})

const browsingTimestamp = Math.floor(Date.now() / 1000)

enum ActivityAssets {
  Logo = 'https://cdn.aptoide.com/imgs/a/4/b/a4bbd595810be21668acd5f2f0d77ef5_icon.png',
}

presence.on('UpdateData', () => {
  const username = localStorage.getItem('name')?.trim() || 'Unknown'

  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    smallImageKey: Assets.Play,
    smallImageText: 'Mope.io',
    startTimestamp: browsingTimestamp,
  }

  const modal = document.querySelector('.modalViewport.modalViewport--surface')
  const gameUI = document.querySelector('#gameUI')

  if (modal) {
    // Viewing a modal (shop, settings, etc.)
    presenceData.details = `Viewing ${modal.querySelector('h2')?.textContent?.trim() || 'a menu'}`
    presenceData.state = `Username: ${username}`
  }
  else if (gameUI) {
    // In game
    presenceData.details = `Current Server: ${document.querySelector('.headTitle')?.textContent?.trim() || 'Unknown'}`

    const animalImage = document.querySelector<HTMLImageElement>(
      'img[src*="animals/"]',
    )

    /*
    animal image holds a value of assets/animals/biome/animal
      - i'm going to be using this src text to get the biome, and the animal name
      - I then am going to load the correct image using this mope.io endpoint: https://mope.io/assets/animals/biome/animal_name/body.webp

    this is my work around of fetching the correct animal image, the original src image holds ABILITY photos, not photos of the current animal.
    */

    const contentsOfSrc = animalImage?.src.split('/')
    const biome = contentsOfSrc?.at(5)
    const animalName = contentsOfSrc?.at(6)

    /*
    checking if biome and name is fetched properly
      - if the biome and animal name is not found, then safely use the mope.io logo as the image instead.
    */
    if (!biome || !animalName) {
      presenceData.largeImageKey = ActivityAssets.Logo
    }
    else if (biome && animalName) {
      presenceData.largeImageKey = `https://mope.io/assets/animals/${biome}/${animalName}/body.webp`
    }

    const leaderboard = document.querySelector('#leaderboardContent')

    if (!leaderboard) {
      presenceData.state = 'Loading game...'
    }
    else {
      let rank: string | undefined
      let score: string | undefined

      for (const row of Array.from(leaderboard.children)) {
        if (row.querySelector('.leaderboardName')?.textContent?.trim() === username) {
          rank = row.querySelector('.leaderboardRank')?.textContent?.trim().slice(0, -1)
          score = row.querySelector('.leaderboardScore')?.textContent?.trim()
          break
        }
      }

      presenceData.state = rank !== undefined || score !== undefined
        ? `Rank: ${rank ?? '?'}ㅤ|ㅤScore: ${score ?? '?'}`
        : `Failed to fetch local player data for ${username}`
    }
  }
  else {
    // Main menu
    presenceData.details = 'In the menu'
    presenceData.state = `Choosing name: ${username}`
  }

  presence.setActivity(presenceData)
})
