# Sunfall Phase 3: Core Game Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire up the server-authoritative game loop — ships move, reach bases, deal damage, players get eliminated, and the client renders two lanes in real time.

**Architecture:** Server creates a `GameRoom` per match (pure logic, no I/O), owned by a `GameManager` that runs a `setInterval` at 20Hz, ticks the room, and broadcasts `game_state` over Socket.io. Client renders its own lane and its target's lane from state snapshots. Towers, economy, and timed target rotation come in later phases; Phase 3 establishes the mechanical loop with a single basic ship type sent for free.

**Tech Stack:** Same as Phase 2 — Socket.io 4, Phaser 3, TypeScript, Vitest.

---

## File Structure

```
packages/server/src/
  game/
    GameState.ts                   # PlayerState, Ship, GameRoomState types
    GameRoom.ts                    # pure game logic — tick, sendShip, getState
    GameManager.ts                 # owns Map<code, GameRoom> + setInterval tickers
    gameHandlers.ts                # registers send_ship Socket.io event per connection
    __tests__/
      GameRoom.test.ts             # unit tests (no network)
  connection.ts                    # MODIFY — add gameManager param, call registerGameHandlers
  server.ts                        # MODIFY — create GameManager, pass to handlers
  lobby/
    lobbyHandlers.ts               # MODIFY — add gameManager param, call startGame on start_game

packages/client/src/
  game/
    types.ts                       # PlayerState, Ship, GameRoomState (mirrors server)
    GameClient.ts                  # typed emit/on wrappers for game events
    __tests__/
      GameClient.test.ts           # unit tests (mock SocketClient)
  scenes/
    GameScene.ts                   # renders two lanes, base HPs, send ship button
    LobbyScene.ts                  # MODIFY — transition to GameScene on game_started
  main.ts                          # MODIFY — add GameScene
```

---

## Task 1: Server Game State Types

**Files:**
- Create: `packages/server/src/game/GameState.ts`

- [ ] **Step 1: Create `packages/server/src/game/GameState.ts`**

```typescript
export interface Ship {
  id: string
  progress: number    // 0 = entry point, 1 = base
  hp: number
  maxHp: number
  speed: number       // progress units per tick (20Hz)
  damage: number      // base HP damage on breach
  senderId: string
}

export interface PlayerState {
  socketId: string
  name: string
  baseHp: number
  maxBaseHp: number
  eliminated: boolean
  targetId: string | null   // who this player currently attacks
  ships: Ship[]             // ships currently in THIS player's lane
}

export interface GameRoomState {
  roomCode: string
  phase: 'prep' | 'game' | 'over'
  prepTicksLeft: number
  players: PlayerState[]
  winnerId: string | null
}
```

- [ ] **Step 2: Commit**

```bash
git add packages/server/src/game/GameState.ts
git commit -m "feat: add server game state types"
```

---

## Task 2: GameRoom Unit Tests (Failing)

**Files:**
- Create: `packages/server/src/game/__tests__/GameRoom.test.ts`

- [ ] **Step 1: Create `packages/server/src/game/__tests__/GameRoom.test.ts`**

