# Sunfall Phase 2: Lobby Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a full lobby system — players can create private/public rooms, join by code or quick-join, see the player list, toggle ready, and start the game.

**Architecture:** Server gets a `LobbyManager` singleton (created inside `createServer()`) and a `lobbyHandlers` module that registers Socket.io events on each connection. Client gets a `LobbyClient` wrapper over `SocketClient`, a `MainMenuScene` (create/join/browse), and a `LobbyScene` (player list, ready, start). `BootScene` transitions to `MainMenuScene` after connecting rather than just showing "Connected!".

**Tech Stack:** Same as Phase 1 — Socket.io 4, Phaser 3, TypeScript, Vitest.

---

## File Structure

```
packages/server/src/
  lobby/
    Room.ts                          # Room + Player interfaces and type aliases
    LobbyManager.ts                  # manages Map<code, Room> — all room operations
    lobbyHandlers.ts                 # registers Socket.io events per connection
    __tests__/
      LobbyManager.test.ts           # unit tests (no network)
      lobbyHandlers.test.ts          # integration tests (real Socket.io server)
  connection.ts                      # MODIFY — add io + lobby params, call lobbyHandlers
  server.ts                          # MODIFY — create LobbyManager, pass to handlers, expose on return

packages/client/src/
  lobby/
    types.ts                         # Room + Player interfaces (mirrors server Room.ts)
    LobbyClient.ts                   # typed emit/on wrappers for lobby Socket.io events
    __tests__/
      LobbyClient.test.ts            # unit tests (mock SocketClient)
  network/
    SocketClient.ts                  # MODIFY — add id getter
    __tests__/
      SocketClient.test.ts           # MODIFY — add id to mock + one test
  scenes/
    BootScene.ts                     # MODIFY — transition to MainMenuScene after connect
    MainMenuScene.ts                 # main menu UI: create, quick join, join by code, browse
    LobbyScene.ts                    # lobby UI: player list, ready toggle, start button
  main.ts                            # MODIFY — register MainMenuScene + LobbyScene
```

---

## Task 1: Server Room Types

**Files:**
- Create: `packages/server/src/lobby/Room.ts`

- [ ] **Step 1: Create `packages/server/src/lobby/Room.ts`**

```typescript
export type RoomMode = 'ffa' | 'teams'
export type RoomVisibility = 'private' | 'public'

export interface Player {
  id: string
  name: string
  ready: boolean
  team: number
}

export interface Room {
  code: string
  creatorId: string
  mode: RoomMode
  visibility: RoomVisibility
  maxPlayers: number
  players: Player[]
  started: boolean
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/server/src/lobby/Room.ts
git commit -m "feat: add server Room types"
```

---

## Task 2: LobbyManager Unit Tests (Failing)

**Files:**
- Create: `packages/server/src/lobby/__tests__/LobbyManager.test.ts`

- [ ] **Step 1: Create `packages/server/src/lobby/__tests__/LobbyManager.test.ts`**

```typescript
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
    it('toggles player ready to true then back to false', () => {
      const room = lobby.createRoom('s1', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
      expect(lobby.toggleReady(room.code, 's1')?.players[0].ready).toBe(true)
      expect(lobby.toggleReady(room.code, 's1')?.players[0].ready).toBe(false)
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
```

- [ ] **Step 2: Run tests — verify they fail**

Run: `fish -c "pnpm --filter @sunfall/server test"`
Expected: FAIL — `Cannot find module '../LobbyManager.js'`

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/lobby/__tests__/LobbyManager.test.ts
git commit -m "test: add failing LobbyManager unit tests"
```

---

## Task 3: Implement LobbyManager

**Files:**
- Create: `packages/server/src/lobby/LobbyManager.ts`

- [ ] **Step 1: Create `packages/server/src/lobby/LobbyManager.ts`**

```typescript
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
```

- [ ] **Step 2: Run tests — verify they pass**

Run: `fish -c "pnpm --filter @sunfall/server test"`
Expected: PASS — all LobbyManager tests + existing connection tests pass.

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/lobby/LobbyManager.ts
git commit -m "feat: add LobbyManager"
```

---

## Task 4: Lobby Handler Integration Tests (Failing)

**Files:**
- Create: `packages/server/src/lobby/__tests__/lobbyHandlers.test.ts`

