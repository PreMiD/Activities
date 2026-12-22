import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

//* Plain .mjs outside of cli/, so it is imported through a variable to stay untyped
const script = resolve(import.meta.dirname, '../../../.github/scripts/pr-assets.mjs')
const { default: run } = await import(script)

async function comment(folder: string, metadata: object, patch = '') {
  const createComment = vi.fn().mockResolvedValue({
    data: { id: 1 },
  })
  const github = {
    paginate: vi.fn()
      .mockResolvedValueOnce([
        { filename: `${folder}/presence.ts`, status: 'modified', patch },
      ])
      .mockResolvedValueOnce([]),
    rest: {
      pulls: {},
      issues: {
        createComment,
        addLabels: vi.fn(),
      },
      repos: {
        getContent: vi.fn().mockResolvedValue({
          data: {
            content: btoa(JSON.stringify(metadata)),
          },
        }),
      },
    },
  }
  const context = {
    repo: { owner: 'PreMiD', repo: 'Activities' },
    payload: {
      pull_request: {
        number: 1,
        labels: [],
        head: {
          sha: 'sha',
          repo: {
            owner: { login: 'fork' },
            name: 'Activities',
          },
        },
      },
    },
  }
  await run({
    github,
    context,
    core: {
      info: vi.fn(),
      warning: vi.fn(),
    },
  })
  return createComment.mock.calls[0][0].body as string
}

describe('pr-assets comment', () => {
  it('neutralizes markdown and mentions in names from the PR', async () => {
    const body = await comment('websites/A/@PreMiD`x', {
      service: 'Evil\n@PreMiD/team [link](https://evil.example) <img>',
    })

    expect(body).toContain('### Evil @\u{200B}PreMiD/team \\[link\\](https://evil.example) \\<img\\> (`websites/A/@PreMiDx`)')
    expect(body).not.toContain('@PreMiD/team')
  })

  it('keeps asset URLs in code, so they cannot mention anyone', async () => {
    const body = await comment('websites/A/Ok', { logo: 'http://_/@user' })

    expect(body).toContain('| `http://_/@user` |')
  })

  it('drops asset URLs that could break out of the table or the img tag', async () => {
    const body = await comment('websites/A/Ok', {
      logo: 'https://a.example/x.png" onerror="y',
      thumbnail: 'https://a.example/x.png\n\n@PreMiD',
    }, '+const a = "https://a.example/<b>|.png"')

    expect(body).toContain('No asset URLs found')
  })
})
