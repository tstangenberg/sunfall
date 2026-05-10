import type { Socket, Server as SocketIOServer } from 'socket.io'
import type { LobbyManager } from './lobby/LobbyManager.js'
import { registerLobbyHandlers } from './lobby/lobbyHandlers.js'

export function registerConnectionHandlers(
  socket: Socket,
  io: SocketIOServer,
  lobby: LobbyManager
): void {
  socket.on('ping', () => {
    socket.emit('pong', 'pong')
  })

  registerLobbyHandlers(socket, io, lobby)
}
