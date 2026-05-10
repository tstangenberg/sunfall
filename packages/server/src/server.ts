import { createServer as createHttpServer } from 'http'
import { Server as SocketIOServer } from 'socket.io'
import { registerConnectionHandlers } from './connection.js'
import { LobbyManager } from './lobby/LobbyManager.js'

export function createServer() {
  const httpServer = createHttpServer()
  const io = new SocketIOServer(httpServer, { cors: { origin: '*' } })
  const lobby = new LobbyManager()

  io.on('connection', socket => {
    registerConnectionHandlers(socket, io, lobby)
  })

  return {
    io,
    httpServer,
    lobby,
    close(): void {
      io.close()
      httpServer.close()
    },
  }
}
