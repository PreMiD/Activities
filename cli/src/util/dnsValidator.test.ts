import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  resolve: vi.fn(),
  getActivities: vi.fn(),
  readFile: vi.fn(),
  rm: vi.fn(),
  writeFile: vi.fn(),
}))

vi.mock('node:dns/promises', () => ({ resolve: mocks.resolve }))
vi.mock('node:timers/promises', () => ({
  setTimeout: vi.fn(),
}))
vi.mock('node:fs/promises', () => ({
  readFile: mocks.readFile,
  rm: mocks.rm,
  writeFile: mocks.writeFile,
}))
vi.mock('is-ci', () => ({ default: false }))
vi.mock('./getActivities.js', () => ({
  getActivities: mocks.getActivities,
  getChangedActivities: vi.fn(),
}))
vi.mock('./getSingleActivity.js', () => ({
  getSingleActivity: vi.fn(),
}))

const { checkDomainDns } = await import('./dnsValidator.js')
const { checkDns } = await import('../commands/checkDns.js')

function dnsError(code: string) {
  return Object.assign(new Error(code), { code })
}

describe('checkDomainDns', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('should keep a domain whose lookups keep failing, after retrying', async () => {
    mocks.resolve.mockRejectedValue(dnsError('ESERVFAIL'))

    await expect(checkDomainDns('example.com')).resolves.toMatchObject({
      valid: true,
      inconclusive: true,
      error: 'ESERVFAIL',
    })
    expect(mocks.resolve).toHaveBeenCalledTimes(6)
  })

  it('should be inconclusive if only one lookup definitively has no records', async () => {
    mocks.resolve.mockImplementation(async (_domain: string, type: string) => {
      throw dnsError(type === 'A'
        ? 'ETIMEOUT'
        : 'ENODATA')
    })

    await expect(checkDomainDns('example.com')).resolves.toMatchObject({
      valid: true,
      inconclusive: true,
      error: 'ETIMEOUT',
    })
  })

  it('should succeed when a retry answers', async () => {
    mocks.resolve
      .mockRejectedValueOnce(dnsError('ECONNREFUSED'))
      .mockRejectedValueOnce(dnsError('ECONNREFUSED'))
      .mockResolvedValue(['1.2.3.4'])

    const result = await checkDomainDns('example.com')

    expect(result).toMatchObject({ valid: true, aRecords: 1 })
    expect(result.inconclusive).toBeUndefined()
  })

  it.each([
    ['ENOTFOUND', 'ENOTFOUND'],
    ['ENODATA', 'NO_RECORDS'],
  ])('should reject a domain on %s without retrying', async (code, error) => {
    mocks.resolve.mockRejectedValue(dnsError(code))

    await expect(checkDomainDns('example.com')).resolves.toMatchObject({ valid: false, error })
    expect(mocks.resolve).toHaveBeenCalledTimes(2)
  })
})

describe('checkDns --fix', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
    mocks.getActivities.mockResolvedValue([
      {
        folder: '/websites/E/Example',
        metadata: { service: 'Example', version: '1.0.0' },
        versionized: false,
      },
    ])
  })

  it.each([
    [
      'the lookup is inconclusive',
      '{"url":"example.com"}',
      'ESERVFAIL',
      0,
    ],
    [
      'metadata.json cannot be parsed',
      '{',
      'ENOTFOUND',
      0,
    ],
    [
      'the domain does not exist',
      '{"url":"example.com"}',
      'ENOTFOUND',
      1,
    ],
  ])('when %s', async (_, metadata, code, removals) => {
    mocks.readFile.mockResolvedValue(metadata)
    mocks.resolve.mockRejectedValue(dnsError(code))

    await checkDns(undefined, { all: true, fix: true })

    expect(mocks.rm).toHaveBeenCalledTimes(removals)
    expect(mocks.writeFile).not.toHaveBeenCalled()
  })
})
