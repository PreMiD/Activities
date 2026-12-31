import type { PageInfo } from './pages.js'
import { ActivityType, Assets } from 'premid'
import { findLeafText, getHeading, getLeaves, getText, joinParts, sample } from './dom.js'

const STORY_MODES: Record<string, string> = {
  battle: 'Battle',
  crafting: 'Crafting',
  magic: 'Magic',
  wisdom: 'Wisdom',
}

const QUEST_PAGES: Record<string, string> = {
  arcade: 'Choosing an Arcade trainer',
  chronicle: 'Reading the Chronicle',
  demo: 'Checking out Guitar Quest',
  gigging: 'Playing a gig',
  homebrew: 'Practicing their own sheet music',
  luthier: 'Building a guitar at the workbench',
}

const PROGRESS_BLOCKS = 8

interface Lesson {
  name: string
  progress: number
}

//* The lesson card has no id of its own. It is the only card that pairs a
//* heading with a "remaining/total" counter and a "Lv." label, and it exists
//* only while a lesson is loaded.
function getLesson(): Lesson | undefined {
  for (const heading of document.querySelectorAll('main h2')) {
    const card = heading.closest('.rounded-xl')
    const counter = findLeafText(card, /^\d+\/\d+$/)
    const name = heading.textContent?.trim()
    if (!counter || !name || !findLeafText(card, /^Lv\.\s*\d+$/))
      continue

    const [remaining, total] = counter.split('/').map(Number) as [number, number]
    if (total > 0)
      return { name, progress: (total - remaining) / total }
  }

  return undefined
}

function formatProgress(progress: number): string {
  const filled = Math.round(progress * PROGRESS_BLOCKS)
  return `${'▰'.repeat(filled)}${'▱'.repeat(PROGRESS_BLOCKS - filled)} ${Math.round(progress * 100)}%`
}

function getStoryPage(mode: string, live: boolean): PageInfo {
  const name = STORY_MODES[mode]
  const stats = document.querySelector('[data-tour-id="player-health"]')
  const level = findLeafText(stats, /^\d+$/)
  const lesson = getLesson()

  if (!lesson) {
    return {
      details: `Guitar Quest: ${name}`,
      state: joinParts('Getting ready', level && `Level ${level}`),
      type: ActivityType.Playing,
      button: 'View Mode',
    }
  }

  const paused = !!document.querySelector('button[aria-label="Resume (Space)"]')
  const state = live
    ? sample(`${mode}/${lesson.name}`, () => {
        const combo = findLeafText(stats, /^\d+x$/)
        const hearts = findLeafText(stats, /^\d+ \/ \d+$/)

        return joinParts(
          formatProgress(lesson.progress),
          combo && `${combo} combo`,
          hearts && `❤ ${hearts.replace(/\s/g, '')}`,
        )
      })
    : level && `Level ${level}`

  return {
    details: `${name}: ${lesson.name}`,
    state,
    type: ActivityType.Playing,
    smallImageKey: paused ? Assets.Pause : Assets.Play,
    smallImageText: paused
      ? 'Paused'
      : joinParts('In a lesson', level && `Level ${level}`),
    button: 'View Mode',
  }
}

function getStat(label: string): string | undefined {
  const main = document.querySelector('main')
  if (!main)
    return undefined

  return getLeaves(main)
    .filter(element => element.textContent?.trim().toLowerCase() === label)
    .map(element => element.nextElementSibling?.textContent?.trim() ?? '')
    .find(text => /^\d/.test(text))
}

//* The scoreboard is always visible, so a run is only active while its clock
//* keeps moving.
const RUN_TIMEOUT = 5_000

let lastRunTime: string | undefined
let runTimeChangedAt = 0

function isRunActive(time: string | undefined): boolean {
  if (time !== lastRunTime) {
    //* The first reading after opening the page says nothing about movement.
    runTimeChangedAt = lastRunTime === undefined
      ? 0
      : Date.now()
    lastRunTime = time
  }

  return !!time && time !== '0:00' && Date.now() - runTimeChangedAt < RUN_TIMEOUT
}

function getTrainerPage(live: boolean): PageInfo {
  const trainer = getHeading()?.replace(/\s+Arcade$/, '') ?? 'Trainer'
  const active = isRunActive(getStat('time'))

  return {
    details: `Arcade: ${trainer}`,
    state: !active
      ? 'Getting ready'
      : live
        ? sample(`arcade/${trainer}`, () => {
            const score = getStat('score')
            const accuracy = getStat('accuracy')
            const best = getStat('best')

            return joinParts(
              score && `Score ${score}`,
              accuracy && `${accuracy} accuracy`,
              best && `Best ${best}`,
            )
          })
        : 'In a run',
    type: ActivityType.Playing,
    smallImageKey: active ? Assets.Play : undefined,
    smallImageText: active ? 'In a run' : undefined,
    button: 'View Trainer',
  }
}

export function getQuestPage(segments: string[], live: boolean): PageInfo {
  const [, mode, trainer] = segments

  if (mode === 'arcade' && trainer)
    return getTrainerPage(live)

  if (mode && STORY_MODES[mode])
    return getStoryPage(mode, live)

  if (mode) {
    return {
      details: QUEST_PAGES[mode] ?? 'Exploring Guitar Quest',
      state: 'Guitar Quest',
      type: ActivityType.Playing,
    }
  }

  const level = Array.from(document.querySelectorAll('main button'))
    .map(button => button.textContent?.match(/Total Level\s*(\d+)/)?.[1])
    .find(Boolean)

  return {
    details: 'Guitar Quest',
    state: joinParts('Choosing a quest', level && `Total Level ${level}`) ?? getText('h1'),
    type: ActivityType.Playing,
  }
}
