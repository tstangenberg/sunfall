import { describe, it, expect, vi } from 'vitest'
import { GameClient } from '../GameClient'
import type { SocketClient } from '../../network/SocketClient'

function makeSocket(): SocketClient {
  return { emit: vi.fn(), on: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), connected: false, id: 'test-id' } as unknown as SocketClient
}

describe('GameClient', () => {
  it('sendShip emits send_ship with roomCode', () => {
    const socket = makeSocket()
    new GameClient(socket).sendShip('ABCD-1234')
    expect(socket.emit).toHaveBeenCalledWith('send_ship', { roomCode: 'ABCD-1234' })
  })

  it('onGameState registers game_state listener', () => {
    const socket = makeSocket()
    const cb = vi.fn()
    new GameClient(socket).onGameState(cb)
    expect(socket.on).toHaveBeenCalledWith('game_state', cb)
  })
})
