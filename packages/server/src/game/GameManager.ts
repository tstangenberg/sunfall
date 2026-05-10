import type { Server as SocketIOServer } from 'socket.io'
import type { Room } from '../lobby/Room.js'
import { GameRoom } from './GameRoom.js'

const TICK_MS = 50  // 20Hz

export class GameManager {
  private games = new Map<string, { room: GameRoom; interval: ReturnType<typeof setInterval> }>()

  startGame(lobbyRoom: Room, io: SocketIOServer): void {
    const gameRoom = new GameRoom(lobbyRoom)
    const interval = setInterval(() => {
      gameRoom.tick()
      const state = gameRoom.getState()
      io.to(lobbyRoom.code).emit('game_state', state)
      if (state.phase === 'over') this.stopGame(lobbyRoom.code)
    }, TICK_MS)
    this.games.set(lobbyRoom.code, { room: gameRoom, interval })
  }

  getGame(code: string): GameRoom | undefined {
    return this.games.get(code)?.room
  }

  stopGame(code: string): void {
    const entry = this.games.get(code)
    if (entry) {
      clearInterval(entry.interval)
      this.games.delete(code)
    }
  }
}
