import { ActivityType, Assets } from 'premid'
import { findLeafText, getHeading, getLeaves, getSelected, getText, joinParts, sample } from './dom.js'
import { getQuestPage } from './quest.js'

export interface PageInfo {
  details: string
  state?: string
  type?: ActivityType
  largeImageKey?: string
  smallImageKey?: Assets
  smallImageText?: string
  playback?: { currentTime: number, duration: number }
  //* Label of the button linking to the current page.
  button?: string
}

const STATIC_PAGES: Record<string, PageInfo> = {
  '': { details: 'Viewing the home page' },
  'home': { details: 'Viewing their dashboard' },
  'practice': { details: 'Planning a practice session' },
  'inventory': { details: 'Browsing their guitar collection' },
  'community': { details: 'Browsing community guitars' },
  'sessions': { details: 'Browsing collabs', smallImageKey: Assets.Search },
  'practice-jams': { details: 'Choosing a backing track', smallImageKey: Assets.Search },
  'learn': { details: 'Browsing guitar lessons', smallImageKey: Assets.Search },
  'chords': { details: 'Browsing the chord library', smallImageKey: Assets.Search },
  'scales': { details: 'Browsing the scale library', smallImageKey: Assets.Search },
  'modes': { details: 'Browsing the mode library', smallImageKey: Assets.Search },
  'changelog': { details: 'Reading the changelog', smallImageKey: Assets.Reading },
  'about': { details: 'Reading about OpenFret', smallImageKey: Assets.Reading },
  'support': { details: 'Viewing the support page', smallImageKey: Assets.Question },
  'privacy': { details: 'Reading the privacy policy', smallImageKey: Assets.Reading },
  'terms': { details: 'Reading the terms of service', smallImageKey: Assets.Reading },
}

function getJamPage(live: boolean): PageInfo {
  const title = getHeading() ?? 'Backing track'
  const player = document.querySelector('[data-tour-id="play-button"] button')
  const progress = document.querySelector('[role="progressbar"][aria-label="Playback progress"]')
  const playing = player?.getAttribute('aria-label') === 'Pause jam'
  const duration = Number(progress?.getAttribute('aria-valuemax'))
  const bpm = document.querySelector<HTMLInputElement>('input[aria-label="BPM"]')?.value

  //* "Rock · 88 BPM · 4/4 · E Standard" next to the heading. The tempo can be
  //* changed in the player, so that part is read from there.
  const [genre, , , tuning] = getText('main h1 + p')?.split(' · ') ?? []
  const chord = live && playing
    ? sample(`jam/${title}`, () => document
        .querySelector('[data-tour-id="progression"] [aria-current="step"]')
        ?.getAttribute('aria-label')
        ?.split(',')[0])
    : undefined

  return {
    details: title,
    state: joinParts(chord
      ? `On ${chord}`
      : genre, bpm && `${bpm} BPM`, tuning),
    type: playing ? ActivityType.Listening : ActivityType.Playing,
    smallImageKey: playing ? Assets.Play : Assets.Pause,
    smallImageText: playing ? 'Jamming' : 'Paused',
    playback: playing && progress && duration > 1
      ? {
          currentTime: Number(progress.getAttribute('aria-valuenow')),
          duration,
        }
      : undefined,
    button: 'Open Jam',
  }
}

function getChordPracticePage(live: boolean): PageInfo {
  const playing = Array.from(document.querySelectorAll('main button'))
    .some(button => button.textContent?.trim() === 'Stop')
  const bpm = document.querySelector<HTMLInputElement>('main input[type="number"]')?.value
  const chord = live && playing
    ? sample('chord-practice', () => document
        .querySelector('main button[aria-label^="Shape"][aria-pressed="true"]')
        ?.getAttribute('aria-label')
        ?.match(/^Shape \d+: (\S+)/)?.[1])
    : undefined

  return {
    details: 'Practicing chord changes',
    state: playing
      ? joinParts(chord && `On ${chord}`, bpm && `${bpm} BPM`)
      : 'Getting ready',
    smallImageKey: playing ? Assets.Play : Assets.Pause,
    smallImageText: playing ? 'Playing' : 'Paused',
    button: 'Open Chord Practice',
  }
}