- [ ] **Step 1: Create `packages/server/src/lobby/__tests__/lobbyHandlers.test.ts`**

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AddressInfo } from 'net'
import { io as ioc, Socket } from 'socket.io-client'
import { createServer } from '../../server.js'

describe('lobbyHandlers', () => {
  let server: ReturnType<typeof createServer>
  let port: number

  beforeEach(async () => {
    server = createServer()
    await new Promise<void>(resolve => server.httpServer.listen(0, resolve))
    port = (server.httpServer.address() as AddressInfo).port
  })

  afterEach(async () => {
    await new Promise<void>(resolve => server.httpServer.close(() => resolve()))
    server.io.close()
  })

  function connect(): Promise<Socket> {
    return new Promise(resolve => {
      const client = ioc(`http://localhost:${port}`)
      client.on('connect', () => resolve(client))
    })
  }

  it('create_room responds with room_created including a valid code', async () => {
    const client = await connect()
    const room = await new Promise<any>(resolve => {
      client.on('room_created', resolve)
      client.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })
    expect(room.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
    expect(room.players).toHaveLength(1)
    client.disconnect()
  })

  it('join_room with valid code responds with room_joined and broadcasts room_updated', async () => {
    const creator = await connect()
    const joiner = await connect()

    const created = await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })

    const [joined] = await Promise.all([
      new Promise<any>(resolve => joiner.on('room_joined', resolve)),
      new Promise<any>(resolve => creator.on('room_updated', resolve)),
      Promise.resolve(joiner.emit('join_room', { code: created.code })),
    ])

    expect(joined.players).toHaveLength(2)
    creator.disconnect()
    joiner.disconnect()
  })

  it('join_room with invalid code responds with room_error', async () => {
    const client = await connect()
    const error = await new Promise<any>(resolve => {
      client.on('room_error', resolve)
      client.emit('join_room', { code: 'XXXX-XXXX' })
    })
    expect(error.message).toBeDefined()
    client.disconnect()
  })

  it('list_rooms responds with rooms_list containing public rooms', async () => {
    const creator = await connect()
    await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })

    const lister = await connect()
    const rooms = await new Promise<any[]>(resolve => {
      lister.on('rooms_list', resolve)
      lister.emit('list_rooms')
    })
    expect(rooms.length).toBeGreaterThanOrEqual(1)
    creator.disconnect()
    lister.disconnect()
  })

  it('quick_join joins an existing public room', async () => {
    const creator = await connect()
    await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })

    const joiner = await connect()
    const result = await new Promise<any>(resolve => {
      joiner.on('room_joined', resolve)
      joiner.emit('quick_join')
    })
    expect(result.players).toHaveLength(2)
    creator.disconnect()
    joiner.disconnect()
  })

  it('quick_join emits no_rooms_available when no public rooms exist', async () => {
    const client = await connect()
    const received = await new Promise<boolean>(resolve => {
      client.on('no_rooms_available', () => resolve(true))
      client.emit('quick_join')
    })
    expect(received).toBe(true)
    client.disconnect()
  })

  it('toggle_ready broadcasts room_updated with updated ready state', async () => {
    const creator = await connect()
    const joiner = await connect()

    const created = await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })
    await new Promise<any>(resolve => {
      joiner.on('room_joined', resolve)
      joiner.emit('join_room', { code: created.code })
    })

    // Clear the room_updated listener from the join broadcast
    creator.removeAllListeners('room_updated')

    const updated = await new Promise<any>(resolve => {
      creator.on('room_updated', resolve)
      creator.emit('toggle_ready', { code: created.code })
    })
    expect(updated.players.find((p: any) => p.id === creator.id)?.ready).toBe(true)
    creator.disconnect()
    joiner.disconnect()
  })

  it('start_game as creator broadcasts game_started', async () => {
    const creator = await connect()
    const player2 = await connect()

    const created = await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })
    await new Promise<any>(resolve => {
      player2.on('room_joined', resolve)
      player2.emit('join_room', { code: created.code })
    })

    const started = await new Promise<any>(resolve => {
      creator.on('game_started', resolve)
      creator.emit('start_game', { code: created.code })
    })
    expect(started.started).toBe(true)
    creator.disconnect()
    player2.disconnect()
  })

  it('start_game as non-creator responds with room_error', async () => {
    const creator = await connect()
    const player2 = await connect()

    const created = await new Promise<any>(resolve => {
      creator.on('room_created', resolve)
      creator.emit('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    })
    await new Promise<any>(resolve => {
      player2.on('room_joined', resolve)
      player2.emit('join_room', { code: created.code })
    })

    const error = await new Promise<any>(resolve => {
      player2.on('room_error', resolve)
      player2.emit('start_game', { code: created.code })
    })
    expect(error.message).toBeDefined()
    creator.disconnect()
    player2.disconnect()
  })
})
```

- [ ] **Step 2: Run tests — verify they fail**

Run: `fish -c "pnpm --filter @sunfall/server test"`
Expected: FAIL — tests in `lobbyHandlers.test.ts` fail because the server doesn't handle lobby events yet.

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/lobby/__tests__/lobbyHandlers.test.ts
git commit -m "test: add failing lobby handler integration tests"
```

---

## Task 5: Implement lobbyHandlers

**Files:**
- Create: `packages/server/src/lobby/lobbyHandlers.ts`

- [ ] **Step 1: Create `packages/server/src/lobby/lobbyHandlers.ts`**

```typescript
import type { Socket, Server as SocketIOServer } from 'socket.io'
import type { LobbyManager } from './LobbyManager.js'
import type { RoomMode, RoomVisibility } from './Room.js'

export function registerLobbyHandlers(
  socket: Socket,
  io: SocketIOServer,
  lobby: LobbyManager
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
```

- [ ] **Step 2: Run tests — verify they still fail (server not wired yet)**

Run: `fish -c "pnpm --filter @sunfall/server test"`
Expected: Still FAIL — `lobbyHandlers` exists but `createServer()` doesn't use it yet.

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/lobby/lobbyHandlers.ts
git commit -m "feat: add lobby socket event handlers"
```

---

## Task 6: Wire Lobby into Server

**Files:**
- Modify: `packages/server/src/server.ts`
- Modify: `packages/server/src/connection.ts`

- [ ] **Step 1: Replace `packages/server/src/connection.ts`**

```typescript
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
```

- [ ] **Step 2: Replace `packages/server/src/server.ts`**

```typescript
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
```

- [ ] **Step 3: Run all server tests — all must pass**

Run: `fish -c "pnpm --filter @sunfall/server test"`
Expected: PASS — all tests pass: 2 connection tests + LobbyManager unit tests + lobby handler integration tests.

- [ ] **Step 4: Commit**

```bash
git add packages/server/src/connection.ts packages/server/src/server.ts
git commit -m "feat: wire LobbyManager into server"
```

---

## Task 7: Client Lobby Types and LobbyClient

**Files:**
- Create: `packages/client/src/lobby/types.ts`
- Create: `packages/client/src/lobby/LobbyClient.ts`
- Create: `packages/client/src/lobby/__tests__/LobbyClient.test.ts`

- [ ] **Step 1: Create `packages/client/src/lobby/types.ts`**

```typescript
export type RoomMode = 'ffa' | 'teams'
export type RoomVisibility = 'private' | 'public'

export interface Player {
  id: string
  name: string
  ready: boolean
  team: number
}

export interface Room {
  code: string
  creatorId: string
  mode: RoomMode
  visibility: RoomVisibility
  maxPlayers: number
  players: Player[]
  started: boolean
}
```

- [ ] **Step 2: Write the failing test**

Create `packages/client/src/lobby/__tests__/LobbyClient.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest'
import { LobbyClient } from '../LobbyClient'
import type { SocketClient } from '../../network/SocketClient'

function makeSocket(): SocketClient {
  return { emit: vi.fn(), on: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), connected: false, id: 'test-id' } as unknown as SocketClient
}