```typescript
import { describe, it, expect } from 'vitest'
import { GameRoom } from '../GameRoom.js'
import type { Room } from '../../lobby/Room.js'

function makeRoom(playerIds: string[]): Room {
  return {
    code: 'ABCD-1234',
    creatorId: playerIds[0],
    mode: 'ffa',
    visibility: 'public',
    maxPlayers: 16,
    players: playerIds.map((id, i) => ({ id, name: `Player ${i + 1}`, ready: true, team: 0 })),
    started: true,
  }
}

function skipPrep(game: GameRoom): void {
  for (let i = 0; i < 200; i++) game.tick()
}

describe('GameRoom', () => {
  it('initializes in prep phase with full base HP and 200 ticks left', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    const state = game.getState()
    expect(state.phase).toBe('prep')
    expect(state.prepTicksLeft).toBe(200)
    expect(state.players).toHaveLength(2)
    expect(state.players[0].baseHp).toBe(100)
    expect(state.players[1].baseHp).toBe(100)
    expect(state.winnerId).toBeNull()
  })

  it('assigns each player a target (s1 targets s2, s2 targets s1)', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    const state = game.getState()
    const p1 = state.players.find(p => p.socketId === 's1')!
    const p2 = state.players.find(p => p.socketId === 's2')!
    expect(p1.targetId).toBe('s2')
    expect(p2.targetId).toBe('s1')
  })

  it('transitions from prep to game after 200 ticks', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    for (let i = 0; i < 199; i++) game.tick()
    expect(game.getState().phase).toBe('prep')
    game.tick()
    expect(game.getState().phase).toBe('game')
  })

  it('sendShip returns false during prep phase and adds no ship', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    expect(game.sendShip('s1')).toBe(false)
    expect(game.getState().players.find(p => p.socketId === 's2')?.ships).toHaveLength(0)
  })

  it('sendShip returns true during game phase and adds a ship to target lane', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    expect(game.sendShip('s1')).toBe(true)
    expect(game.getState().players.find(p => p.socketId === 's2')?.ships).toHaveLength(1)
  })

  it('tick advances ship progress by SHIP_SPEED (0.015)', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    game.sendShip('s1')
    game.tick()
    const ship = game.getState().players.find(p => p.socketId === 's2')!.ships[0]
    expect(ship.progress).toBeCloseTo(0.015)
  })

  it('ship reaching the base deals damage and is removed from lane', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    game.sendShip('s1')
    const p2 = game.getState().players.find(p => p.socketId === 's2')!
    p2.ships[0].progress = 0.99
    game.tick()
    const updated = game.getState().players.find(p => p.socketId === 's2')!
    expect(updated.baseHp).toBe(90)
    expect(updated.ships).toHaveLength(0)
  })

  it('player is eliminated when baseHp reaches 0', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    const p2 = game.getState().players.find(p => p.socketId === 's2')!
    p2.baseHp = 5
    game.sendShip('s1')
    p2.ships[0].progress = 0.99
    game.tick()
    const updated = game.getState().players.find(p => p.socketId === 's2')!
    expect(updated.eliminated).toBe(true)
    expect(updated.baseHp).toBe(0)
  })

  it('game transitions to over with a winner when one player remains', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    const p2 = game.getState().players.find(p => p.socketId === 's2')!
    p2.baseHp = 5
    game.sendShip('s1')
    p2.ships[0].progress = 0.99
    game.tick()
    expect(game.getState().phase).toBe('over')
    expect(game.getState().winnerId).toBe('s1')
  })

  it('tick does nothing once phase is over', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    const p2 = game.getState().players.find(p => p.socketId === 's2')!
    p2.baseHp = 5
    game.sendShip('s1')
    p2.ships[0].progress = 0.99
    game.tick()
    const overState = game.getState()
    game.tick()
    game.tick()
    expect(game.getState()).toEqual(overState)
  })
})
```

- [ ] **Step 2: Run tests — verify they fail**

Run: `fish -c "pnpm --filter @sunfall/server test"`
Expected: FAIL — `Cannot find module '../GameRoom.js'`

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/game/__tests__/GameRoom.test.ts
git commit -m "test: add failing GameRoom unit tests"
```

---

## Task 3: Implement GameRoom

**Files:**
- Create: `packages/server/src/game/GameRoom.ts`

- [ ] **Step 1: Create `packages/server/src/game/GameRoom.ts`**

```typescript
import type { Room } from '../lobby/Room.js'
import type { Ship, PlayerState, GameRoomState } from './GameState.js'

const PREP_TICKS = 200    // 10s × 20Hz
const BASE_HP = 100
const SHIP_SPEED = 0.015  // crosses lane in ~67 ticks ≈ 3.3s
const SHIP_HP = 50
const SHIP_DAMAGE = 10

