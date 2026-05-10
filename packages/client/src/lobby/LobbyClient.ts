import type { SocketClient } from '../network/SocketClient'
import type { Room, RoomMode, RoomVisibility } from './types'

export interface CreateRoomOptions {
  mode: RoomMode
  visibility: RoomVisibility
  maxPlayers: number
}

export class LobbyClient {
  constructor(private socket: SocketClient) {}

  createRoom(options: CreateRoomOptions): void { this.socket.emit('create_room', options) }
  joinRoom(code: string): void { this.socket.emit('join_room', { code }) }
  quickJoin(): void { this.socket.emit('quick_join') }
  listRooms(): void { this.socket.emit('list_rooms') }
  toggleReady(code: string): void { this.socket.emit('toggle_ready', { code }) }
  assignTeam(code: string, targetId: string, team: number): void { this.socket.emit('assign_team', { code, targetId, team }) }
  startGame(code: string): void { this.socket.emit('start_game', { code }) }
  leaveRoom(code: string): void { this.socket.emit('leave_room', { code }) }

  onRoomCreated(cb: (room: Room) => void): void { this.socket.on('room_created', cb) }
  onRoomJoined(cb: (room: Room) => void): void { this.socket.on('room_joined', cb) }
  onRoomUpdated(cb: (room: Room) => void): void { this.socket.on('room_updated', cb) }
  onRoomError(cb: (error: { message: string }) => void): void { this.socket.on('room_error', cb) }
  onRoomsList(cb: (rooms: Room[]) => void): void { this.socket.on('rooms_list', cb) }
  onNoRoomsAvailable(cb: () => void): void { this.socket.on('no_rooms_available', cb) }
  onGameStarted(cb: (room: Room) => void): void { this.socket.on('game_started', cb) }
}