describe('LobbyClient', () => {
  it('createRoom emits create_room with options', () => {
    const socket = makeSocket()
    new LobbyClient(socket).createRoom({ mode: 'ffa', visibility: 'public', maxPlayers: 8 })
    expect(socket.emit).toHaveBeenCalledWith('create_room', { mode: 'ffa', visibility: 'public', maxPlayers: 8 })
  })

  it('joinRoom emits join_room with code', () => {
    const socket = makeSocket()
    new LobbyClient(socket).joinRoom('ABCD-1234')
    expect(socket.emit).toHaveBeenCalledWith('join_room', { code: 'ABCD-1234' })
  })

  it('quickJoin emits quick_join', () => {
    const socket = makeSocket()
    new LobbyClient(socket).quickJoin()
    expect(socket.emit).toHaveBeenCalledWith('quick_join', undefined)
  })

  it('toggleReady emits toggle_ready with code', () => {
    const socket = makeSocket()
    new LobbyClient(socket).toggleReady('ABCD-1234')
    expect(socket.emit).toHaveBeenCalledWith('toggle_ready', { code: 'ABCD-1234' })
  })

  it('startGame emits start_game with code', () => {
    const socket = makeSocket()
    new LobbyClient(socket).startGame('ABCD-1234')
    expect(socket.emit).toHaveBeenCalledWith('start_game', { code: 'ABCD-1234' })
  })

  it('leaveRoom emits leave_room with code', () => {
    const socket = makeSocket()
    new LobbyClient(socket).leaveRoom('ABCD-1234')
    expect(socket.emit).toHaveBeenCalledWith('leave_room', { code: 'ABCD-1234' })
  })

  it('onRoomCreated registers room_created listener', () => {
    const socket = makeSocket()
    const cb = vi.fn()
    new LobbyClient(socket).onRoomCreated(cb)
    expect(socket.on).toHaveBeenCalledWith('room_created', cb)
  })

  it('onGameStarted registers game_started listener', () => {
    const socket = makeSocket()
    const cb = vi.fn()
    new LobbyClient(socket).onGameStarted(cb)
    expect(socket.on).toHaveBeenCalledWith('game_started', cb)
  })
})
```

- [ ] **Step 3: Run tests — verify they fail**

Run: `fish -c "pnpm --filter @sunfall/client test"`
Expected: FAIL — `Cannot find module '../LobbyClient'`

- [ ] **Step 4: Create `packages/client/src/lobby/LobbyClient.ts`**

```typescript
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
```

- [ ] **Step 5: Run tests — verify they pass**

Run: `fish -c "pnpm --filter @sunfall/client test"`
Expected: PASS — 8 LobbyClient tests + 4 SocketClient tests = 12 passing.

- [ ] **Step 6: Commit**

```bash
git add packages/client/src/lobby/
git commit -m "feat: add client lobby types and LobbyClient"
```

---

## Task 8: SocketClient id Getter

The `LobbyScene` needs to know the current player's socket ID to highlight "you" in the player list.

**Files:**
- Modify: `packages/client/src/network/SocketClient.ts`
- Modify: `packages/client/src/network/__tests__/SocketClient.test.ts`

- [ ] **Step 1: Add `id` getter to `packages/client/src/network/SocketClient.ts`**

Add this getter after the `connected` getter (line 30):

```typescript
  get id(): string {
    return this.socket.id ?? ''
  }
