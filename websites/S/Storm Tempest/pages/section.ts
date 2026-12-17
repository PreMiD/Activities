import type { SectionState } from '../config/types.js'
import { ActivityType } from 'premid'
import { ActivityAssets, gameNames, toolNames } from '../config/constants.js'
import { buildButtons, smallImageFor } from '../util/activity.js'
import { headingOr, prettify, safeDecode } from '../util/dom.js'
import { getArtwork } from '../util/images.js'
import { getBrowsingTimestamp } from '../util/session.js'
import { getAnimeTitle } from './watch.js'

/** Describes what the user is doing in a Toolsto tool or a Gamesto game. */
export function getSectionState(): SectionState | undefined {
  const segments = document.location.pathname.split('/').filter(Boolean)
  const [app, second, third, fourth, fifth] = segments.map(segment =>
    safeDecode(segment),
  )
  const url = document.location.href

  if (app === 'toolsto' && second && third) {
    const categories: Record<string, string> = {
      images: 'Images',
      pdf: 'PDF',
      text: 'Text',
      developer: 'Developer',
    }

    return {
      details: `Using ${toolNames[third.toLowerCase()] ?? headingOr(prettify(third))}`,
      state: `Toolsto • ${categories[second] ?? prettify(second)}`,
      privateDetails: 'Using a tool',
      privateState: 'Toolsto',
      buttonLabel: 'Open Tool',
      url,
    }
  }

  if (
    app === 'gamesto'
    && second
    && !/^(?:browse|library|leaderboard|scores|settings)$/i.test(second)
  ) {
    return {
      details: `Playing ${gameNames[second.toLowerCase()] ?? headingOr(prettify(second))}`,
      state: 'Gamesto',
      privateDetails: 'Playing a game',
      privateState: 'Gamesto',
      buttonLabel: 'Open Game',
      url,
    }
  }

  const titleKinds: Record<string, string> = {
    anisto: 'Anime',
    movisto: 'Movie',
    novelsto: 'Novel',
    booksto: 'Book',
    mangasto: 'Manga',
  }
  const kind = app ? titleKinds[app] : undefined
  const isTitlePage
    = (second === 'title' && Boolean(fourth) && !fifth)
      || (app === 'mangasto' && second === 'series' && Boolean(fourth) && !fifth)

  if (kind && third && isTitlePage) {
    return {
      details: `Viewing ${getAnimeTitle() ?? prettify(fourth ?? '')}`,
      state: `${kind} • ${prettify(third)}`,
      privateDetails: `Viewing a ${kind.toLowerCase()}`,
      privateState: kind,
      buttonLabel: 'Open Series',
      url,
      image: getArtwork(undefined),
    }
  }

  return undefined
}

/** Builds the presence shown while using a tool or game. */
export function buildSectionActivity(section: SectionState, privacy: boolean): PresenceData {
  return {
    type: ActivityType.Playing,
    details: privacy ? section.privateDetails : section.details,
    state: privacy ? section.privateState : section.state,
    largeImageKey: privacy
      ? ActivityAssets.Logo
      : section.image ?? ActivityAssets.Logo,
    ...smallImageFor(undefined, !privacy && Boolean(section.image)),
    startTimestamp: getBrowsingTimestamp(),
    buttons: privacy
      ? buildButtons()
      : buildButtons({ label: section.buttonLabel, url: section.url }),
  }
}
