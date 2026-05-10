import { describe, it, expect, beforeEach } from 'vitest'
import { LobbyManager } from '../LobbyManager.js'

describe('LobbyManager', () => {
  let lobby: LobbyManager

  beforeEach(() => {
    lobby = new LobbyManager()
  })

  describe('createRoom', () => {
    it('returns a room with a code matching XXXX-XXXX pattern', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      expect(room.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
    })

    it('sets the creator as the sole initial player', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      expect(room.players).toHaveLength(1)
      expect(room.players[0].id).toBe('s1')
      expect(room.creatorId).toBe('s1')
    })

    it('generates unique codes across multiple rooms', () => {
      const codes = new Set(
        Array.from({ length: 20 }, (_, i) =>
          lobby.createRoom(`s${i}`, { mode: 'ffa', visibility: 'public', maxPlayers: 8 }).code
        )
      )
      expect(codes.size).toBe(20)
    })
  })

  describe('joinRoom', () => {
    it('adds a second player to an existing room', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      const updated = lobby.joinRoom(room.code, 's2')
      expect(updated?.players).toHaveLength(2)
      expect(updated?.players[1].id).toBe('s2')
    })

    it('returns null for a non-existent code', () => {
      expect(lobby.joinRoom('XXXX-XXXX', 's1')).toBeNull()
    })

    it('returns null when room is full', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 2 })
      lobby.joinRoom(room.code, 's2')
      expect(lobby.joinRoom(room.code, 's3')).toBeNull()
    })

    it('returns null for a started room', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      lobby.joinRoom(room.code, 's2')
      lobby.startRoom(room.code, 's1')
      expect(lobby.joinRoom(room.code, 's3')).toBeNull()
    })

    it('returns the room unchanged if player is already in it', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      const result = lobby.joinRoom(room.code, 's1')
      expect(result?.players).toHaveLength(1)
    })
  })

  describe('leaveRoom', () => {
    it('removes a non-creator player', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      lobby.joinRoom(room.code, 's2')
      const updated = lobby.leaveRoom(room.code, 's2')
      expect(updated?.players).toHaveLength(1)
    })

    it('returns null and deletes room when last player leaves', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      expect(lobby.leaveRoom(room.code, 's1')).toBeNull()
      expect(lobby.getRoom(room.code)).toBeUndefined()
    })

    it('transfers creator to next player when creator leaves', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      lobby.joinRoom(room.code, 's2')
      const updated = lobby.leaveRoom(room.code, 's1')
      expect(updated?.creatorId).toBe('s2')
    })
  })

  describe('toggleReady', () => {
    it('toggles player ready to false then back to true', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      expect(lobby.toggleReady(room.code, 's1')?.players[0].ready).toBe(false)
      expect(lobby.toggleReady(room.code, 's1')?.players[0].ready).toBe(true)
    })

    it('returns null for a non-existent room', () => {
      expect(lobby.toggleReady('XXXX-XXXX', 's1')).toBeNull()
    })
  })

  describe('assignTeam', () => {
    it('allows creator to change a player team', () => {
      const room = lobby.createRoom('s1', { mode: 'teams', visibility: 'public', maxPlayers: 8 })
      lobby.joinRoom(room.code, 's2')
      const updated = lobby.assignTeam(room.code, 's1', 's2', 1)
      expect(updated?.players.find(p => p.id === 's2')?.team).toBe(1)
    })

    it('returns null when non-creator tries to assign', () => {
      const room = lobby.createRoom('s1', { mode: 'teams', visibility: 'public', maxPlayers: 8 })
      lobby.joinRoom(room.code, 's2')
      expect(lobby.assignTeam(room.code, 's2', 's1', 1)).toBeNull()
    })
  })

  describe('startRoom', () => {
    it('allows creator to start with 2+ players and marks started', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      lobby.joinRoom(room.code, 's2')
      expect(lobby.startRoom(room.code, 's1')?.started).toBe(true)
    })

    it('returns null when non-creator tries to start', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      lobby.joinRoom(room.code, 's2')
      expect(lobby.startRoom(room.code, 's2')).toBeNull()
    })

    it('returns null with fewer than 2 players', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      expect(lobby.startRoom(room.code, 's1')).toBeNull()
    })
  })

  describe('listPublicRooms', () => {
    it('returns only public non-started rooms', () => {
      const pub = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      lobby.createRoom('s2', { mode: 'ffa', visibility: 'private', maxPlayers: 8 })
      lobby.joinRoom(pub.code, 's3')
      lobby.startRoom(pub.code, 's1')
      const pub2 = lobby.createRoom('s4', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      const rooms = lobby.listPublicRooms()
      expect(rooms).toHaveLength(1)
      expect(rooms[0].code).toBe(pub2.code)
    })
  })

  describe('getAvailablePublicRoom', () => {
    it('returns a joinable public room', () => {
      lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      expect(lobby.getAvailablePublicRoom()).not.toBeNull()
    })

    it('returns null when no public rooms exist', () => {
      lobby.createRoom('s1', { mode: 'ffa', visibility: 'private', maxPlayers: 8 })
      expect(lobby.getAvailablePublicRoom()).toBeNull()
    })
  })

  describe('removePlayer', () => {
    it('removes player from their room on disconnect', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      lobby.joinRoom(room.code, 's2')
      lobby.removePlayer('s2')
      expect(lobby.getRoom(room.code)?.players).toHaveLength(1)
    })
  })
})
