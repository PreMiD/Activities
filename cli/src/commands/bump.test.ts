import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bump } from './bump.js'

const mocks = vi.hoisted(() => ({
  writeFile: vi.fn(),
  getActivities: vi.fn(),
  search: vi.fn(),
  info: vi.fn(),
}))

vi.mock('node:fs/promises', () => ({ writeFile: mocks.writeFile }))
vi.mock('@inquirer/prompts', () => ({ search: mocks.search }))
vi.mock('../util/getActivities.js', () => ({
  getActivities: mocks.getActivities,
  getChangedActivities: vi.fn(),
}))
vi.mock('../util/getSingleActivity.js', () => ({
  getSingleActivity: async () => (await mocks.getActivities())[0],
}))
vi.mock('../util/log.js', () => ({
  exit: vi.fn(),
  info: mocks.info,
  prefix: '',
}))

describe('bump', () => {
  const metadata = { service: 'Example', version: '1.0.0' }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    mocks.getActivities.mockResolvedValue([
      {
        folder: '/test/Example',
        metadata: { ...metadata },
      },
    ])
    mocks.search.mockResolvedValue('1.0.1')
  })

  it('takes a single argument as the version with --all', async () => {
    await bump('minor', undefined, { all: true })

    expect(mocks.search).not.toHaveBeenCalled()
    expect(mocks.writeFile).toHaveBeenCalledWith(expect.any(String), expect.stringContaining('"version": "1.1.0"'))
  })

  it('says when the version is not valid', async () => {
    await bump('Example', 'abc')

    expect(mocks.info).toHaveBeenCalledWith(expect.stringContaining('abc is not a valid version'))
  })
})