export class GameRoom {
  private code: string
  private players: PlayerState[]
  private phase: 'prep' | 'game' | 'over' = 'prep'
  private prepTicksLeft = PREP_TICKS
  private winnerId: string | null = null
  private nextShipId = 0

  constructor(room: Room) {
    this.code = room.code
    this.players = room.players.map(p => ({
      socketId: p.id,
      name: p.name,
      baseHp: BASE_HP,
      maxBaseHp: BASE_HP,
      eliminated: false,
      targetId: null,
      ships: [],
    }))
    this.assignTargets()
  }

  private assignTargets(): void {
    const active = this.players.filter(p => !p.eliminated)
    active.forEach((player, i) => {
      const next = active[(i + 1) % active.length]
      player.targetId = next.socketId !== player.socketId ? next.socketId : null
    })
  }

  tick(): void {
    if (this.phase === 'prep') {
      this.prepTicksLeft--
      if (this.prepTicksLeft <= 0) this.phase = 'game'
      return
    }
    if (this.phase === 'over') return

    for (const player of this.players) {
      if (player.eliminated) continue
      const remaining: Ship[] = []
      for (const ship of player.ships) {
        ship.progress += ship.speed
        if (ship.progress >= 1) {
          player.baseHp -= ship.damage
        } else {
          remaining.push(ship)
        }
      }
      player.ships = remaining
      if (player.baseHp <= 0) {
        player.baseHp = 0
        player.eliminated = true
      }
    }

    const alive = this.players.filter(p => !p.eliminated)
    if (alive.length <= 1) {
      this.phase = 'over'
      this.winnerId = alive.length === 1 ? alive[0].socketId : null
    }
  }

  sendShip(senderId: string): boolean {
    if (this.phase !== 'game') return false
    const sender = this.players.find(p => p.socketId === senderId)
    if (!sender || sender.eliminated || !sender.targetId) return false
    const target = this.players.find(p => p.socketId === sender.targetId)
    if (!target || target.eliminated) return false

    target.ships.push({
      id: String(this.nextShipId++),
      progress: 0,
      hp: SHIP_HP,
      maxHp: SHIP_HP,
      speed: SHIP_SPEED,
      damage: SHIP_DAMAGE,
      senderId,
    })
    return true
  }

  getState(): GameRoomState {
    return {
      roomCode: this.code,
      phase: this.phase,
      prepTicksLeft: this.prepTicksLeft,
      players: this.players,
      winnerId: this.winnerId,
    }
  }
}
```

- [ ] **Step 2: Run tests — verify they pass**

Run: `fish -c "pnpm --filter @sunfall/server test"`
Expected: PASS — all GameRoom tests + all prior tests pass.

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/game/GameRoom.ts
git commit -m "feat: add GameRoom with tick loop and ship logic"
```

---

## Task 4: GameManager

**Files:**
- Create: `packages/server/src/game/GameManager.ts`

- [ ] **Step 1: Create `packages/server/src/game/GameManager.ts`**

```typescript
import type { Server as SocketIOServer } from 'socket.io'
import type { Room } from '../lobby/Room.js'
import { GameRoom } from './GameRoom.js'

const TICK_MS = 50  // 20Hz

export class GameManager {
  private games = new Map<string, { room: GameRoom; interval: ReturnType<typeof setInterval> }>()

  startGame(lobbyRoom: Room, io: SocketIOServer): void {
    const gameRoom = new GameRoom(lobbyRoom)
    const interval = setInterval(() => {
      gameRoom.tick()
      const state = gameRoom.getState()
      io.to(lobbyRoom.code).emit('game_state', state)
      if (state.phase === 'over') this.stopGame(lobbyRoom.code)
    }, TICK_MS)
    this.games.set(lobbyRoom.code, { room: gameRoom, interval })
  }

  getGame(code: string): GameRoom | undefined {
    return this.games.get(code)?.room
  }

  stopGame(code: string): void {
    const entry = this.games.get(code)
    if (entry) {
      clearInterval(entry.interval)
      this.games.delete(code)
    }
  }
}
```

