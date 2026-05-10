// packages/server/src/__tests__/connection.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AddressInfo } from 'net'
import { io as ioc, Socket } from 'socket.io-client'
import { createServer } from '../server.js'

describe('connection', () => {
  let server: ReturnType<typeof createServer>
  let port: number

  beforeEach(async () => {
    server = createServer()
    await new Promise<void>(resolve => {
      server.httpServer.listen(0, resolve)
    })
    port = (server.httpServer.address() as AddressInfo).port
  })

  afterEach(async () => {
    await new Promise<void>(resolve => server.httpServer.close(() => resolve()))
    server.io.close()
  })

  it('accepts a client connection', async () => {
    const client: Socket = ioc(`http://localhost:${port}`)
    await new Promise<void>(resolve => client.on('connect', resolve))
    expect(client.connected).toBe(true)
    client.disconnect()
  })

  it('responds to ping with pong', async () => {
    const client: Socket = ioc(`http://localhost:${port}`)
    await new Promise<void>(resolve => client.on('connect', resolve))

    const response = await new Promise<string>(resolve => {
      client.on('pong', (msg: string) => resolve(msg))
      client.emit('ping')
    })

    expect(response).toBe('pong')
    client.disconnect()
  })
})
