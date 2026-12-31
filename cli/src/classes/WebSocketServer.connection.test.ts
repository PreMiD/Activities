import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocketServer } from './WebSocketServer.js'

const mocks = vi.hoisted(() => ({
  error: vi.fn(),
  options: undefined as any,
  connect: undefined as any,
}))

//* No real server, so these tests do not need port 3021
vi.mock('ws', () => ({
  default: { OPEN: 1 },
  WebSocketServer: class {
    clients = new Set()
    constructor(options: unknown) {
      mocks.options = options
    }

    on(_event: string, listener: unknown) {
      mocks.connect = listener
    }
  },
}))

vi.mock('../util/log.js', () => ({
  error: mocks.error,
  info: vi.fn(),
  prefix: '',
}))

describe('webSocketServer connections', () => {
  let server: WebSocketServer

  beforeEach(() => {
    vi.clearAllMocks()
    server = new WebSocketServer(process.cwd())
  })

  it.each(['http://localhost:3000', 'https://example.com', 'null'])('rejects the web origin %s', (origin) => {
    expect(mocks.options.verifyClient({ origin })).toBe(false)
  })

  it.each([
    undefined,
    'chrome-extension://abc',
    'moz-extension://abc',
    'safari-web-extension://abc',
  ])('accepts the origin %s', (origin) => {
    expect(mocks.options.verifyClient({ origin })).toBe(true)
  })

  it('reports a failing send on connect instead of rejecting', async () => {
    await server.send()
    vi.spyOn(server, 'send').mockRejectedValue(new Error('bad metadata'))

    mocks.connect({
      on: vi.fn(),
    })

    await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledWith('bad metadata'))
  })
})
