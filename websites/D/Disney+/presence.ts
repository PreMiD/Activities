import { ActivityType, Assets, getTimestamps, getTimestampsFromMedia, StatusDisplayType, supports } from 'premid'

let imageId: string | undefined
let title: string | undefined
let subtitle: string | undefined
let playheadPositionMs: number | undefined
let programDurationMs: number | undefined

const presence: Presence = new Presence({
  clientId: '630236276829716483',
})
const browsingTimestamp = Math.floor(Date.now() / 1000)

//* The player's properties only exist in the page's realm. An element with an id is a property of the page's
//* `window`, which makes them reachable by dot path.
async function updatePlayerData() {
  const player = document.querySelector('disney-web-player')
  if (!player)
    return

  player.id ||= 'premid-disney-web-player'
  const mediaPlayer = `${player.id.replace(/[.[\]\\]/g, '\\$&')}.mediaPlayer`
  const read = async <T>(path: string) => supports(presence, 'execInPage')
    ? presence.execInPage<T | undefined>({ get: `${mediaPlayer}.${path}` })
    : undefined
  const metadata = 'mediaPlaybackCriteria.metadata'

  const images = await read<Record<string, { imageId?: string }>>(`${metadata}.images_experience.standard.tile`)
  if (!images)
    return

  //* Keys are aspect ratios such as "1.78", pick the one closest to a square
  const closest = Object.keys(images).reduce((prev, curr) =>
    Math.abs(100 / Number(curr) - 100) < Math.abs(100 / Number(prev) - 100)
      ? curr
      : prev,
  );

  [title, subtitle, playheadPositionMs, programDurationMs] = await Promise.all([
    read<string>(`${metadata}.title.text`),
    read<string>(`${metadata}.subtitle.text`),
    read<number>('timeline.info.playheadPositionMs'),
    read<number>('timeline.info.programDurationMs'),
  ])
  imageId = images[closest]?.imageId
}

setInterval(() => updatePlayerData().catch(() => {}), 1000)

async function getStrings() {
  return presence.getStrings(
    {
      play: 'general.playing',
      pause: 'general.paused',
      browsing: 'general.browsing',
      watchingMovie: 'general.watchingMovie',
      watchingSeries: 'general.watchingSeries',
      watchEpisode: 'general.buttonViewEpisode',
      watchVideo: 'general.buttonWatchVideo',
      searchFor: 'general.searchFor',
      searchSomething: 'general.searchSomething',
    },
  )
}

