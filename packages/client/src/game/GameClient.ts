import type { SocketClient } from '../network/SocketClient'
import type { GameRoomState } from './types'

export class GameClient {
  constructor(private socket: SocketClient) {}

  sendShip(roomCode: string): void {
    this.socket.emit('send_ship', { roomCode })
  }

  onGameState(cb: (state: GameRoomState) => void): void {
    this.socket.on('game_state', cb)
  }
}