- [ ] **Step 2: Run all server tests — all must still pass**

Run: `fish -c "pnpm --filter @sunfall/server test"`
Expected: PASS — same count as before (GameManager has no unit tests).

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/game/GameManager.ts
git commit -m "feat: add GameManager with 20Hz ticker"
```

---

## Task 5: Game Handlers

**Files:**
- Create: `packages/server/src/game/gameHandlers.ts`

- [ ] **Step 1: Create `packages/server/src/game/gameHandlers.ts`**

```typescript
import type { Socket } from 'socket.io'
import type { GameManager } from './GameManager.js'

export function registerGameHandlers(socket: Socket, gameManager: GameManager): void {
  socket.on('send_ship', (data: { roomCode: string }) => {
    const game = gameManager.getGame(data.roomCode)
    if (game) game.sendShip(socket.id)
  })
}
```

- [ ] **Step 2: Run all server tests — all must still pass**

Run: `fish -c "pnpm --filter @sunfall/server test"`
Expected: PASS — same count as before.

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/game/gameHandlers.ts
git commit -m "feat: add game socket event handlers"
```

---

## Task 6: Wire Game into Server

**Files:**
- Modify: `packages/server/src/server.ts`
- Modify: `packages/server/src/connection.ts`
- Modify: `packages/server/src/lobby/lobbyHandlers.ts`

- [ ] **Step 1: Replace `packages/server/src/server.ts`**

```typescript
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
```

- [ ] **Step 2: Replace `packages/server/src/connection.ts`**

```typescript
import type { Socket, Server as SocketIOServer } from 'socket.io'
import type { LobbyManager } from './lobby/LobbyManager.js'
import type { GameManager } from './game/GameManager.js'
import { registerLobbyHandlers } from './lobby/lobbyHandlers.js'
import { registerGameHandlers } from './game/gameHandlers.js'

export function registerConnectionHandlers(
  socket: Socket,
  io: SocketIOServer,
  lobby: LobbyManager,
  gameManager: GameManager
): void {
  socket.on('ping', () => {
    socket.emit('pong', 'pong')
  })

  registerLobbyHandlers(socket, io, lobby, gameManager)
  registerGameHandlers(socket, gameManager)
}
```

- [ ] **Step 3: Replace `packages/server/src/lobby/lobbyHandlers.ts`**

```typescript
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
```

- [ ] **Step 4: Run all server tests — all must pass**

Run: `fish -c "pnpm --filter @sunfall/server test"`
Expected: PASS — all 33 existing tests + new GameRoom tests = 42 total.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/server.ts packages/server/src/connection.ts packages/server/src/lobby/lobbyHandlers.ts
git commit -m "feat: wire GameManager into server"
```

---

## Task 7: Client Game Types and GameClient

**Files:**
- Create: `packages/client/src/game/types.ts`
- Create: `packages/client/src/game/GameClient.ts`
- Create: `packages/client/src/game/__tests__/GameClient.test.ts`

- [ ] **Step 1: Create `packages/client/src/game/types.ts`**

```typescript
export interface Ship {
  id: string
  progress: number
  hp: number
  maxHp: number
  senderId: string
}

export interface PlayerState {
  socketId: string
  name: string
  baseHp: number
  maxBaseHp: number
  eliminated: boolean
  targetId: string | null
  ships: Ship[]
}

export interface GameRoomState {
  roomCode: string
  phase: 'prep' | 'game' | 'over'
  prepTicksLeft: number
  players: PlayerState[]
  winnerId: string | null
}
```

- [ ] **Step 2: Write the failing test**

Create `packages/client/src/game/__tests__/GameClient.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest'
import { GameClient } from '../GameClient'
import type { SocketClient } from '../../network/SocketClient'

function makeSocket(): SocketClient {
  return { emit: vi.fn(), on: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), connected: false, id: 'test-id' } as unknown as SocketClient
}

