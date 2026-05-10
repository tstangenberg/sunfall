import type { Socket } from 'socket.io'

export function registerConnectionHandlers(socket: Socket): void {
  socket.on('ping', () => {
    socket.emit('pong', 'pong')
  })
}
