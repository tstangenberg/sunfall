import type { Room, Player, RoomMode, RoomVisibility } from './Room.js'

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateCode(): string {
  const part = () =>
    Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('')
  return `${part()}-${part()}`
}

export class LobbyManager {
  private rooms = new Map<string, Room>()

  createRoom(
    creatorId: string,
    options: { mode: RoomMode; visibility: RoomVisibility; maxPlayers: number }
  ): Room {
    let code: string
    do { code = generateCode() } while (this.rooms.has(code))

    const creator: Player = { id: creatorId, name: 'Player 1', ready: false, team: 0 }
    const room: Room = { code, creatorId, ...options, players: [creator], started: false }
    this.rooms.set(code, room)
    return room
  }

  getRoom(code: string): Room | undefined {
    return this.rooms.get(code)
  }

  joinRoom(code: string, socketId: string): Room | null {
    const room = this.rooms.get(code)
    if (!room || room.started || room.players.length >= room.maxPlayers) return null
    if (room.players.some(p => p.id === socketId)) return room

    const player: Player = {
      id: socketId,
      name: `Player ${room.players.length + 1}`,
      ready: false,
      team: 0,
    }
    room.players.push(player)
    return room
  }

  leaveRoom(code: string, socketId: string): Room | null {
    const room = this.rooms.get(code)
    if (!room) return null

    room.players = room.players.filter(p => p.id !== socketId)
    if (room.players.length === 0) { this.rooms.delete(code); return null }
    if (room.creatorId === socketId) room.creatorId = room.players[0].id
    return room
  }

  toggleReady(code: string, socketId: string): Room | null {
    const room = this.rooms.get(code)
    if (!room) return null
    const player = room.players.find(p => p.id === socketId)
    if (!player) return null
    player.ready = !player.ready
    return room
  }

  assignTeam(code: string, requesterId: string, targetId: string, team: number): Room | null {
    const room = this.rooms.get(code)
    if (!room || room.creatorId !== requesterId) return null
    const player = room.players.find(p => p.id === targetId)
    if (!player) return null
    player.team = team
    return room
  }

  startRoom(code: string, requesterId: string): Room | null {
    const room = this.rooms.get(code)
    if (!room || room.creatorId !== requesterId || room.players.length < 2) return null
    room.started = true
    return room
  }

  listPublicRooms(): Room[] {
    return Array.from(this.rooms.values()).filter(r => r.visibility === 'public' && !r.started)
  }

  getAvailablePublicRoom(): Room | null {
    return this.listPublicRooms().find(r => r.players.length < r.maxPlayers) ?? null
  }

  removePlayer(socketId: string): Array<{ code: string; room: Room | null }> {
    const affected: Array<{ code: string; room: Room | null }> = []
    for (const [code, room] of this.rooms.entries()) {
      if (room.players.some(p => p.id === socketId)) {
        affected.push({ code, room: this.leaveRoom(code, socketId) })
      }
    }
    return affected
  }
}