describe('GameClient', () => {
  it('sendShip emits send_ship with roomCode', () => {
    const socket = makeSocket()
    new GameClient(socket).sendShip('ABCD-1234')
    expect(socket.emit).toHaveBeenCalledWith('send_ship', { roomCode: 'ABCD-1234' })
  })

  it('onGameState registers game_state listener', () => {
    const socket = makeSocket()
    const cb = vi.fn()
    new GameClient(socket).onGameState(cb)
    expect(socket.on).toHaveBeenCalledWith('game_state', cb)
  })
})
```

- [ ] **Step 3: Run tests — verify they fail**

Run: `fish -c "pnpm --filter @sunfall/client test"`
Expected: FAIL — `Cannot find module '../GameClient'`

- [ ] **Step 4: Create `packages/client/src/game/GameClient.ts`**

```typescript
import type { SocketClient } from '../network/SocketClient'
import type { GameRoomState } from './types'

export class GameClient {
  constructor(private socket: SocketClient) {}

  sendShip(roomCode: string): void {
    this.socket.emit('send_ship', { roomCode })
  }

  onGameState(cb: (state: GameRoomState) => void): void {
    this.socket.on('game_state', cb)
  }
}
```

- [ ] **Step 5: Run tests — verify they pass**

Run: `fish -c "pnpm --filter @sunfall/client test"`
Expected: PASS — 2 GameClient tests + 8 LobbyClient tests + 5 SocketClient tests = 15 passing.

- [ ] **Step 6: Commit**

```bash
git add packages/client/src/game/
git commit -m "feat: add client game types and GameClient"
```

---

## Task 8: GameScene

**Files:**
- Create: `packages/client/src/scenes/GameScene.ts`

- [ ] **Step 1: Create `packages/client/src/scenes/GameScene.ts`**

Layout: two lanes side by side (my lane left, target lane right), phase text at top, player HP list at bottom, Send Ship button center-bottom.

```typescript
import Phaser from 'phaser'
import { SocketClient } from '../network/SocketClient'
import { GameClient } from '../game/GameClient'
import type { GameRoomState, PlayerState } from '../game/types'
import type { Room } from '../lobby/types'

const MY_LANE_X = 320
const TARGET_LANE_X = 960
const LANE_W = 260
const LANE_H = 500
const LANE_Y = 90

export class GameScene extends Phaser.Scene {
  private socket!: SocketClient
  private gameClient!: GameClient
  private roomCode!: string
  private myId!: string
  private state: GameRoomState | null = null
  private phaseText!: Phaser.GameObjects.Text
  private myHpText!: Phaser.GameObjects.Text
  private targetHpText!: Phaser.GameObjects.Text
  private playerStatusGroup!: Phaser.GameObjects.Group
  private shipGraphics!: Phaser.GameObjects.Graphics

  constructor() {
    super({ key: 'GameScene' })
  }

  init(data: { socket: SocketClient; room: Room }): void {
    this.socket = data.socket
    this.roomCode = data.room.code
    this.myId = this.socket.id
    this.gameClient = new GameClient(this.socket)
  }

