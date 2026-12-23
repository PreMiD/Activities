import { Assets, supports } from 'premid'

const presence = new Presence({
  clientId: '1331320284325740595',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

let songInfo: SongInfo | undefined, sheetInfo: SheetInfo | undefined

//* The Vue instance only exists in the page's realm. An element with an id is a property of the page's
//* `window`, which makes it reachable by dot path.
async function updateGameData() {
  const game = document.querySelector('.game')
  if (!game) {
    songInfo = sheetInfo = undefined
    return
  }

  game.id ||= 'premid-rhythm-game'
  const vue = `${game.id.replace(/[.[\]\\]/g, '\\$&')}.__vue__`
  const read = async <T>(property: string, pick: string[]) => supports(presence, 'execInPage')
    ? presence.execInPage<T | undefined>({ get: `${vue}.${property}`, pick })
    : undefined;

  [songInfo, sheetInfo] = await Promise.all([
    read<SongInfo>('currentSong', ['title', 'subtitle', 'image']),
    read<SheetInfo>('currentSheet', [
      'difficulty',
      'length',
      'keys',
      'noteCount',
    ]),
  ])
}

setInterval(() => updateGameData().catch(() => {}), 100)

enum ActivityAssets {
  Logo = 'https://cdn.rcd.gg/PreMiD/websites/R/Rhythm%2B/assets/logo.png',
}

interface SheetInfo {
  difficulty: number
  length: number
  keys: number
  noteCount: number
}

interface SongInfo {
  title: string
  subtitle: string
  image: string
}

presence.on('UpdateData', async () => {
  const presenceData: PresenceData = {
    largeImageKey: ActivityAssets.Logo,
    startTimestamp: browsingTimestamp,
  }

  if (document.querySelector('.profile_card')) {
    presenceData.smallImageKey
      = document.querySelector<HTMLImageElement>('.profile_card img')?.src
        ?? Assets.Question
    presenceData.smallImageText
      = document
        .querySelector('.profile_card .detail')
        ?.firstChild
        ?.textContent
        ?.trim() ?? 'Unknown'
  }
  switch (document.location.pathname.split('/')[1]) {
    case '': {
      presenceData.details = 'Viewing homepage'
      break
    }
    case 'menu': {
      presenceData.details = 'Browsing songs'
      presenceData.state = document.querySelector('.cat_tab.active')
      if (!presenceData.state)
        return
      break
    }
    case 'tutorial': {
      presenceData.details = 'Playing the tutorial'
      break
    }
    case 'game': {
      if (!songInfo || !sheetInfo)
        return
      presenceData.details = `${songInfo?.title} ${
        songInfo?.subtitle
          ? ` (${songInfo?.subtitle})`
          : ''
      }`
      presenceData.state = `Diff ${sheetInfo?.difficulty} | ${
        Math.floor(sheetInfo?.length / 60).toString().length === 1
          ? '0'
          : ''
      }${Math.floor(sheetInfo?.length / 60)}:${
        Math.floor(sheetInfo?.length % 60).toString().length === 1
          ? '0'
          : ''
      }${Math.floor(sheetInfo?.length % 60)} | ${sheetInfo?.keys} Keys | ${
        sheetInfo?.noteCount
      } Notes`
      presenceData.largeImageKey = songInfo?.image ?? ActivityAssets.Logo
      presenceData.buttons = [
        {
          label: 'Play Song',
          url: document.location.href,
        },
      ]
      if (presenceData.details === 'Game')
        return
      break
    }
    case 'result': {
      presenceData.details = 'Viewing results'
      presenceData.state = `${
        document.querySelector('.score')?.textContent
      } | ${document.querySelector('.title')?.textContent}`
      presenceData.buttons = [
        {
          label: 'View Results',
          url: document.location.href,
        },
      ]
      if (!document.querySelector('.title'))
        return
      break
    }
    case 'game-over': {
      presenceData.details = 'Game Over'
      break
    }
    case 'studio': {
      presenceData.details = 'Viewing their studio'
      break
    }
    case 'editor': {
      presenceData.details = 'Editing a song'
      break
    }
    case 'account': {
      presenceData.details = 'Viewing settings'
      break
    }
    default: {
      presenceData.details = document.location.pathname
      break
    }
  }

  if (presenceData.details)
    presence.setActivity(presenceData)
})
