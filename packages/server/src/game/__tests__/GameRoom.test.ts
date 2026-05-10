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

  describe('placeTower', () => {
    it('returns false during prep phase', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      expect(game.placeTower('s1', 0, 'cannon')).toBe(false)
    })

    it('returns true and deducts cinders during game phase', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      const before = game.getState().players.find(p => p.socketId === 's1')!.cinders
      expect(game.placeTower('s1', 0, 'cannon')).toBe(true)
      const after = game.getState().players.find(p => p.socketId === 's1')!.cinders
      expect(after).toBe(before - 100)
    })

    it('adds a tower to the correct slot', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      game.placeTower('s1', 3, 'laser')
      const towers = game.getState().players.find(p => p.socketId === 's1')!.towers
      expect(towers).toHaveLength(1)
      expect(towers[0].slot).toBe(3)
      expect(towers[0].type).toBe('laser')
      expect(towers[0].tier).toBe(1)
      expect(towers[0].cooldownLeft).toBe(0)
    })

    it('returns false if slot is already occupied', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      game.placeTower('s1', 0, 'cannon')
      expect(game.placeTower('s1', 0, 'laser')).toBe(false)
    })

    it('returns false if slot index is out of range', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      expect(game.placeTower('s1', -1, 'cannon')).toBe(false)
      expect(game.placeTower('s1', 10, 'cannon')).toBe(false)
    })

    it('returns false if player has insufficient cinders', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      const p1 = game.getState().players.find(p => p.socketId === 's1')!
      p1.cinders = 50  // less than 100 (cannon tier 1 cost)
      expect(game.placeTower('s1', 0, 'cannon')).toBe(false)
    })

    it('allows placing in prep phase when allowPrep flag is not the case — only during game', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      // prep phase: placeTower returns false
      expect(game.placeTower('s1', 0, 'cannon')).toBe(false)
    })
  })

  describe('upgradeTower', () => {
    it('returns false if no tower in slot', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      expect(game.upgradeTower('s1', 0)).toBe(false)
    })

    it('increments tier and deducts upgrade cinders', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      const p1 = game.getState().players.find(p => p.socketId === 's1')!
      p1.cinders = 500  // ensure enough for placement + upgrade
      game.placeTower('s1', 0, 'cannon')  // tier 1, costs 100
      const before = game.getState().players.find(p => p.socketId === 's1')!.cinders
      expect(game.upgradeTower('s1', 0)).toBe(true)
      const p = game.getState().players.find(p => p.socketId === 's1')!
      expect(p.towers[0].tier).toBe(2)
      expect(p.cinders).toBe(before - 250)  // tier 2 upgrade cost
    })

    it('returns false at max tier (5)', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      const p1 = game.getState().players.find(p => p.socketId === 's1')!
      p1.cinders = 999999
      game.placeTower('s1', 0, 'cannon')
      game.upgradeTower('s1', 0)  // tier 2
      game.upgradeTower('s1', 0)  // tier 3
      game.upgradeTower('s1', 0)  // tier 4
      game.upgradeTower('s1', 0)  // tier 5
      expect(game.upgradeTower('s1', 0)).toBe(false)
    })

    it('returns false if insufficient cinders for upgrade', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      game.placeTower('s1', 0, 'cannon')
      const p1 = game.getState().players.find(p => p.socketId === 's1')!
      p1.cinders = 0
      expect(game.upgradeTower('s1', 0)).toBe(false)
    })
  })

  describe('tower attack integration in tick', () => {
    it('cannon kills a ship and awards cinders to the defending player', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      // s1 sends a ship to s2's lane
      game.sendShip('s1')
      const p2 = game.getState().players.find(p => p.socketId === 's2')!
      p2.ships[0].progress = 0.10
      p2.ships[0].hp = 20  // will be killed by cannon (deals 25)
      // Give s2 a cannon at slot 0 (pos=0.05, range=0.15 → ship at 0.10 is in range)
      p2.towers.push({ id: '0', type: 'cannon', tier: 1, slot: 0, cooldownLeft: 0 })
      game.tick()
      const updated = game.getState().players.find(p => p.socketId === 's2')!
      expect(updated.ships).toHaveLength(0)                      // ship killed
      expect(updated.cinders).toBe(300 + 20)  // STARTING + KILL_REWARD
    })

    it('slow tower reduces ship speed during tick movement', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      game.sendShip('s1')
      const p2 = game.getState().players.find(p => p.socketId === 's2')!
      p2.ships[0].progress = 0.10
      p2.towers.push({ id: '0', type: 'slow', tier: 1, slot: 0, cooldownLeft: 0 })
      game.tick()
      const updated = game.getState().players.find(p => p.socketId === 's2')!
      expect(updated.ships[0].slowTicksLeft).toBe(79)           // 80-1 ticked down after slow applied
      expect(updated.ships[0].speed).toBeCloseTo(0.015 * 0.5)  // slowed
    })

    it('slow expires and restores baseSpeed', () => {
      const game = new GameRoom(makeRoom(['s1', 's2']))
      skipPrep(game)
      game.sendShip('s1')
      const p2 = game.getState().players.find(p => p.socketId === 's2')!
      // Set ship as already slowed with 1 tick remaining
      p2.ships[0].slowTicksLeft = 1
      p2.ships[0].speed = 0.015 * 0.5
      p2.ships[0].baseSpeed = 0.015
      game.tick()
      const updated = game.getState().players.find(p => p.socketId === 's2')!
      expect(updated.ships[0].slowTicksLeft).toBe(0)
      expect(updated.ships[0].speed).toBeCloseTo(0.015)  // restored
    })
  })
})
