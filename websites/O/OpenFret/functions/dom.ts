export function getText(selector: string, root: ParentNode = document): string | undefined {
  return root.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() || undefined
}

//* Elements without child elements. Reading a whole block instead would glue
//* neighbouring values together ("2" and "11 / 91 XP" become "211 / 91 XP").
export function getLeaves(root: ParentNode): Element[] {
  return Array.from(root.querySelectorAll('*')).filter(element => element.childElementCount === 0)
}

export function findLeafText(root: ParentNode | null, pattern: RegExp): string | undefined {
  if (!root)
    return undefined

  return getLeaves(root)
    .map(element => element.textContent?.trim() ?? '')
    .find(text => pattern.test(text))
}

export function getHeading(): string | undefined {
  return getText('main h1, h1')?.replace(/^OpenFret\s+/, '')
}

export function getSelected(selector: string, root: ParentNode = document): string | undefined {
  //* Tunings carry a hint in brackets, e.g. "Drop D (Low E dropped a whole step)".
  return root.querySelector<HTMLSelectElement>(selector)
    ?.selectedOptions[0]
    ?.textContent
    ?.replace(/\s+\(.*\)$/, '')
    .trim() || undefined
}

export function joinParts(...parts: (string | undefined | false)[]): string | undefined {
  return parts.filter(Boolean).join(' · ') || undefined
}

export function parseClock(clock: string): number {
  return clock.split(':').reduce((total, part) => total * 60 + Number(part), 0)
}

//* Discord only accepts a handful of updates every 20 seconds, while chords and
//* combos change much faster, so those values are sampled.
const SAMPLE_INTERVAL = 5_000

let sampleKey: string | undefined
let sampleValue: string | undefined
let sampledAt = 0

export function sample(key: string, read: () => string | undefined): string | undefined {
  if (key !== sampleKey || Date.now() - sampledAt >= SAMPLE_INTERVAL) {
    sampleKey = key
    sampleValue = read()
    sampledAt = Date.now()
  }

  return sampleValue
}