presence.on('UpdateData', async () => {
  const [usePresenceName, privacy, time, buttons] = await Promise.all([
    presence.getSetting<boolean>('usePresenceName'),
    presence.getSetting<boolean>('privacy'),
    presence.getSetting<boolean>('time'),
    presence.getSetting<number>('buttons'),
  ])
  const { hostname, href, pathname, search } = document.location
  const presenceData: PresenceData & {
    partySize?: number
    partyMax?: number
  } = { startTimestamp: browsingTimestamp, type: ActivityType.Watching }
  const strings = await getStrings()

  switch (true) {
    case /(?:www\.)?disneyplus\.com/.test(hostname): {
      presenceData.largeImageKey = 'https://cdn.rcd.gg/PreMiD/websites/D/Disney%2B/assets/logo.png'
      switch (true) {
        case pathname.includes('play'): {
          const video = document.querySelector<HTMLVideoElement>('video[id^="hivePlayer"]')

          //* Wait for elements to load to prevent setactivity spam
          if (!video || !imageId)
            return
          presenceData.largeImageKey = `https://disney.images.edge.bamgrid.com/ripcut-delivery/v2/variant/disney/${imageId}/compose?format=png&width=512`

          if (!privacy) {
            if (presenceData.startTimestamp)
              delete presenceData.startTimestamp

            presenceData.details = title

            presenceData.state = subtitle
              ?.replace(/S\d+:E\d+ /, '')

            usePresenceName
              ? presenceData.statusDisplayType = StatusDisplayType.Details
              : presenceData.statusDisplayType = StatusDisplayType.Name

            const { paused } = video

            if (!paused) {
              if (playheadPositionMs && programDurationMs) {
                const timestamps = getTimestamps(playheadPositionMs / 1000, programDurationMs / 1000)
                presenceData.startTimestamp = timestamps[0]
                presenceData.endTimestamp = timestamps[1]
              }
            }
            else {
              presenceData.smallImageKey = Assets.Pause
              presenceData.smallImageText = strings.pause
            }

            const parts = subtitle
              ?.match(/S(\d+):E(\d+) /)
            if (parts && parts.length > 2)
              presenceData.largeImageText = `Season ${parts[1]}, Episode ${parts[2]}`

            presenceData.buttons = [
              {
                label: parts && parts.length > 2
                  ? 'Watch Episode'
                  : 'Watch Movie',
                url: href.replace(search, ''),
              },
            ]
          }
          else {
            presenceData.details = 'Watching content'
          }
          break
        }
        case pathname.includes('entity'): {
          if (document.querySelector('#episodes_control') !== null) {
            presenceData.details = privacy
              ? 'Viewing a series'
              : 'Viewing series'
            presenceData.buttons = [
              {
                label: 'View Series',
                url: href,
              },
            ]
          }
          else {
            presenceData.details = privacy
              ? 'Viewing a movie'
              : 'Viewing movie'
            presenceData.buttons = [
              {
                label: 'View Movie',
                url: href,
              },
            ]
          }
          const titleImg = document.querySelector(
            '[data-testid="details-title-treatment"] img, .explore-ui-main-content-container img',
          )
          if (titleImg)
            presenceData.state = titleImg.getAttribute('alt')
          else if (document.title.includes('|'))
            presenceData.state = document.title.split('|')[0]?.trim()
          else presenceData.state = document.title
          break
        }
        case pathname.includes('search'): {
          const search = document.querySelector<HTMLInputElement>(
            'input[type="search"]',
          )
          if (search?.value) {
            presenceData.details = privacy
              ? strings.searchSomething
              : strings.searchFor
            presenceData.state = search.value
            presenceData.smallImageKey = Assets.Search
          }
          else {
            presenceData.details = strings.browsing
          }
          break
        }
        case pathname.includes('home'): {
          presenceData.details = strings.browsing
          break
        }
        case pathname.includes('watchlist'): {
          presenceData.details = privacy
            ? strings.browsing
            : 'Browsing their watchlist'
          break
        }
        case pathname.includes('series'): {
          presenceData.details = privacy ? strings.browsing : 'Browsing series'
          const sortingChoice = document
            .querySelector(
              '[id="explore-ui-main-content-container"] div div [aria-selected="true"]',
            )
            ?.textContent
            ?.toLowerCase()
          if (sortingChoice !== null)
            presenceData.state = `Sorted by ${sortingChoice}`
          break
        }
        case pathname.includes('movies'): {
          presenceData.details = privacy ? strings.browsing : 'Browsing movies'
          const sortingChoice = document
            .querySelector(
              '[id="explore-ui-main-content-container"] div div [aria-selected="true"]',
            )
            ?.textContent
            ?.toLowerCase()
          if (sortingChoice !== null)
            presenceData.state = `Sorted by ${sortingChoice}`
          break
        }
        case pathname.includes('page'): {
          presenceData.details = privacy
            ? 'Browsing videos'
            : `Viewing ${document.title
              ?.match(
                /pixar|marvel|star wars|national geographic|star|disney/i,
              )?.[0]
              ?.toLowerCase()} content`
          break
        }
        default: {
          if (!privacy) {
            if (document.title.includes('|')) {
              presenceData.details = `Page: ${document.title
                .split('|')[0]
                ?.trim()}`
            }
            else {
              presenceData.details = `Page: ${document.title}`
            }
          }
          else {
            presenceData.details = 'No information'
          }
          break
        }
      }
      break
    }
    case /(?:www\.)?hotstar\.com/.test(hostname): {
      const video = document.querySelector<HTMLVideoElement>('video')
      presenceData.largeImageKey = 'https://cdn.rcd.gg/PreMiD/websites/D/Disney%2B/assets/0.png'

      if (video && !Number.isNaN(video.duration)) {
        [presenceData.startTimestamp, presenceData.endTimestamp] = getTimestampsFromMedia(video)

        const title = document.querySelector(
          'h1.ON_IMAGE.BUTTON1_MEDIUM',
        )?.textContent
        const subtitle = document.querySelector(
          'p.ON_IMAGE_ALT2.BUTTON3_MEDIUM',
        )?.textContent

        if (!title)
          presence.error('Unable to get the title')

        if (privacy) {
          presenceData.state = subtitle
            ? strings.watchingSeries
            : strings.watchingMovie
        }
        else {
          presenceData.details = title
          presenceData.state = subtitle || 'Movie'
          usePresenceName
            ? presenceData.statusDisplayType = StatusDisplayType.Details
            : presenceData.statusDisplayType = StatusDisplayType.Name
        }
        presenceData.smallImageKey = video.paused ? Assets.Pause : Assets.Play
        presenceData.smallImageText = video.paused
          ? strings.pause
          : strings.play

        if (video.paused || !time) {
          delete presenceData.startTimestamp
          delete presenceData.endTimestamp
        }

        if (!privacy && buttons) {
          presenceData.buttons = [
            {
              label: strings.watchVideo,
              url: href,
            },
          ]
        }

        if (title)
          presence.setActivity(presenceData)
      }
      break
    }
  }
  if ((presenceData.startTimestamp || presenceData.endTimestamp) && !time) {
    delete presenceData.startTimestamp
    delete presenceData.endTimestamp
  }
  if (privacy && presenceData.state)
    delete presenceData.state
  if ((!buttons || privacy) && presenceData.buttons)
    delete presenceData.buttons

  if (presenceData.details)
    presence.setActivity(presenceData)
  else presence.clearActivity()
})
