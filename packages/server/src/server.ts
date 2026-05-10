import { createServer as createHttpServer } from 'http'
import { Server as SocketIOServer } from 'socket.io'
import { registerConnectionHandlers } from './connection.js'
import { LobbyManager } from './lobby/LobbyManager.js'
import { GameManager } from './game/GameManager.js'

export function createServer() {
  const httpServer = createHttpServer()
  const io = new SocketIOServer(httpServer, { cors: { origin: '*' } })
  const lobby = new LobbyManager()
  const gameManager = new GameManager()

  io.on('connection', socket => {
    registerConnectionHandlers(socket, io, lobby, gameManager)
  })

  return {
    io,
    httpServer,
    lobby,
    gameManager,
    close(): void {
      io.close()
      httpServer.close()
    },
  }
}
