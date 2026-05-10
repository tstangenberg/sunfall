import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockSocket = {
  connected: false,
  id: 'test-socket-id',
  once: vi.fn(),
  on: vi.fn(),
  emit: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
}

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => mockSocket),
}))

beforeEach(() => {
  vi.clearAllMocks()
  mockSocket.connected = false
  mockSocket.once.mockImplementation((event: string, cb: () => void) => {
    if (event === 'connect') cb()
  })
})

describe('SocketClient', () => {
  it('resolves connect() once the socket connects', async () => {
    const { SocketClient } = await import('../SocketClient')
    const client = new SocketClient('http://localhost:3001')
    await expect(client.connect()).resolves.toBeUndefined()
    expect(mockSocket.connect).toHaveBeenCalled()
  })

  it('forwards emit to the underlying socket', async () => {
    const { SocketClient } = await import('../SocketClient')
    const client = new SocketClient('http://localhost:3001')
    client.emit('ping')
    expect(mockSocket.emit).toHaveBeenCalledWith('ping', undefined)
  })

  it('registers event listeners via on()', async () => {
    const { SocketClient } = await import('../SocketClient')
    const client = new SocketClient('http://localhost:3001')
    const handler = vi.fn()
    client.on('pong', handler)
    expect(mockSocket.on).toHaveBeenCalledWith('pong', handler)
  })

  it('disconnects the underlying socket', async () => {
    const { SocketClient } = await import('../SocketClient')
    const client = new SocketClient('http://localhost:3001')
    client.disconnect()
    expect(mockSocket.disconnect).toHaveBeenCalled()
  })

  it('exposes the socket id', async () => {
    const { SocketClient } = await import('../SocketClient')
    const client = new SocketClient('http://localhost:3001')
    expect(client.id).toBe('test-socket-id')
  })
})
