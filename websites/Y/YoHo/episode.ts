// YoHo's Turbo and Vibix players use zero-based PlayerJS playlist paths.
export function playerJsEpisode(doc: Document | null): string {
  if (!doc)
    return ''

  for (const item of doc.querySelectorAll<HTMLElement>('pjsdiv.pjs-player-active-pl')) {
    const path = item.getAttribute('me') ?? (item as HTMLElement & { me?: string }).me
    const match = path?.trim().match(/^xx-(\d+)-(\d+)$/)
    if (match)
      return 'Сезон ' + (Number(match[1]) + 1) + ' • Эпизод ' + (Number(match[2]) + 1)
  }

  return ''
}