  create(): void {
    const cx = this.scale.width / 2

    // Lane backgrounds
    this.add.rectangle(MY_LANE_X, LANE_Y + LANE_H / 2, LANE_W, LANE_H, 0x0d1f0d)
    this.add.rectangle(TARGET_LANE_X, LANE_Y + LANE_H / 2, LANE_W, LANE_H, 0x1f0d0d)

    // Lane labels
    this.add.text(MY_LANE_X, LANE_Y - 18, 'YOUR LANE', {
      fontSize: '13px', color: '#44ff44', fontFamily: 'monospace',
    }).setOrigin(0.5)
    this.add.text(TARGET_LANE_X, LANE_Y - 18, 'TARGET LANE', {
      fontSize: '13px', color: '#ff4444', fontFamily: 'monospace',
    }).setOrigin(0.5)

    // HP text above each lane
    this.myHpText = this.add.text(MY_LANE_X, LANE_Y - 36, '', {
      fontSize: '14px', color: '#88ff88', fontFamily: 'monospace',
    }).setOrigin(0.5)
    this.targetHpText = this.add.text(TARGET_LANE_X, LANE_Y - 36, '', {
      fontSize: '14px', color: '#ff8888', fontFamily: 'monospace',
    }).setOrigin(0.5)

    // Phase text
    this.phaseText = this.add.text(cx, 28, '', {
      fontSize: '22px', color: '#ffffff', fontFamily: 'monospace',
    }).setOrigin(0.5)

    // Ship graphics layer
    this.shipGraphics = this.add.graphics()

    // Player status group (rebuilt on each state)
    this.playerStatusGroup = this.add.group()

    // Send Ship button
    const btn = this.add.rectangle(cx, 655, 200, 48, 0x333355).setInteractive()
    this.add.text(cx, 655, 'Send Ship', {
      fontSize: '18px', color: '#ffffff', fontFamily: 'monospace',
    }).setOrigin(0.5)
    btn.on('pointerover', () => btn.setFillStyle(0x555599))
    btn.on('pointerout', () => btn.setFillStyle(0x333355))
    btn.on('pointerdown', () => this.gameClient.sendShip(this.roomCode))

    this.gameClient.onGameState(state => {
      this.state = state
      this.renderState()
    })
  }

  private renderState(): void {
    if (!this.state) return
    const { phase, prepTicksLeft, players, winnerId } = this.state
    const cx = this.scale.width / 2

    // Phase text
    if (phase === 'prep') {
      const secs = Math.ceil(prepTicksLeft / 20)
      this.phaseText.setText(`PREP  ${secs}s`).setColor('#ffff44')
    } else if (phase === 'game') {
      this.phaseText.setText('GAME').setColor('#44ff44')
    } else {
      const winner = players.find(p => p.socketId === winnerId)
      const msg = winnerId === this.myId ? 'YOU WIN!' : `${winner?.name ?? 'Unknown'} wins!`
      this.phaseText.setText(msg).setColor('#ff6600')
    }

    // Per-lane HP text
    const myState = players.find(p => p.socketId === this.myId)
    const targetState = myState ? players.find(p => p.socketId === myState.targetId) : undefined

    this.myHpText.setText(myState ? `${myState.baseHp}/${myState.maxBaseHp} HP` : '')
    this.targetHpText.setText(targetState ? `${targetState.baseHp}/${targetState.maxBaseHp} HP` : '')

    // Player status row at bottom
    this.playerStatusGroup.clear(true, true)
    players.forEach((p, i) => {
      const x = 100 + i * 130
      const y = 700
      const color = p.eliminated ? '#555555' : p.socketId === this.myId ? '#44ff44' : '#ff8888'
      this.playerStatusGroup.add(
        this.add.text(x, y, `${p.name}\n${p.baseHp}HP`, {
          fontSize: '12px', color, fontFamily: 'monospace', align: 'center',
        }).setOrigin(0.5)
      )
    })

    // Draw ships
    this.shipGraphics.clear()

    if (myState) {
      for (const ship of myState.ships) {
        const y = LANE_Y + ship.progress * LANE_H
        this.shipGraphics.fillStyle(0xff4444)
        this.shipGraphics.fillRect(MY_LANE_X - 10, y - 6, 20, 12)
      }
    }

    if (targetState) {
      for (const ship of targetState.ships) {
        const y = LANE_Y + ship.progress * LANE_H
        this.shipGraphics.fillStyle(0x44ff44)
        this.shipGraphics.fillRect(TARGET_LANE_X - 10, y - 6, 20, 12)
      }
    }
  }
}
```

- [ ] **Step 2: Run client tests — all 15 must still pass**

Run: `fish -c "pnpm --filter @sunfall/client test"`
Expected: PASS — 15 tests (GameScene has no unit tests).

- [ ] **Step 3: Commit**

```bash
git add packages/client/src/scenes/GameScene.ts
git commit -m "feat: add GameScene"
```

---

## Task 9: LobbyScene Transition and main.ts

**Files:**
- Modify: `packages/client/src/scenes/LobbyScene.ts`
- Modify: `packages/client/src/main.ts`

- [ ] **Step 1: Read current `packages/client/src/scenes/LobbyScene.ts`**

Read the file to find the `onGameStarted` block. It currently reads:

```typescript
    this.lobby.onGameStarted(_room => {
      this.add.text(cx, this.scale.height / 2, 'Game Starting!', {
        fontSize: '48px', color: '#00ff88', fontFamily: 'monospace',
      }).setOrigin(0.5)
    })
