import { beforeEach, describe, expect, it, vi } from 'vitest'
import { updateAssets } from './updateAssets.js'

const mocks = vi.hoisted(() => ({
  execSync: vi.fn(),
  execFileSync: vi.fn(),
  exit: vi.fn(),
  createCommitStatus: vi.fn(),
  validateImage: vi.fn(),
  updateCdnAssets: vi.fn(),
}))

vi.mock('node:child_process', () => ({ execSync: mocks.execSync, execFileSync: mocks.execFileSync }))
vi.mock('is-ci', () => ({ default: true }))
vi.mock('@actions/core', () => ({
  info: vi.fn(),
  error: vi.fn(),
}))
vi.mock('@actions/github', () => ({
  context: {
    repo: { owner: 'PreMiD', repo: 'Activities' },
    sha: 'abc',
  },
  getOctokit: () => ({
    rest: {
      repos: { createCommitStatus: mocks.createCommitStatus },
    },
  }),
}))
vi.mock('../util/log.js', async importOriginal => ({
  ...await importOriginal<object>(),
  exit: mocks.exit,
}))
vi.mock('../util/getActivities.js', () => ({
  getChangedActivities: async () => ({
    changed: ['Bad', 'Good'].map(service => ({
      metadata: { service },
      folder: service,
      versionized: false,
    })),
    deleted: [],
  }),
}))
vi.mock('../classes/AssetsManager.js', () => ({
  AssetsManager: class {
    constructor(public cwd: string) {}
    getAssets = async () => [
      { url: `https://example.com/${this.cwd}.png` },
      { url: `https://cdn.rcd.gg/${this.cwd}.png` },
    ]

    validateImage = mocks.validateImage
    updateCdnAssets = () => mocks.updateCdnAssets(this.cwd)
  },
}))

describe('updateAssets', () => {
  const file = 'websites/P/Pokémon/$(id).ts'

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('GITHUB_TOKEN', 'token')
    vi.stubEnv('CDN_TOKEN', 'token')
    mocks.updateCdnAssets.mockResolvedValue(1)
    mocks.validateImage.mockResolvedValue(true)
    mocks.execSync.mockImplementation((command: string) =>
      command.startsWith('git diff')
        ? `${file}\0README.md\0`
        : ' M file',
    )
  })

  it('should lint changed files without a shell', async () => {
    await updateAssets()

    expect(mocks.execFileSync).toHaveBeenCalledWith('npx', ['eslint', '--fix', '--', file])
    expect(mocks.createCommitStatus).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'success' }))
    expect(mocks.exit).not.toHaveBeenCalled()
  })

  it('should not validate assets that are already on the CDN', async () => {
    await updateAssets()

    expect(mocks.validateImage.mock.calls.map(([{ asset }]) => asset.url)).toEqual([
      'https://example.com/Bad.png',
      'https://example.com/Good.png',
    ])
  })

  it('should push the valid activities and then fail when one is invalid', async () => {
    mocks.validateImage.mockImplementation(async ({ asset }) => !asset.url.includes('Bad'))

    await updateAssets()

    expect(mocks.updateCdnAssets.mock.calls).toEqual([
      ['Good'],
    ])
    expect(mocks.execSync).toHaveBeenCalledWith('git push')
    expect(mocks.createCommitStatus).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'failure' }))
    expect(mocks.exit).toHaveBeenCalled()
  })

  it('should push the other activities and then fail when one update throws', async () => {
    mocks.updateCdnAssets.mockImplementation(async (cwd: string) => {
      if (cwd === 'Bad')
        throw new Error('CDN returned 500')
      return 1
    })

    await updateAssets()

    expect(mocks.updateCdnAssets.mock.calls).toEqual([
      ['Bad'],
      ['Good'],
    ])
    expect(mocks.execSync).toHaveBeenCalledWith('git push')
    expect(mocks.createCommitStatus).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'failure' }))
    expect(mocks.exit).toHaveBeenCalled()
  })
})
