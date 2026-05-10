import { createServer as createHttpServer } from 'http'
import { Server as SocketIOServer } from 'socket.io'
import { registerConnectionHandlers } from './connection.js'

export function createServer() {
  const httpServer = createHttpServer()
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*' },
  })

  io.on('connection', socket => {
    registerConnectionHandlers(socket)
  })

  return {
    io,
    httpServer,
    close(): void {
      io.close()
      httpServer.close()
    },
  }
}
