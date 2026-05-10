import type { Socket, Server as SocketIOServer } from 'socket.io'
import type { LobbyManager } from './LobbyManager.js'
import type { GameManager } from '../game/GameManager.js'
import type { RoomMode, RoomVisibility } from './Room.js'

export function registerLobbyHandlers(
  socket: Socket,
  io: SocketIOServer,
  lobby: LobbyManager,
  gameManager: GameManager
): void {
  socket.on('create_room', (data: { mode: RoomMode; visibility: RoomVisibility; maxPlayers: number }) => {
    const room = lobby.createRoom(socket.id, data)
    socket.join(room.code)
    socket.emit('room_created', room)
  })

  socket.on('join_room', (data: { code: string }) => {
    const room = lobby.joinRoom(data.code, socket.id)
    if (!room) { socket.emit('room_error', { message: 'Room not found or full' }); return }
    socket.join(room.code)
    socket.emit('room_joined', room)
    socket.to(room.code).emit('room_updated', room)
  })

  socket.on('quick_join', () => {
    const available = lobby.getAvailablePublicRoom()
    if (!available) { socket.emit('no_rooms_available'); return }
    const room = lobby.joinRoom(available.code, socket.id)
    if (!room) { socket.emit('no_rooms_available'); return }
    socket.join(room.code)
    socket.emit('room_joined', room)
    socket.to(room.code).emit('room_updated', room)
  })

  socket.on('list_rooms', () => {
    socket.emit('rooms_list', lobby.listPublicRooms())
  })

  socket.on('toggle_ready', (data: { code: string }) => {
    const room = lobby.toggleReady(data.code, socket.id)
    if (room) io.to(room.code).emit('room_updated', room)
  })

  socket.on('assign_team', (data: { code: string; targetId: string; team: number }) => {
    const room = lobby.assignTeam(data.code, socket.id, data.targetId, data.team)
    if (!room) { socket.emit('room_error', { message: 'Cannot assign team' }); return }
    io.to(room.code).emit('room_updated', room)
  })

  socket.on('start_game', (data: { code: string }) => {
    const room = lobby.startRoom(data.code, socket.id)
    if (!room) { socket.emit('room_error', { message: 'Cannot start game' }); return }
    io.to(room.code).emit('game_started', room)
    gameManager.startGame(room, io)
  })

  socket.on('leave_room', (data: { code: string }) => {
    const updated = lobby.leaveRoom(data.code, socket.id)
    socket.leave(data.code)
    if (updated) io.to(data.code).emit('room_updated', updated)
  })

  socket.on('disconnect', () => {
    for (const { code, room } of lobby.removePlayer(socket.id)) {
      if (room) io.to(code).emit('room_updated', room)
    }
  })
}