```

Full file after edit:

```typescript
import { io, type Socket } from 'socket.io-client'

export class SocketClient {
  private socket: Socket

  constructor(url: string) {
    this.socket = io(url, { autoConnect: false })
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket.once('connect', resolve)
      this.socket.once('connect_error', reject)
      this.socket.connect()
    })
  }

  on<T>(event: string, callback: (data: T) => void): void {
    this.socket.on(event, callback)
  }

  emit(event: string, data?: unknown): void {
    this.socket.emit(event, data)
  }

  disconnect(): void {
    this.socket.disconnect()
  }

  get connected(): boolean {
    return this.socket.connected
  }

  get id(): string {
    return this.socket.id ?? ''
  }
}
```

- [ ] **Step 2: Add `id` to the mock and a test in `packages/client/src/network/__tests__/SocketClient.test.ts`**

Add `id: 'test-socket-id'` to `mockSocket` and add this test inside the `describe('SocketClient')` block:

```typescript
  it('exposes the socket id', async () => {
    const { SocketClient } = await import('../SocketClient')
    const client = new SocketClient('http://localhost:3001')
    expect(client.id).toBe('test-socket-id')
  })
```

Full updated `mockSocket` declaration:

```typescript
const mockSocket = {
  connected: false,
  id: 'test-socket-id',
  once: vi.fn(),
  on: vi.fn(),
  emit: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
}
```

- [ ] **Step 3: Run tests — verify they pass**

Run: `fish -c "pnpm --filter @sunfall/client test"`
Expected: PASS — 5 SocketClient tests + 8 LobbyClient tests = 13 passing.

- [ ] **Step 4: Commit**

```bash
git add packages/client/src/network/SocketClient.ts packages/client/src/network/__tests__/SocketClient.test.ts
git commit -m "feat: add id getter to SocketClient"
```

---

## Task 9: Modify BootScene and Update main.ts

**Files:**
- Modify: `packages/client/src/scenes/BootScene.ts`
- Modify: `packages/client/src/main.ts`

- [ ] **Step 1: Replace `packages/client/src/scenes/BootScene.ts`**

BootScene now transitions to MainMenuScene after connecting, passing the socket as scene data.

```typescript
import Phaser from 'phaser'
import { SocketClient } from '../network/SocketClient'

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3001'

