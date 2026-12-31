import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  readFile: vi.fn(),
  getDmcaServices: vi.fn(),
  isDmcaBlocked: vi.fn(),
  addSarifLog: vi.fn(),
  getJsonPosition: vi.fn().mockResolvedValue({ line: 1, column: 1 }),
  error: vi.fn(),
  exit: vi.fn(),
}))

vi.mock('node:fs/promises', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...original,
    readFile: mocks.readFile,
    cp: vi.fn().mockResolvedValue(undefined),
    rm: vi.fn().mockResolvedValue(undefined),
    readdir: vi.fn().mockResolvedValue([]),
  }
})

vi.mock('../util/dmca.js', () => ({
  getDmcaServices: mocks.getDmcaServices,
  isDmcaBlocked: mocks.isDmcaBlocked,
}))

vi.mock('../util/sarif.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../util/sarif.js')>()
  return {
    ...original,
    addSarifLog: mocks.addSarifLog,
  }
})

vi.mock('../util/getJsonPosition.js', () => ({
  getJsonPosition: mocks.getJsonPosition,
}))

vi.mock('../util/log.js', () => ({
  error: mocks.error,
  exit: mocks.exit,
  prefix: '[pmd]',
}))

//* Mock remaining dependencies to prevent actual execution
vi.mock('../util/getActivities.js', () => ({
  getChangedActivities: vi.fn().mockResolvedValue({ changed: [], deleted: [] }),
}))

vi.mock('./AssetsManager.js', () => ({
  AssetsManager: class {
    getClientIds = vi.fn().mockResolvedValue(['123'])
    validateClientId = vi.fn().mockResolvedValue(true)
    getAssets = vi.fn().mockResolvedValue([])
    validateImage = vi.fn().mockResolvedValue(true)
  },
}))

vi.mock('./DependenciesManager.js', () => ({
  DependenciesManager: class {
    installDependencies = vi.fn()
  },
}))

vi.mock('./TypescriptCompiler.js', () => ({
  TypescriptCompiler: class {
    typecheck = vi.fn().mockResolvedValue(true)
  },
}))

vi.mock('./WebSocketServer.js', () => ({
  WebSocketServer: vi.fn(),
}))

vi.mock('../util/dnsValidator.js', () => ({
  checkDomainDns: vi.fn().mockResolvedValue({ valid: true }),
  isValidDomain: vi.fn().mockReturnValue(true),
  sanitizeDomain: vi.fn((url: string) => url),
}))

vi.mock('../util/sanitazeFolderName.js', () => ({
  sanitazeFolderName: vi.fn((name: string) => name),
}))

vi.mock('esbuild', () => ({
  build: vi.fn().mockResolvedValue({}),
}))

vi.mock('node:fs', () => ({
  existsSync: vi.fn().mockReturnValue(false),
}))

const mockMetadata = {
  service: 'HiAnime',
  apiVersion: 1,
  version: '1.0.0',
  logo: 'https://example.com/logo.png',
  thumbnail: 'https://example.com/thumbnail.png',
  url: 'hianime.to',
  regExp: '^https?[:][/][/]([a-z0-9-]+[.])*hianime[.]to[/]',
  description: { en: 'Test' },
  tags: ['anime'],
}

//* The bump check depends on the CI event, which must not leak in from the environment
beforeEach(() => {
  vi.stubEnv('GITHUB_EVENT_NAME', '')
})