function getStudioPage(): PageInfo {
  const running = !!document.querySelector('button[aria-label="Stop metronome"]')
  const tempo = document.querySelector<HTMLInputElement>('input[aria-label="Tempo"]')?.value
  const key = getSelected('main select')
  const scale = getSelected('main select[aria-label="Scale type"]')

  return {
    details: 'Practicing in the Studio',
    state: running
      ? joinParts('Metronome', tempo && `${tempo} BPM`, getSelected('select[aria-label="Time signature"]'))
      : joinParts(key && scale && `${key} ${scale}`, getSelected('main select[title="Guitar tuning"]')),
    smallImageKey: running ? Assets.Play : undefined,
    smallImageText: running ? 'Metronome running' : undefined,
    button: 'Open Studio',
  }
}

function getTunerPage(): PageInfo {
  return {
    details: 'Tuning their instrument',
    state: getSelected('[data-tour-id="tuner-display"] select') ?? getSelected('main select'),
    button: 'Open Tuner',
  }
}

const LESSON_SERIES: Record<string, string> = {
  'guitar-lessons': 'Beginner Guitar',
  'lead-guitar-lessons': 'Lead Guitar',
  'acoustic-guitar': 'Acoustic Guitar',
  'guitar-modes': 'Guitar Modes',
}

function getLearnPage(slug: string, lesson: string | undefined): PageInfo {
  const series = LESSON_SERIES[slug]
  const title = getHeading() ?? 'Guitar lesson'

  if (series && !lesson) {
    return {
      details: 'Browsing lessons',
      state: series,
      smallImageKey: Assets.Search,
      button: 'View Lessons',
    }
  }

  //* "Lesson 1 of 12 · Part 1: Foundations"
  const position = findLeafText(document.querySelector('main'), /^(?:lesson|chapter) \d+ of \d+/i)
    ?.split(' · ')[0]

  return {
    details: title,
    state: lesson
      ? joinParts(series, position)
      : 'Reading a guide',
    smallImageKey: Assets.Reading,
    smallImageText: lesson ? 'Learning' : 'Reading',
    button: lesson ? 'View Lesson' : 'Read Guide',
  }
}

const LIBRARIES: Record<string, string> = {
  chords: 'Learning a chord',
  scales: 'Learning a scale',
  modes: 'Learning a mode',
}

//* Matched by alt text: the comment box shows the visitor's own avatar, and
//* avatars are not always hosted by OpenFret.
function getImage(alt: string | undefined): string | undefined {
  const source = Array.from(document.querySelectorAll<HTMLImageElement>('main img'))
    .find(image => image.alt === alt)
    ?.src
  if (!source)
    return undefined

  //* Photos are served through /_next/image?url=<original>.
  const { searchParams } = new URL(source, document.location.origin)
  return searchParams.get('url') ?? source
}

function getGuitarPage(): PageInfo {
  const title = getHeading()
  const ownerLink = document.querySelector('main a[href^="/profile/"]')
  //* Without an avatar the link starts with the initial of the owner.
  const owner = ownerLink && getLeaves(ownerLink)
    .map(element => element.textContent?.trim())
    .filter(Boolean)
    .pop()

  return {
    details: title ?? 'Viewing a guitar',
    state: owner
      ? `Owned by ${owner}`
      : undefined,
    largeImageKey: getImage(title),
    smallImageKey: Assets.Viewing,
    smallImageText: 'Viewing a guitar',
    button: 'View Guitar',
  }
}

function getProfilePage(): PageInfo {
  const name = document.title.match(/^(.+)'s Profile/)?.[1]

  return {
    details: 'Viewing a profile',
    state: name,
    largeImageKey: name && getImage(name),
    smallImageKey: Assets.Viewing,
    smallImageText: 'Viewing a profile',
    button: 'View Profile',
  }
}

export function getPage(live: boolean): PageInfo {
  const segments = document.location.pathname.split('/').filter(Boolean)
  const [section = '', slug, child] = segments

  switch (section) {
    case 'game':
      return getQuestPage(segments, live)
    case 'studio':
      return getStudioPage()
    case 'tuner':
      return getTunerPage()
  }

  if (slug) {
    switch (section) {
      case 'practice-jams':
        return getJamPage(live)
      case 'learn':
        return getLearnPage(slug, child)
      case 'guitar':
        return getGuitarPage()
      case 'profile':
        return getProfilePage()
      case 'sessions':
        return {
          details: 'Viewing a collab',
          state: getHeading(),
          button: 'View Collab',
        }
      case 'chords':
        if (slug === 'practice')
          return getChordPracticePage(live)
    }

    if (LIBRARIES[section]) {
      return {
        details: LIBRARIES[section],
        state: getHeading(),
        smallImageKey: Assets.Reading,
        smallImageText: 'Learning',
        button: 'View Diagram',
      }
    }
  }

  return STATIC_PAGES[section] ?? { details: 'Browsing OpenFret' }
}
