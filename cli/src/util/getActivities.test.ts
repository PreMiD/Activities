import { resolve } from 'node:path'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  isCI: false,
  execFileSync: vi.fn(),
  existsSync: vi.fn(),
  readdirSync: vi.fn(),
  readFile: vi.fn(),
  globby: vi.fn(),
}))

vi.mock('node:child_process', () => ({ execFileSync: mocks.execFileSync }))
vi.mock('node:fs', () => ({ existsSync: mocks.existsSync, readdirSync: mocks.readdirSync }))
vi.mock('node:fs/promises', () => ({ readFile: mocks.readFile }))
vi.mock('globby', () => ({ globby: mocks.globby }))
vi.mock('is-ci', () => ({
  get default() {
    return mocks.isCI
  },
}))
vi.mock('@actions/github', () => ({
  context: {
    eventName: 'push',
    payload: { before: 'aaa', after: 'bbb' },
    repo: { owner: 'PreMiD', repo: 'Activities' },
  },
}))
vi.mock('./log.js', () => ({
  info: vi.fn(),
  exit: (message: string) => {
    throw new Error(message)
  },
}))

const abs = (path: string) => resolve(process.cwd(), path)

//* Files left in the working tree
function givenFiles(...files: string[]) {
  const paths = new Set<string>()
  for (const file of files) {
    const parts = file.split('/')
    parts.forEach((_, index) => paths.add(abs(parts.slice(0, index + 1).join('/'))))
  }

  mocks.existsSync.mockImplementation((path: string) => paths.has(path))
  mocks.readdirSync.mockImplementation((folder: string) => [...paths]
    .filter(path => path.startsWith(`${folder}/`))
    .map(path => path.slice(folder.length + 1))
    .filter(entry => !entry.includes('/')))
}

function givenGit({ diff = '', untracked = '', refs = ['main'] }) {
  mocks.execFileSync.mockImplementation((_: string, [command, ...args]: string[]) => {
    if (command === 'rev-parse' && !refs.includes(args.at(-1)!))
      throw new Error('unknown ref')
    if (command === 'merge-base')
      return `base-of-${args[0]}`
    if (command === 'diff')
      return diff
    if (command === 'ls-files')
      return untracked
    return ''
  })
}

async function getChanged() {
  const { getChangedActivities } = await import('./getActivities.js')
  const { changed, deleted } = await getChangedActivities()
  return {
    changed: changed.map(({ folder }) => folder),
    deleted,
  }
}

describe('getActivities', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.resetModules()
    mocks.isCI = false
    mocks.readFile.mockResolvedValue('{}')
    givenFiles()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  describe('deleted files', () => {
    it.each([
      ['a root helper', 'websites/Y/YouTube/utils.ts'],
      ['a file in a subfolder starting with v', 'websites/Y/YouTube/video_sources/default.ts'],
    ])('marks the activity as changed when %s is deleted', async (_, path) => {
      givenFiles('websites/Y/YouTube/metadata.json')
      givenGit({ diff: `D\t${path}` })

      expect(await getChanged()).toEqual({
        changed: [
          abs('websites/Y/YouTube'),
        ],
        deleted: [],
      })
    })

    it('reports a removed activity once, even with subfolders', async () => {
      givenGit({
        diff: [
          'D\twebsites/Y/YouTube/metadata.json',
          'D\twebsites/Y/YouTube/presence.ts',
          'D\twebsites/Y/YouTube/video_sources/default.ts',
        ].join('\n'),
      })

      const { changed, deleted } = await getChanged()

      expect(changed).toEqual([])
      expect(deleted.map(({ folder }) => folder)).toEqual([
        abs('websites/Y/YouTube'),
      ])
      expect(deleted[0]).toMatchObject({
        versionized: false,
        metadata: { service: 'YouTube', apiVersion: 1 },
      })
    })

    it('reports only the removed version of a versioned activity', async () => {
      givenFiles('websites/F/Foo/v2/metadata.json')
      givenGit({ diff: 'D\twebsites/F/Foo/v1/metadata.json\nD\twebsites/F/Foo/v1/lib/a.ts' })

      const { changed, deleted } = await getChanged()

      expect(changed).toEqual([])
      expect(deleted.map(({ folder }) => folder)).toEqual([
        abs('websites/F/Foo/v1'),
      ])
      expect(deleted[0]).toMatchObject({
        versionized: true,
        metadata: { service: 'Foo', apiVersion: 1 },
      })
    })

    it('does not report a versioned activity as deleted when a shared root file is removed', async () => {
      givenFiles('websites/F/Foo/v2/metadata.json')
      givenGit({ diff: 'D\twebsites/F/Foo/shared.ts' })

      expect((await getChanged()).deleted).toEqual([])
    })
  })

  describe('local changes', () => {
    it('compares the working tree against the first existing main branch', async () => {
      givenGit({
        refs: ['origin/main', 'main'],
      })

      await getChanged()

      expect(mocks.execFileSync).toHaveBeenCalledWith('git', ['diff', '--name-status', 'base-of-origin/main'], expect.anything())
    })

    it('includes untracked files and the new path of renames', async () => {
      givenFiles('websites/A/A/metadata.json', 'websites/B/B/metadata.json')
      givenGit({
        diff: 'R100\twebsites/C/C/presence.ts\twebsites/A/A/presence.ts',
        untracked: 'websites/B/B/presence.ts',
      })

      expect((await getChanged()).changed).toEqual([
        abs('websites/A/A'),
        abs('websites/B/B'),
      ])
    })
  })

  it('fails when the compare diff cannot be fetched', async () => {
    mocks.isCI = true
    vi.stubEnv('GITHUB_TOKEN', 'token')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      text: async () => 'Not Found',
    }))

    await expect(getChanged()).rejects.toThrow('Failed to fetch diff: 404')
  })

  it('names the file when metadata.json is malformed', async () => {
    mocks.globby.mockResolvedValue(['/repo/websites/A/A/metadata.json'])
    mocks.readFile.mockResolvedValue('{ "a": 1, }')
    const { getActivities } = await import('./getActivities.js')

    await expect(getActivities()).rejects.toThrow('/repo/websites/A/A/metadata.json: ')
  })
})
