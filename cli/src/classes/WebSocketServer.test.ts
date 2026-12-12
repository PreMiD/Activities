import type { TestEvent } from './WebSocketServer.js'
import { Buffer } from 'node:buffer'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WebSocket from 'ws'
import { MULTIPLE_BROWSERS, WebSocketServer } from './WebSocketServer.js'

vi.mock('../util/log.js', () => ({
  info: vi.fn(),
  prefix: '',
}))

const clients: WebSocket[] = []

function connectClient(): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const client = new WebSocket('ws://localhost:3021')
    clients.push(client)
    client.once('open', () => resolve(client))
    client.once('error', reject)
  })
}

function parse(raw: WebSocket.RawData): any {
  return JSON.parse(raw.toString())
}

describe('webSocketServer test RPC', () => {
  let server: WebSocketServer

  beforeEach(() => {
    server = new WebSocketServer(process.cwd())
  })

  afterEach(async () => {
    for (const client of clients.splice(0))
      client.terminate()
    await server.close()
  })

  it('request resolves with testResponse result', async () => {
    const client = await connectClient()
    client.on('message', (raw) => {
      const message = parse(raw)
      if (message.type === 'test') {
        client.send(JSON.stringify({
          type: 'testResponse',
          id: message.id,
          result: { version: 1 },
        }))
      }
    })
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    await expect(server.request('hello')).resolves.toEqual({ version: 1 })
  })

  it('request sends type, id, method and params', async () => {
    const client = await connectClient()
    const received = new Promise<any>(resolve => client.once('message', raw => resolve(parse(raw))))
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    const pending = server.request('openTab', { url: 'https://example.com', service: 'Example' }, 1000)
    const message = await received
    expect(message).toEqual({
      type: 'test',
      id: expect.any(Number),
      method: 'openTab',
      params: { url: 'https://example.com', service: 'Example' },
    })

    client.send(JSON.stringify({ type: 'testResponse', id: message.id, result: {} }))
    await pending
  })

  it('request rejects with testResponse error', async () => {
    const client = await connectClient()
    client.on('message', (raw) => {
      const message = parse(raw)
      if (message.type === 'test')
        client.send(JSON.stringify({ type: 'testResponse', id: message.id, error: 'Tab closed' }))
    })
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    await expect(server.request('evaluate')).rejects.toThrow('Tab closed')
  })

  it('request rejects when no extension is connected', async () => {
    expect(server.isConnected).toBe(false)
    await expect(server.request('hello')).rejects.toThrow('Extension not connected')
  })

  it('request refuses to pick a browser when more than one is connected', async () => {
    const first = await connectClient()
    const second = await connectClient()
    const received: unknown[] = []
    first.on('message', raw => received.push(parse(raw)))
    second.on('message', raw => received.push(parse(raw)))
    await vi.waitFor(() => expect(server.isConnected).toBe(true))
    await vi.waitFor(() => expect([...server.server.clients].length).toBe(2))

    await expect(server.request('hello', {}, 20)).rejects.toThrow(MULTIPLE_BROWSERS)
    expect(received).toEqual([])
  })

  it('pending requests reject as soon as the extension disconnects', async () => {
    const client = await connectClient()
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    const pending = server.request('evaluate', {}, 30_000)
    const rejection = expect(pending).rejects.toThrow('Extension disconnected')
    client.terminate()

    await rejection
  })

  it('tells message listeners once the last extension disconnects', async () => {
    const received: unknown[] = []
    server.onMessage(message => received.push(message))
    const client = await connectClient()
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    client.terminate()

    await vi.waitFor(() => expect(received).toEqual([
      { type: 'disconnected' },
    ]))
  })

  it('send recovers after a run without a dist folder', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'pmd-ws-'))
    await server.close()
    server = new WebSocketServer(cwd)
    const client = await connectClient()
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    await server.send()

    await mkdir(join(cwd, 'dist'))
    await writeFile(join(cwd, 'dist', 'metadata.json'), '{}')
    const received = new Promise<any>(resolve => client.once('message', raw => resolve(parse(raw))))
    client.on('message', () => client.send('received'))
    await server.send()

    expect((await received).type).toBe('localPresence')
  })

  it('request times out', async () => {
    await connectClient()
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    await expect(server.request('hello', {}, 20)).rejects.toThrow('Timed out waiting for the extension (hello)')
  })

  it('onMessage hears every other message, and a throwing listener changes nothing', async () => {
    const client = await connectClient()
    await vi.waitFor(() => expect(server.isConnected).toBe(true))
    const heard: unknown[] = []
    server.onMessage(() => {
      throw new Error('listener')
    })
    const unsubscribe = server.onMessage(message => heard.push(message))

    client.send('received')
    client.send(JSON.stringify({
      type: 'syncScriptLog',
      service: 'YouTube',
      tabId: 1,
      level: 'log',
      args: ['hi'],
    }))
    await vi.waitFor(() => expect(heard).toHaveLength(1))
    unsubscribe()
    client.send(JSON.stringify({ type: 'syncScriptReport', kind: 'status' }))
    await new Promise(resolve => setTimeout(resolve, 20))

    expect(heard).toEqual([
      {
        type: 'syncScriptLog',
        service: 'YouTube',
        tabId: 1,
        level: 'log',
        args: ['hi'],
      },
    ])
    expect(server.isConnected).toBe(true)
  })

  it('broadcast sends a message to every connected browser', async () => {
    const first = await connectClient()
    const second = await connectClient()
    await vi.waitFor(() => expect([...server.server.clients].length).toBe(2))
    const received = [first, second].map(client => new Promise(resolve => client.once('message', raw => resolve(parse(raw)))))

    server.broadcast({ type: 'syncScriptSolo', command: 'follower' })

    expect(await Promise.all(received)).toEqual([
      { type: 'syncScriptSolo', command: 'follower' },
      { type: 'syncScriptSolo', command: 'follower' },
    ])
  })

  it('onTestEvent receives events and can unsubscribe', async () => {
    const client = await connectClient()
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    const first = vi.fn()
    const second = vi.fn()
    const unsubscribe = server.onTestEvent(first)
    server.onTestEvent(second)

    const firstEvent: TestEvent = {
      tabId: 1,
      kind: 'setActivity',
      data: { details: 'Browsing' },
    }
    client.send(JSON.stringify({ type: 'testEvent', ...firstEvent }))
    await vi.waitFor(() => expect(second).toHaveBeenCalledTimes(1))
    expect(first).toHaveBeenCalledWith(firstEvent)

    unsubscribe()
    client.send(JSON.stringify({ type: 'testEvent', tabId: 1, kind: 'clearActivity' }))
    client.send(JSON.stringify({
      type: 'testEvent',
      tabId: 2,
      kind: 'error',
      error: 'bad url',
    }))
    await vi.waitFor(() => expect(second).toHaveBeenCalledTimes(3))

    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenLastCalledWith({ tabId: 2, kind: 'error', error: 'bad url' })
  })

  it('a malformed frame from a local client does not crash the server', async () => {
    await new Promise<void>((resolve, reject) => {
      const raw = net.connect(3021, 'localhost', () => {
        raw.write('GET / HTTP/1.1\r\nHost: localhost:3021\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n')
      })
      raw.once('data', () => {
        // Masked text frame with RSV2 set, which ws rejects. Without a socket error listener this crashes the process.
        raw.write(Buffer.from([0xA1, 0x81, 0, 0, 0, 0, 0x78]))
        setTimeout(() => {
          raw.destroy()
          resolve()
        }, 50)
      })
      raw.on('error', reject)
    })

    const client = await connectClient()
    expect(client.readyState).toBe(WebSocket.OPEN)
  })

  it('ignores non-JSON messages', async () => {
    const client = await connectClient()
    client.on('message', (raw) => {
      const message = parse(raw)
      if (message.type === 'test') {
        client.send('received')
        client.send('not json {')
        client.send(JSON.stringify({ type: 'testResponse', id: message.id, result: 'ok' }))
      }
    })
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    await expect(server.request('hello')).resolves.toBe('ok')
  })

  it('request resolves when the response error is not a string', async () => {
    const client = await connectClient()
    client.on('message', (raw) => {
      const message = parse(raw)
      if (message.type === 'test') {
        client.send(JSON.stringify({
          type: 'testResponse',
          id: message.id,
          error: null,
          result: 'ok',
        }))
      }
    })
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    await expect(server.request('hello')).resolves.toBe('ok')
  })

  it('a throwing test event listener does not stop the others or later messages', async () => {
    const client = await connectClient()
    client.on('message', (raw) => {
      const message = parse(raw)
      if (message.type === 'test')
        client.send(JSON.stringify({ type: 'testResponse', id: message.id, result: 'ok' }))
    })
    await vi.waitFor(() => expect(server.isConnected).toBe(true))

    const second = vi.fn()
    server.onTestEvent(() => {
      throw new Error('listener failed')
    })
    server.onTestEvent(second)

    const event: TestEvent = { tabId: 1, kind: 'clearActivity' }
    client.send(JSON.stringify({ type: 'testEvent', ...event }))
    await vi.waitFor(() => expect(second).toHaveBeenCalledWith(event))

    await expect(server.request('hello')).resolves.toBe('ok')
  })
})