export class BootScene extends Phaser.Scene {
  private statusText!: Phaser.GameObjects.Text

  constructor() {
    super({ key: 'BootScene' })
  }

  create(): void {
    const cx = this.scale.width / 2
    const cy = this.scale.height / 2

    this.statusText = this.add
      .text(cx, cy, 'Connecting to server...', {
        fontSize: '24px',
        color: '#ffffff',
        fontFamily: 'monospace',
      })
      .setOrigin(0.5)

    const socket = new SocketClient(SERVER_URL)
    socket
      .connect()
      .then(() => {
        this.statusText.setText('Connected!')
        this.statusText.setColor('#00ff88')
        this.time.delayedCall(500, () => {
          this.scene.start('MainMenuScene', { socket })
        })
      })
      .catch(() => {
        this.statusText.setText('Connection failed — is the server running?')
        this.statusText.setColor('#ff4444')
      })
  }
}
```

- [ ] **Step 2: Replace `packages/client/src/main.ts`**

```typescript
import Phaser from 'phaser'
import { BootScene } from './scenes/BootScene'
import { MainMenuScene } from './scenes/MainMenuScene'
import { LobbyScene } from './scenes/LobbyScene'

new Phaser.Game({
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  backgroundColor: '#1a1a2e',
  scene: [BootScene, MainMenuScene, LobbyScene],
  parent: 'app',
})
```

- [ ] **Step 3: Run tests — all 13 client tests must still pass**

Run: `fish -c "pnpm --filter @sunfall/client test"`
Expected: PASS — 13 tests passing (BootScene has no unit tests, changes are safe).

- [ ] **Step 4: Commit**

```bash
git add packages/client/src/scenes/BootScene.ts packages/client/src/main.ts
git commit -m "feat: BootScene transitions to MainMenuScene after connect"
```

---

## Task 10: MainMenuScene

**Files:**
- Create: `packages/client/src/scenes/MainMenuScene.ts`

- [ ] **Step 1: Create `packages/client/src/scenes/MainMenuScene.ts`**

```typescript
import Phaser from 'phaser'
import { SocketClient } from '../network/SocketClient'
import { LobbyClient } from '../lobby/LobbyClient'
import type { Room } from '../lobby/types'

export class MainMenuScene extends Phaser.Scene {
  private socket!: SocketClient
  private lobby!: LobbyClient

  constructor() {
    super({ key: 'MainMenuScene' })
  }

  init(data: { socket: SocketClient }): void {
    this.socket = data.socket
    this.lobby = new LobbyClient(this.socket)
  }

  create(): void {
    const cx = this.scale.width / 2
    const cy = this.scale.height / 2

    this.add.text(cx, cy - 220, 'SUNFALL', {
      fontSize: '56px', color: '#ff6600', fontFamily: 'monospace',
    }).setOrigin(0.5)

    this.makeButton(cx, cy - 80, 'Create Room', () => {
      this.lobby.createRoom({ mode: 'ffa', visibility: 'public', maxPlayers: 16 })
    })

    this.makeButton(cx, cy, 'Quick Join', () => {
      this.lobby.quickJoin()
    })

    this.makeButton(cx, cy + 80, 'Join by Code', () => {
      const code = window.prompt('Enter room code:')
      if (code) this.lobby.joinRoom(code.trim().toUpperCase())
    })

    this.makeButton(cx, cy + 160, 'Browse Rooms', () => {
      this.lobby.listRooms()
    })

    this.lobby.onRoomCreated(room => this.goToLobby(room))
    this.lobby.onRoomJoined(room => this.goToLobby(room))

    this.lobby.onNoRoomsAvailable(() => {
      this.lobby.createRoom({ mode: 'ffa', visibility: 'public', maxPlayers: 16 })
    })

    this.lobby.onRoomError(err => this.showError(err.message))

    this.lobby.onRoomsList(rooms => this.showRoomBrowser(rooms))
  }

