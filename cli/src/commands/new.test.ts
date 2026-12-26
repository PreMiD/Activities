import { beforeEach, describe, expect, it, vi } from 'vitest'
import { newActivity } from './new.js'

const mocks = vi.hoisted(() => ({
  existsSync: vi.fn(),
  confirm: vi.fn(),
  input: vi.fn(),
  search: vi.fn(),
  getDiscordUser: vi.fn(),
  scaffoldActivity: vi.fn(),
}))

vi.mock('node:fs', () => ({ existsSync: mocks.existsSync }))
vi.mock('@inquirer/prompts', () => ({ confirm: mocks.confirm, input: mocks.input, search: mocks.search }))
vi.mock('../util/dmca.js', () => ({
  getDmcaServices: async () => new Set(),
  isDmcaBlocked: () => false,
}))
vi.mock('../util/getDiscordUser.js', () => ({ getDiscordUser: mocks.getDiscordUser }))
vi.mock('../util/getSchema.js', () => ({
  getSchema: async () => ({
    properties: {
      category: {
        enum: ['anime', 'videos'],
      },
      tags: {
        type: 'array',
        minItems: 1,
        items: { type: 'string', pattern: '^[a-z]+$' },
      },
    },
  }),
}))
vi.mock('../util/log.js', () => ({
  exit: (message: string) => {
    throw new Error(message)
  },
  success: vi.fn(),
  prefix: '',
}))
vi.mock('../util/scaffoldActivity.js', () => ({ scaffoldActivity: mocks.scaffoldActivity }))
vi.mock('./build.js', () => ({
  build: vi.fn(),
}))
vi.mock('./versionize.js', () => ({
  versionizeActivity: vi.fn(),
}))

describe('newActivity', () => {
  //* Answers by prompt message, and records what each prompt was asked with
  let prompts: Record<string, any>

  beforeEach(() => {
    vi.clearAllMocks()
    prompts = {}
    mocks.existsSync.mockReturnValue(false)
    mocks.getDiscordUser.mockResolvedValue(undefined)
    mocks.input.mockImplementation(async (options: any) => {
      prompts[options.message] = options
      if (options.message.startsWith('Discord ID'))
        return '223238938716798978'
      if (options.message.startsWith('Discord username'))
        return 'someone'
      return 'Music, video ,'
    })
    mocks.search.mockImplementation(async ({ source }: any) => {
      expect(source('vid')).toEqual([
        { name: 'videos', value: 'videos' },
      ])
      return 'videos'
    })
  })

  it('asks for the author name, trims tags and searches categories', async () => {
    await newActivity('Example')

    expect(mocks.scaffoldActivity).toHaveBeenCalledWith(expect.objectContaining({
      tags: ['music', 'video'],
      category: 'videos',
      author: { id: '223238938716798978', name: 'someone' },
    }))
    expect(prompts['Discord ID of the author'].validate('123')).not.toBe(true)
    expect(prompts['Discord ID of the author'].validate('223238938716798978')).toBe(true)
    expect(prompts['Tags of the Presence (separate multiple tags with a comma)'].validate('a, b')).toBe(true)
    expect(prompts['Tags of the Presence (separate multiple tags with a comma)'].validate(' , ')).not.toBe(true)
  })

  it('uses the name from Discord RPC', async () => {
    mocks.getDiscordUser.mockResolvedValue({ id: '223238938716798978', username: 'rpc' })

    await newActivity('Example')

    expect(prompts['Discord username of the author']).toBeUndefined()
    expect(mocks.scaffoldActivity).toHaveBeenCalledWith(expect.objectContaining({
      author: { id: '223238938716798978', name: 'rpc' },
    }))
  })

  it('does not create a new api version by default', async () => {
    mocks.existsSync.mockReturnValue(true)
    mocks.confirm.mockResolvedValue(false)

    await expect(newActivity('Example')).rejects.toThrow('Activity already exists')
    expect(mocks.confirm.mock.calls[0]![0]).toMatchObject({ default: false })
  })
})
