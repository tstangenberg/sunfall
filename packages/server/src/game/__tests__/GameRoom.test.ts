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