  private makeButton(x: number, y: number, label: string, onClick: () => void): void {
    const bg = this.add.rectangle(x, y, 260, 52, 0x333355).setInteractive()
    this.add.text(x, y, label, { fontSize: '20px', color: '#ffffff', fontFamily: 'monospace' }).setOrigin(0.5)
    bg.on('pointerover', () => bg.setFillStyle(0x555599))
    bg.on('pointerout', () => bg.setFillStyle(0x333355))
    bg.on('pointerdown', onClick)
  }

  private goToLobby(room: Room): void {
    this.scene.start('LobbyScene', { socket: this.socket, room })
  }

  private showError(message: string): void {
    const t = this.add.text(this.scale.width / 2, this.scale.height - 60, message, {
      fontSize: '16px', color: '#ff4444', fontFamily: 'monospace',
    }).setOrigin(0.5)
    this.time.delayedCall(3000, () => t.destroy())
  }

  private showRoomBrowser(rooms: Room[]): void {
    const cx = this.scale.width / 2
    const cy = this.scale.height / 2
    const panel = this.add.container(0, 0)

    const bg = this.add.rectangle(cx, cy, 640, 480, 0x111133, 0.95)
    panel.add(bg)

    const closeText = this.add.text(cx + 295, cy - 220, '✕', {
      fontSize: '22px', color: '#ffffff', fontFamily: 'monospace',
    }).setInteractive()
    closeText.on('pointerdown', () => panel.destroy())
    panel.add(closeText)

    if (rooms.length === 0) {
      panel.add(this.add.text(cx, cy, 'No public rooms available', {
        fontSize: '18px', color: '#aaaaaa', fontFamily: 'monospace',
      }).setOrigin(0.5))
      return
    }

    rooms.slice(0, 10).forEach((room, i) => {
      const y = cy - 160 + i * 40
      const label = `${room.code}   ${room.players.length}/${room.maxPlayers}   ${room.mode.toUpperCase()}`
      const t = this.add.text(cx, y, label, {
        fontSize: '16px', color: '#ffffff', fontFamily: 'monospace',
      }).setOrigin(0.5).setInteractive()
      t.on('pointerover', () => t.setColor('#ffff88'))
      t.on('pointerout', () => t.setColor('#ffffff'))
      t.on('pointerdown', () => { this.lobby.joinRoom(room.code); panel.destroy() })
      panel.add(t)
    })
  }
}
```

- [ ] **Step 2: Run client tests — all must still pass**

Run: `fish -c "pnpm --filter @sunfall/client test"`
Expected: PASS — 13 tests (MainMenuScene has no unit tests — it's pure Phaser UI).

- [ ] **Step 3: Commit**

```bash
git add packages/client/src/scenes/MainMenuScene.ts
git commit -m "feat: add MainMenuScene"
```

---

## Task 11: LobbyScene

**Files:**
- Create: `packages/client/src/scenes/LobbyScene.ts`

- [ ] **Step 1: Create `packages/client/src/scenes/LobbyScene.ts`**

```typescript
import Phaser from 'phaser'
import { SocketClient } from '../network/SocketClient'
import { LobbyClient } from '../lobby/LobbyClient'
import type { Room } from '../lobby/types'

export class LobbyScene extends Phaser.Scene {
  private socket!: SocketClient
  private lobby!: LobbyClient
  private room!: Room
  private myId!: string
  private playerListText!: Phaser.GameObjects.Text

  constructor() {
    super({ key: 'LobbyScene' })
  }

  init(data: { socket: SocketClient; room: Room }): void {
    this.socket = data.socket
    this.room = data.room
    this.myId = this.socket.id
    this.lobby = new LobbyClient(this.socket)
  }

