import type { Socket } from 'socket.io'
import type { GameManager } from './GameManager.js'

export function registerGameHandlers(socket: Socket, gameManager: GameManager): void {
  socket.on('send_ship', (data: { roomCode: string }) => {
    const game = gameManager.getGame(data.roomCode)
    if (game) game.sendShip(socket.id)
  })
}