```

- [ ] **Step 2: Replace the `onGameStarted` callback in `packages/client/src/scenes/LobbyScene.ts`**

Replace that block with:

```typescript
    this.lobby.onGameStarted(room => {
      this.add.text(cx, this.scale.height / 2, 'Game Starting!', {
        fontSize: '48px', color: '#00ff88', fontFamily: 'monospace',
      }).setOrigin(0.5)
      this.time.delayedCall(1000, () => {
        this.scene.start('GameScene', { socket: this.socket, room })
      })
    })
```

- [ ] **Step 3: Replace `packages/client/src/main.ts`**

```typescript
import Phaser from 'phaser'
import { BootScene } from './scenes/BootScene'
import { MainMenuScene } from './scenes/MainMenuScene'
import { LobbyScene } from './scenes/LobbyScene'
import { GameScene } from './scenes/GameScene'

new Phaser.Game({
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  backgroundColor: '#1a1a2e',
  scene: [BootScene, MainMenuScene, LobbyScene, GameScene],
  parent: 'app',
})
```

- [ ] **Step 4: Run all tests — all 15 client + all server tests must pass**

Run: `fish -c "pnpm test"`
Expected: PASS — 42 server tests + 15 client tests = 57 total.

- [ ] **Step 5: Commit**

```bash
git add packages/client/src/scenes/LobbyScene.ts packages/client/src/main.ts
git commit -m "feat: LobbyScene transitions to GameScene, add GameScene to main"
```

---

## Task 10: Smoke Test

- [ ] **Step 1: Run all tests**

Run: `fish -c "pnpm test"`
Expected: 57 tests pass (42 server + 15 client).

- [ ] **Step 2: Start the server**

Run: `fish -c "pnpm dev:server"`
Expected: `Sunfall server running on port 3001`

- [ ] **Step 3: Start the client**

Run: `fish -c "pnpm dev:client"`
Expected: Vite dev server at `http://localhost:3000`

- [ ] **Step 4: Manual smoke test**

Open two browser tabs at `http://localhost:3000`.

**Tab 1:**
1. Connects → Main Menu
2. Click "Create Room" → LobbyScene (you are the creator)

**Tab 2:**
1. Click "Join by Code" → enter the room code from Tab 1 → LobbyScene (2 players shown)

**Tab 1:**
1. Click "Start Game"
2. Both tabs show "Game Starting!" for 1 second
3. Both tabs transition to GameScene
4. Tab 1: prep phase countdown from 10s → then "GAME"
5. Click "Send Ship" — a green rectangle appears in TARGET LANE on Tab 1, a red rectangle appears in YOUR LANE on Tab 2
6. Ships travel from top to bottom of their lane
7. When a ship reaches the base, base HP decreases by 10
8. Keep sending ships until Tab 2's base HP reaches 0 — Tab 1 shows "YOU WIN!"

- [ ] **Step 5: Commit if any fixes were needed**

```bash
git add -A
git commit -m "fix: smoke test fixes"
```

Only commit if you made changes. Skip if everything worked first time.

---

## Next Phase

Phase 4 covers the Tower System: 8 tower types, 5 tiers, grid slot placement, tower targeting and damage resolution.
See: `docs/superpowers/plans/2026-05-10-sunfall-phase-4-towers.md` (to be written).
