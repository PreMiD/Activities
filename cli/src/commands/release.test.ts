import { beforeEach, describe, expect, it, vi } from 'vitest'
import { release } from './release.js'

const mocks = vi.hoisted(() => ({
  buildActivity: vi.fn(),
  setFailed: vi.fn(),
  fetch: vi.fn(),
}))

vi.mock('is-ci', () => ({ default: true }))
vi.mock('@actions/core', () => ({
  info: vi.fn(),
  warning: vi.fn(),
  setFailed: mocks.setFailed,
}))
vi.mock('@actions/github', () => ({
  context: {
    repo: { owner: 'PreMiD', repo: 'Activities' },
  },
}))
vi.mock('node:fs', () => ({
  existsSync: () => false,
}))
vi.mock('node:fs/promises', () => ({
  readFile: async () => 'js',
}))
vi.mock('../util/dmca.js', () => ({
  getDmcaServices: async () => new Set(),
  isDmcaBlocked: () => false,
}))
vi.mock('../util/getActivities.js', () => ({
  getChangedActivities: async () => ({
    changed: ['Broken', 'Throws', 'Working'].map(service => ({
      metadata: { service, apiVersion: 1 },
      folder: `/websites/${service}`,
      versionized: false,
    })),
    deleted: [],
  }),
}))
vi.mock('./build/buildActivity.js', () => ({ buildActivity: mocks.buildActivity }))

describe('release', () => {
  beforeEach(() => {
    vi.stubEnv('GITHUB_TOKEN', 'token')
    vi.stubEnv('ADMIN_API_KEY', 'key')
    vi.stubGlobal('fetch', mocks.fetch.mockResolvedValue({ ok: true }))
    mocks.buildActivity
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error('esbuild failed'))
      .mockResolvedValueOnce(true)
  })

  it('should release the other activities when one fails to build', async () => {
    await release()

    expect(mocks.buildActivity).toHaveBeenCalledWith(expect.objectContaining({ kill: false }))
    expect(mocks.setFailed).toHaveBeenCalledTimes(2)
    expect(mocks.fetch).toHaveBeenCalledTimes(1)
    expect(JSON.parse(mocks.fetch.mock.calls[0][1].body).service).toBe('Working')
  })
})
