import process from 'node:process'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DependenciesManager } from './DependenciesManager.js'

const mocks = vi.hoisted(() => ({
  exec: vi.fn(() => ({
    stderr: {
      on: vi.fn(),
    },
    once: (_: string, callback: (code: number) => void) => callback(0),
  })),
}))

vi.mock('node:child_process', () => ({ exec: mocks.exec }))
vi.mock('node:fs', () => ({
  existsSync: () => true,
}))
vi.mock('node:fs/promises', () => ({
  readFile: async () => '{}',
}))
vi.mock('ora', () => ({
  default: () => ({
    start: () => ({
      succeed: vi.fn(),
      fail: vi.fn(),
    }),
  }),
}))

describe('installDependencies', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('should not run lifecycle scripts or pass CI secrets to npm', async () => {
    vi.stubEnv('ADMIN_API_KEY', 'secret')
    vi.stubEnv('CDN_TOKEN', 'secret')
    vi.stubEnv('GITHUB_TOKEN', 'secret')

    await new DependenciesManager('/test/path', { service: 'Test' } as any).installDependencies()

    const [command, options] = mocks.exec.mock.calls[0] as unknown as [string, { env: NodeJS.ProcessEnv }]
    expect(command).toContain('--ignore-scripts')
    expect(options.env).not.toHaveProperty('ADMIN_API_KEY')
    expect(options.env).not.toHaveProperty('CDN_TOKEN')
    expect(options.env).not.toHaveProperty('GITHUB_TOKEN')
    expect(options.env.PATH).toBe(process.env.PATH)
  })
})