describe('activityCompiler library version check', () => {
  const published = { ...mockMetadata, version: '1.0.0' }

  function stubApi(library: object, locales: object = {
    ok: true,
    status: 200,
    json: async () => ['en'],
  }) {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => url.includes('/locales')
      ? locales
      : library))
  }

  async function validate(cwd = '/test/HiAnime') {
    const { ActivityCompiler } = await import('./ActivityCompiler.js')
    const compiler = new ActivityCompiler(cwd, mockMetadata, false)
    return compiler.compile({
      kill: false,
      validate: true,
      preCheck: false,
      zip: false,
    })
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    mocks.getDmcaServices.mockResolvedValue(new Set())
    mocks.isDmcaBlocked.mockReturnValue(false)
    mocks.readFile.mockResolvedValue(JSON.stringify(mockMetadata))
    const { getChangedActivities } = await import('../util/getActivities.js')
    //* Same folder as the compiler's, written differently (as on Windows)
    vi.mocked(getChangedActivities).mockResolvedValue({
      changed: [
        { folder: '/test/./HiAnime/' },
      ],
      deleted: [],
    } as any)
  })

  it.each(['', 'pull_request', 'merge_group'])('requires a version bump for event "%s"', async (event) => {
    vi.stubEnv('GITHUB_EVENT_NAME', event)
    stubApi({
      ok: true,
      status: 200,
      json: async () => published,
    })

    expect(await validate()).toBe(false)
    expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining('to be bumped'))
  })

  it('skips the version bump check on push', async () => {
    vi.stubEnv('GITHUB_EVENT_NAME', 'push')
    stubApi({
      ok: true,
      status: 200,
      json: async () => published,
    })

    expect(await validate()).toBe(true)
  })

  it('treats a 404 as a new activity', async () => {
    stubApi({ ok: false, status: 404 })

    expect(await validate()).toBe(true)
  })

  it('fails when the API responds with an error', async () => {
    stubApi({
      ok: false,
      status: 500,
      json: async () => ({}),
    })

    expect(await validate()).toBe(false)
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('Could not reach api.premid.app'))
  })

  it('fails when the locales cannot be fetched', async () => {
    stubApi({ ok: false, status: 404 }, { ok: false, status: 503 })

    expect(await validate()).toBe(false)
    expect(mocks.error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('Could not reach api.premid.app'))
  })

  it('reports invalid metadata.json in dev mode without throwing', async () => {
    mocks.readFile.mockResolvedValue('{ "service": "HiAnime", }')
    const { ActivityCompiler } = await import('./ActivityCompiler.js')
    const compiler = new ActivityCompiler('/test/HiAnime', mockMetadata, false)

    await (compiler as any).compileAndSend({ validate: true, zip: false, sarif: false })

    expect(mocks.error).toHaveBeenCalledWith(expect.stringMatching(/^metadata\.json: /))
  })
})

describe('activityCompiler DMCA check', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.readFile.mockResolvedValue(JSON.stringify(mockMetadata))
    //* Mock global fetch for libraryVersion and locales checks
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.includes('/locales')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(['en']),
        })
      }
      return Promise.resolve({ ok: false, status: 404 })
    }))
  })

  it('should return false and add SARIF log for a DMCA\'d service', async () => {
    mocks.getDmcaServices.mockResolvedValue(new Set(['hianime']))
    mocks.isDmcaBlocked.mockReturnValue(true)

    const { ActivityCompiler } = await import('./ActivityCompiler.js')
    const compiler = new ActivityCompiler('/test/HiAnime', mockMetadata, false)

    //* Access private method via compile with validate: true
    const result = await compiler.compile({
      kill: false,
      validate: true,
      preCheck: false,
      zip: false,
    })

    expect(result).toBe(false)
    expect(mocks.isDmcaBlocked).toHaveBeenCalledWith('HiAnime', expect.any(Set))
    expect(mocks.addSarifLog).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('DMCA blocklist'),
        ruleId: 'dmca-check',
      }),
    )
  })

  it('should not block a non-DMCA\'d service', async () => {
    mocks.getDmcaServices.mockResolvedValue(new Set(['hianime']))
    mocks.isDmcaBlocked.mockReturnValue(false)

    const safeMetadata = { ...mockMetadata, service: 'YouTube' }
    mocks.readFile.mockResolvedValue(JSON.stringify(safeMetadata))

    const { ActivityCompiler } = await import('./ActivityCompiler.js')
    const compiler = new ActivityCompiler('/test/YouTube', safeMetadata, false)

    await compiler.compile({
      kill: false,
      validate: true,
      preCheck: false,
      zip: false,
    })

    //* Should not have been blocked by DMCA check (may fail for other reasons in test env)
    expect(mocks.isDmcaBlocked).toHaveBeenCalledWith('YouTube', expect.any(Set))
    expect(mocks.addSarifLog).not.toHaveBeenCalledWith(
      expect.objectContaining({
        ruleId: 'dmca-check',
      }),
    )
  })
})

