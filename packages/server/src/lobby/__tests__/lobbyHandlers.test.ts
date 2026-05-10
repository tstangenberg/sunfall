import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AddressInfo } from 'net'
import { io as ioc, Socket } from 'socket.io-client'
import { createServer } from '../../server.js'

describe('lobbyHandlers', () => {
  let server: ReturnType<typeof createServer>
  let port: number

  beforeEach(async () => {
    server = createServer()
    await new Promise<void>(resolve => server.httpServer.listen(0, resolve))
    port = (server.httpServer.address() as AddressInfo).port
  })

  afterEach(async () => {
    await new Promise<void>(resolve => server.httpServer.close(() => resolve()))
    server.io.close()
  })

  function connect(): Promise<Socket> {
    return new Promise(resolve => {
      const client = ioc(`http://localhost:${port}`)
      client.on('connect', () => resolve(client))
    })
  }

  it('create_room responds with room_created including a valid code', async () => {
    const client = await connect()
    const room = await new Promise<any>(resolve => {
      client.on('room_created', resolve)
      client.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })
    expect(room.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
    expect(room.players).toHaveLength(1)
    client.disconnect()
  })

  it('join_room with valid code responds with room_joined and broadcasts room_updated', async () => {
    const creator = await connect()
    const joiner = await connect()

    const created = await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })

    const [joined] = await Promise.all([
      new Promise<any>(resolve => joiner.on('room_joined', resolve)),
      new Promise<any>(resolve => creator.on('room_updated', resolve)),
      Promise.resolve(joiner.emit('join_room', { code: created.code })),
    ])

    expect(joined.players).toHaveLength(2)
    creator.disconnect()
    joiner.disconnect()
  })

  it('join_room with invalid code responds with room_error', async () => {
    const client = await connect()
    const error = await new Promise<any>(resolve => {
      client.on('room_error', resolve)
      client.emit('join_room', { code: 'XXXX-XXXX' })
    })
    expect(error.message).toBeDefined()
    client.disconnect()
  })

  it('list_rooms responds with rooms_list containing public rooms', async () => {
    const creator = await connect()
    await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })

    const lister = await connect()
    const rooms = await new Promise<any[]>(resolve => {
      lister.on('rooms_list', resolve)
      lister.emit('list_rooms')
    })
    expect(rooms.length).toBeGreaterThanOrEqual(1)
    creator.disconnect()
    lister.disconnect()
  })

  it('quick_join joins an existing public room', async () => {
    const creator = await connect()
    await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })

    const joiner = await connect()
    const result = await new Promise<any>(resolve => {
      joiner.on('room_joined', resolve)
      joiner.emit('quick_join')
    })
    expect(result.players).toHaveLength(2)
    creator.disconnect()
    joiner.disconnect()
  })

  it('quick_join emits no_rooms_available when no public rooms exist', async () => {
    const client = await connect()
    const received = await new Promise<boolean>(resolve => {
      client.on('no_rooms_available', () => resolve(true))
      client.emit('quick_join')
    })
    expect(received).toBe(true)
    client.disconnect()
  })

  it('toggle_ready broadcasts room_updated with updated ready state', async () => {
    const creator = await connect()
    const joiner = await connect()

    const created = await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })
    await new Promise<any>(resolve => {
      joiner.on('room_joined', resolve)
      joiner.emit('join_room', { code: created.code })
    })

    // Clear the room_updated listener from the join broadcast
    creator.removeAllListeners('room_updated')

    const updated = await new Promise<any>(resolve => {
      creator.on('room_updated', resolve)
      creator.emit('toggle_ready', { code: created.code })
    })
    expect(updated.players.find((p: any) => p.id === creator.id)?.ready).toBe(true)
    creator.disconnect()
    joiner.disconnect()
  })

  it('start_game as creator broadcasts game_started', async () => {
    const creator = await connect()
    const player2 = await connect()

    const created = await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })
    await new Promise<any>(resolve => {
      player2.on('room_joined', resolve)
      player2.emit('join_room', { code: created.code })
    })

    const started = await new Promise<any>(resolve => {
      creator.on('game_started', resolve)
      creator.emit('start_game', { code: created.code })
    })
    expect(started.started).toBe(true)
    creator.disconnect()
    player2.disconnect()
  })

  it('start_game as non-creator responds with room_error', async () => {
    const creator = await connect()
    const player2 = await connect()

    const created = await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })
    await new Promise<any>(resolve => {
      player2.on('room_joined', resolve)
      player2.emit('join_room', { code: created.code })
    })

    const error = await new Promise<any>(resolve => {
      player2.on('room_error', resolve)
      player2.emit('start_game', { code: created.code })
    })
    expect(error.message).toBeDefined()
    creator.disconnect()
    player2.disconnect()
  })
})