  create(): void {
    const cx = this.scale.width / 2

    this.add.text(cx, 50, 'LOBBY', { fontSize: '40px', color: '#ff6600', fontFamily: 'monospace' }).setOrigin(0.5)

    this.add.text(cx, 110, `Code: ${this.room.code}`, {
      fontSize: '22px', color: '#aaaaff', fontFamily: 'monospace',
    }).setOrigin(0.5)

    this.add.text(cx, 150, `${this.room.mode.toUpperCase()}  •  max ${this.room.maxPlayers} players`, {
      fontSize: '16px', color: '#888888', fontFamily: 'monospace',
    }).setOrigin(0.5)

    this.playerListText = this.add.text(cx, 310, '', {
      fontSize: '18px', color: '#ffffff', fontFamily: 'monospace', align: 'center',
    }).setOrigin(0.5)
    this.refreshPlayerList()

    this.makeButton(cx - 140, 540, 'Ready', () => this.lobby.toggleReady(this.room.code))

    this.makeButton(cx + 140, 540, 'Leave', () => {
      this.lobby.leaveRoom(this.room.code)
      this.scene.start('MainMenuScene', { socket: this.socket })
    })

    if (this.room.creatorId === this.myId) {
      this.makeButton(cx, 480, 'Start Game', () => this.lobby.startGame(this.room.code))
    }

    this.lobby.onRoomUpdated(room => {
      this.room = room
      this.refreshPlayerList()
    })

    this.lobby.onGameStarted(_room => {
      this.add.text(cx, this.scale.height / 2, 'Game Starting!', {
        fontSize: '48px', color: '#00ff88', fontFamily: 'monospace',
      }).setOrigin(0.5)
    })
  }

  private refreshPlayerList(): void {
    const lines = this.room.players.map(p => {
      const me = p.id === this.myId ? ' (you)' : ''
      const crown = p.id === this.room.creatorId ? ' ►' : ''
      const ready = p.ready ? ' ✓' : ' ○'
      return `${ready} ${p.name}${me}${crown}`
    })
    this.playerListText.setText(lines.join('\n'))
  }

  private makeButton(x: number, y: number, label: string, onClick: () => void): void {
    const bg = this.add.rectangle(x, y, 200, 48, 0x333355).setInteractive()
    this.add.text(x, y, label, { fontSize: '18px', color: '#ffffff', fontFamily: 'monospace' }).setOrigin(0.5)
    bg.on('pointerover', () => bg.setFillStyle(0x555599))
    bg.on('pointerout', () => bg.setFillStyle(0x333355))
    bg.on('pointerdown', onClick)
  }
}
```

- [ ] **Step 2: Run all tests**

Run: `fish -c "pnpm test"`
Expected: PASS — all tests across both packages pass.

- [ ] **Step 3: Commit**

```bash
git add packages/client/src/scenes/LobbyScene.ts
git commit -m "feat: add LobbyScene"
```

---

## Task 12: Smoke Test

- [ ] **Step 1: Run all tests**

Run: `fish -c "pnpm test"`
Expected: All tests pass. Count should be: 2 connection + LobbyManager unit tests (14) + lobby handler integration tests (9) + 5 SocketClient + 8 LobbyClient = **38 tests** across server and client.

- [ ] **Step 2: Start the server**

Run: `fish -c "pnpm dev:server"`
Expected: `Sunfall server running on port 3001`

- [ ] **Step 3: Start the client**

Run: `fish -c "pnpm dev:client"`
Expected: Vite dev server at `http://localhost:3000`

- [ ] **Step 4: Manual smoke test**

Open two browser tabs at `http://localhost:3000`.

Tab 1:
1. Sees "Connecting..." → "Connected!" → transitions to main menu
2. Click "Create Room" → transitions to LobbyScene with room code

Tab 2:
1. Click "Join by Code" → enter the code from Tab 1 → joins lobby
2. Both tabs show 2 players in the list

Tab 1: Click "Start Game" → both tabs show "Game Starting!"

- [ ] **Step 5: Commit if any fixes were needed**

```bash
git add -A
git commit -m "fix: smoke test fixes"
```

Only commit if you made changes. Skip this step if everything worked first time.

---

## Next Phase

Phase 3 covers the Core Game Loop: server game loop, lanes, ship movement, base HP, and elimination.
See: `docs/superpowers/plans/2026-05-10-sunfall-phase-3-game-loop.md` (to be written).
