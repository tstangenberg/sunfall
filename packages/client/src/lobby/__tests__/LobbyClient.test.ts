import { describe, it, expect, vi } from 'vitest'
import { LobbyClient } from '../LobbyClient'
import type { SocketClient } from '../../network/SocketClient'

function makeSocket(): SocketClient {
  return { emit: vi.fn(), on: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), connected: false, id: 'test-id' } as unknown as SocketClient
}

describe('LobbyClient', () => {
  it('createRoom emits create_room with options', () => {
    const socket = makeSocket()
    new LobbyClient(socket).createRoom({ mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    expect(socket.emit).toHaveBeenCalledWith('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
  })

  it('joinRoom emits join_room with code', () => {
    const socket = makeSocket()
    new LobbyClient(socket).joinRoom('ABCD-1234')
    expect(socket.emit).toHaveBeenCalledWith('join_room', { code: 'ABCD-1234' })
  })

  it('quickJoin emits quick_join', () => {
    const socket = makeSocket()
    new LobbyClient(socket).quickJoin()
    expect(socket.emit).toHaveBeenCalledWith('quick_join')
  })

  it('toggleReady emits toggle_ready with code', () => {
    const socket = makeSocket()
    new LobbyClient(socket).toggleReady('ABCD-1234')
    expect(socket.emit).toHaveBeenCalledWith('toggle_ready', { code: 'ABCD-1234' })
  })

  it('startGame emits start_game with code', () => {
    const socket = makeSocket()
    new LobbyClient(socket).startGame('ABCD-1234')
    expect(socket.emit).toHaveBeenCalledWith('start_game', { code: 'ABCD-1234' })
  })

  it('leaveRoom emits leave_room with code', () => {
    const socket = makeSocket()
    new LobbyClient(socket).leaveRoom('ABCD-1234')
    expect(socket.emit).toHaveBeenCalledWith('leave_room', { code: 'ABCD-1234' })
  })

  it('onRoomCreated registers room_created listener', () => {
    const socket = makeSocket()
    const cb = vi.fn()
    new LobbyClient(socket).onRoomCreated(cb)
    expect(socket.on).toHaveBeenCalledWith('room_created', cb)
  })

  it('onGameStarted registers game_started listener', () => {
    const socket = makeSocket()
    const cb = vi.fn()
    new LobbyClient(socket).onGameStarted(cb)
    expect(socket.on).toHaveBeenCalledWith('game_started', cb)
  })
})
