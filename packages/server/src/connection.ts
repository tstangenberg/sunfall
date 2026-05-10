import type { Socket, Server as SocketIOServer } from 'socket.io'
import type { LobbyManager } from './lobby/LobbyManager.js'
import type { GameManager } from './game/GameManager.js'
import { registerLobbyHandlers } from './lobby/lobbyHandlers.js'
import { registerGameHandlers } from './game/gameHandlers.js'

export function registerConnectionHandlers(
  socket: Socket,
  io: SocketIOServer,
  lobby: LobbyManager,
  gameManager: GameManager
): void {
  socket.on('ping', () => {
    socket.emit('pong', 'pong')
  })

  registerLobbyHandlers(socket, io, lobby, gameManager)
  registerGameHandlers(socket, gameManager)
}
