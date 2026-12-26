import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  exit: vi.fn(),
  versionizeActivity: vi.fn(),
}))

vi.mock('./commands/build.js', () => ({
  build: vi.fn(),
}))
vi.mock('./commands/bump.js', () => ({
  bump: vi.fn(),
}))
vi.mock('./commands/checkDns.js', () => ({
  checkDns: vi.fn(),
}))
vi.mock('./commands/mcp.js', () => ({
  mcp: vi.fn(),
}))
vi.mock('./commands/new.js', () => ({
  newActivity: vi.fn(),
}))
vi.mock('./commands/release.js', () => ({
  release: vi.fn(),
}))
vi.mock('./commands/test.js', () => ({
  test: vi.fn(),
}))
vi.mock('./commands/updateAssets.js', () => ({
  updateAssets: vi.fn(),
}))
vi.mock('./commands/versionize.js', () => ({ versionizeActivity: mocks.versionizeActivity }))
vi.mock('./util/getPackageJson.js', () => ({
  getPackageJson: async () => ({ name: 'activities' }),
  getCliPackageJson: async () => ({ version: '0.0.0' }),
}))
vi.mock('./util/log.js', () => ({ exit: mocks.exit }))

describe('pmd', () => {
  const argv = process.argv

  async function run(...args: string[]) {
    process.argv = ['node', 'pmd', ...args]
    await import('./index.js')
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.resetModules()
  })

  const listeners = process.listeners('uncaughtException')

  afterEach(() => {
    process.argv = argv
    //* index.ts adds a handler on every import
    for (const listener of process.listeners('uncaughtException')) {
      if (!listeners.includes(listener))
        process.off('uncaughtException', listener)
    }
  })

  it('runs versionize', async () => {
    await run('versionize', 'Example')

    expect(mocks.versionizeActivity).toHaveBeenCalledWith('Example', expect.anything())
    expect(mocks.exit).not.toHaveBeenCalled()
  })

  it('fails on an unknown command', async () => {
    await run('biuld', 'x')

    expect(mocks.exit).toHaveBeenCalledWith('Unknown command biuld')
  })

  it('reports an unknown option without a stack trace', async () => {
    await run('build', '--valdiate')

    expect(mocks.exit).toHaveBeenCalledWith(expect.stringContaining('Unknown option'))
  })
})