describe('activityCompiler regExp URL check', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getDmcaServices.mockResolvedValue(new Set())
    mocks.isDmcaBlocked.mockReturnValue(false)
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.includes('/locales')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(['en']),
        })
      }
      return Promise.resolve({ ok: false, status: 404 })
    }))
  })

  it('should pass when regExp matches single URL', async () => {
    const metadata = { ...mockMetadata }
    mocks.readFile.mockResolvedValue(JSON.stringify(metadata))

    const { ActivityCompiler } = await import('./ActivityCompiler.js')
    const compiler = new ActivityCompiler('/test/HiAnime', metadata, false)

    await compiler.compile({
      kill: false,
      validate: true,
      preCheck: false,
      zip: false,
    })

    expect(mocks.addSarifLog).not.toHaveBeenCalledWith(
      expect.objectContaining({
        ruleId: 'regexp-url-check',
      }),
    )
  })

  it('should fail when regExp does not match URL', async () => {
    const metadata = { ...mockMetadata, regExp: '^https?[:][/][/]example[.]com[/]' }
    mocks.readFile.mockResolvedValue(JSON.stringify(metadata))

    const { ActivityCompiler } = await import('./ActivityCompiler.js')
    const compiler = new ActivityCompiler('/test/HiAnime', metadata, false)

    const result = await compiler.compile({
      kill: false,
      validate: true,
      preCheck: false,
      zip: false,
    })

    expect(result).toBe(false)
    expect(mocks.addSarifLog).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('does not match URL'),
        ruleId: 'regexp-url-check',
      }),
    )
  })

  it('should pass when regExp matches all URLs in array', async () => {
    const metadata = {
      ...mockMetadata,
      url: ['tracker.gg', 'fortnitetracker.com'],
      regExp: '^https?[:][/][/](tracker[.]gg|fortnitetracker[.]com)[/]',
    }
    mocks.readFile.mockResolvedValue(JSON.stringify(metadata))

    const { ActivityCompiler } = await import('./ActivityCompiler.js')
    const compiler = new ActivityCompiler('/test/HiAnime', metadata, false)

    await compiler.compile({
      kill: false,
      validate: true,
      preCheck: false,
      zip: false,
    })

    expect(mocks.addSarifLog).not.toHaveBeenCalledWith(
      expect.objectContaining({
        ruleId: 'regexp-url-check',
      }),
    )
  })

  it('should fail for unmatched URLs in array', async () => {
    const metadata = {
      ...mockMetadata,
      url: ['tracker.gg', 'fortnitetracker.com'],
      regExp: '^https?[:][/][/]tracker[.]gg[/]',
    }
    mocks.readFile.mockResolvedValue(JSON.stringify(metadata))

    const { ActivityCompiler } = await import('./ActivityCompiler.js')
    const compiler = new ActivityCompiler('/test/HiAnime', metadata, false)

    const result = await compiler.compile({
      kill: false,
      validate: true,
      preCheck: false,
      zip: false,
    })

    expect(result).toBe(false)
    expect(mocks.addSarifLog).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('fortnitetracker.com'),
        ruleId: 'regexp-url-check',
      }),
    )
  })

  it('should fail for invalid regExp syntax', async () => {
    const metadata = { ...mockMetadata, regExp: '[invalid' }
    mocks.readFile.mockResolvedValue(JSON.stringify(metadata))

    const { ActivityCompiler } = await import('./ActivityCompiler.js')
    const compiler = new ActivityCompiler('/test/HiAnime', metadata, false)

    const result = await compiler.compile({
      kill: false,
      validate: true,
      preCheck: false,
      zip: false,
    })

    expect(result).toBe(false)
    expect(mocks.addSarifLog).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('Invalid regExp'),
        ruleId: 'regexp-url-check',
      }),
    )
  })
})
