import { describe, it, expect } from 'vitest'
import { resolveAttacks } from '../TowerAttack.js'
import { KILL_REWARD, slotPosition } from '../TowerDefs.js'
import type { PlayerState, Tower, Ship } from '../GameState.js'

function makePlayer(): PlayerState {
  return {
    socketId: 's1',
    name: 'Test',
    baseHp: 100,
    maxBaseHp: 100,
    eliminated: false,
    targetId: null,
    ships: [],
    towers: [],
    cinders: 0,
  }
}

function makeTower(overrides: Partial<Tower> & { type: Tower['type']; slot: number }): Tower {
  return { id: '0', tier: 1, cooldownLeft: 0, ...overrides }
}

function makeShip(overrides: Partial<Ship> & { progress: number }): Ship {
  return {
    id: String(Math.random()),
    hp: 100,
    maxHp: 100,
    baseSpeed: 0.015,
    speed: 0.015,
    damage: 10,
    senderId: 's2',
    slowTicksLeft: 0,
    ...overrides,
  }
}

describe('resolveAttacks', () => {
  describe('cannon', () => {
    it('deals damage to the closest ship in range', () => {
      const player = makePlayer()
      // cannon at slot 0, pos=0.05, range=0.15 → covers 0–0.20
      player.towers.push(makeTower({ type: 'cannon', slot: 0 }))
      const ship = makeShip({ id: 'a', progress: 0.10 })
      player.ships.push(ship)
      resolveAttacks(player)
      expect(player.ships[0].hp).toBe(75)  // 100 - 25
    })

    it('does not damage a ship out of range', () => {
      const player = makePlayer()
      player.towers.push(makeTower({ type: 'cannon', slot: 0 }))
      const ship = makeShip({ id: 'a', progress: 0.30 })  // 0.30 - 0.05 = 0.25 > 0.15
      player.ships.push(ship)
      resolveAttacks(player)
      expect(player.ships[0].hp).toBe(100)
    })

    it('sets cooldownLeft to 29 after firing', () => {
      const player = makePlayer()
      player.towers.push(makeTower({ type: 'cannon', slot: 0 }))
      player.ships.push(makeShip({ id: 'a', progress: 0.10 }))
      resolveAttacks(player)
      expect(player.towers[0].cooldownLeft).toBe(29)
    })

    it('does not reset cooldownLeft when no ship in range', () => {
      const player = makePlayer()
      player.towers.push(makeTower({ type: 'cannon', slot: 0 }))
      player.ships.push(makeShip({ id: 'a', progress: 0.50 }))  // out of range
      resolveAttacks(player)
      expect(player.towers[0].cooldownLeft).toBe(0)  // stays ready
    })

    it('decrements cooldownLeft when tower is on cooldown', () => {
      const player = makePlayer()
      player.towers.push(makeTower({ type: 'cannon', slot: 0, cooldownLeft: 15 }))
      player.ships.push(makeShip({ id: 'a', progress: 0.10 }))
      resolveAttacks(player)
      expect(player.towers[0].cooldownLeft).toBe(14)
      expect(player.ships[0].hp).toBe(100)  // no damage fired
    })

    it('kills a ship with hp <= damage and awards cinders', () => {
      const player = makePlayer()
      player.towers.push(makeTower({ type: 'cannon', slot: 0 }))
      player.ships.push(makeShip({ id: 'a', progress: 0.10, hp: 20, maxHp: 50 }))  // hp 20, cannon deals 25
      resolveAttacks(player)
      expect(player.ships).toHaveLength(0)
      expect(player.cinders).toBe(KILL_REWARD)
    })
  })

  describe('laser', () => {
    it('fires every tick (cooldownLeft resets to 0)', () => {
      const player = makePlayer()
      player.towers.push(makeTower({ type: 'laser', slot: 0 }))
      player.ships.push(makeShip({ id: 'a', progress: 0.08 }))  // range 0.12 → 0.08 in range
      resolveAttacks(player)
      expect(player.towers[0].cooldownLeft).toBe(0)  // cooldown=1, effectiveCooldown-1 = 0
      expect(player.ships[0].hp).toBe(94)  // 100 - 6
    })
  })

  describe('missile', () => {
    it('deals splash damage to ships within splashRadius of primary target', () => {
      const player = makePlayer()
      // missile at slot 5, pos=0.55, range=0.20 → covers 0.35–0.75
      player.towers.push(makeTower({ type: 'missile', slot: 5 }))
      const primary = makeShip({ id: 'a', progress: 0.55 })
      const splash  = makeShip({ id: 'b', progress: 0.58 })   // |0.58-0.55|=0.03 < splashRadius 0.08
      const outside = makeShip({ id: 'c', progress: 0.70 })   // |0.70-0.55|=0.15 > splashRadius 0.08
      player.ships.push(primary, splash, outside)
      resolveAttacks(player)
      expect(player.ships.find(s => s.id === 'a')!.hp).toBe(85)  // 100 - 15
      expect(player.ships.find(s => s.id === 'b')!.hp).toBe(85)  // 100 - 15
      expect(player.ships.find(s => s.id === 'c')!.hp).toBe(100) // untouched
    })
  })

  describe('flak', () => {
    it('damages all ships in range', () => {
      const player = makePlayer()
      // flak at slot 5, pos=0.55, range=0.10 → covers 0.45–0.65
      player.towers.push(makeTower({ type: 'flak', slot: 5 }))
      const s1 = makeShip({ id: 'a', progress: 0.50 })
      const s2 = makeShip({ id: 'b', progress: 0.55 })
      const s3 = makeShip({ id: 'c', progress: 0.60 })
      const out = makeShip({ id: 'd', progress: 0.80 })
      player.ships.push(s1, s2, s3, out)
      resolveAttacks(player)
      expect(player.ships.find(s => s.id === 'a')!.hp).toBe(96)  // 100 - 4
      expect(player.ships.find(s => s.id === 'b')!.hp).toBe(96)
      expect(player.ships.find(s => s.id === 'c')!.hp).toBe(96)
      expect(player.ships.find(s => s.id === 'd')!.hp).toBe(100) // out of range
    })
  })

  describe('slow', () => {
    it('slows the closest unslowed ship in range', () => {
      const player = makePlayer()
      // slow at slot 0, pos=0.05, range=0.15
      player.towers.push(makeTower({ type: 'slow', slot: 0 }))
      const ship = makeShip({ id: 'a', progress: 0.10, baseSpeed: 0.015, speed: 0.015 })
      player.ships.push(ship)
      resolveAttacks(player)
      expect(player.ships[0].speed).toBeCloseTo(0.015 * 0.5)
      expect(player.ships[0].slowTicksLeft).toBe(80)
    })

    it('does not fire if all in-range ships are already slowed', () => {
      const player = makePlayer()
      player.towers.push(makeTower({ type: 'slow', slot: 0 }))
      const ship = makeShip({ id: 'a', progress: 0.10, slowTicksLeft: 40, speed: 0.0075 })
      player.ships.push(ship)
      resolveAttacks(player)
      expect(player.towers[0].cooldownLeft).toBe(0)   // did not fire
      expect(player.ships[0].slowTicksLeft).toBe(40)  // unchanged
    })
  })

  describe('chain', () => {
    it('damages primary target and chains to nearby ships', () => {
      const player = makePlayer()
      // chain at slot 5, pos=0.55, range=0.15, chainTargets=2, chainRadius=0.08
      player.towers.push(makeTower({ type: 'chain', slot: 5 }))
      const primary = makeShip({ id: 'a', progress: 0.55 })
      const near1   = makeShip({ id: 'b', progress: 0.60 })  // |0.60-0.55|=0.05 < chainRadius 0.08
      const near2   = makeShip({ id: 'c', progress: 0.62 })  // |0.62-0.60|=0.02 < chainRadius (from b)
      const far     = makeShip({ id: 'd', progress: 0.90 })
      player.ships.push(primary, near1, near2, far)
      resolveAttacks(player)
      expect(player.ships.find(s => s.id === 'a')!.hp).toBe(88)  // 100 - 12
      expect(player.ships.find(s => s.id === 'b')!.hp).toBe(88)
      expect(player.ships.find(s => s.id === 'c')!.hp).toBe(88)
      expect(player.ships.find(s => s.id === 'd')!.hp).toBe(100) // not reached
    })
  })

  describe('shield', () => {
    it('boosts adjacent cannon range so it can hit a ship out of unshielded range', () => {
      const player = makePlayer()
      // shield at slot 5 (pos=0.55), cannon at slot 6 (pos=0.65), unshielded range=0.15
      // shieldBonus=0.15 → effectiveRange = 0.15*(1+0.15) = 0.1725
      // ship at progress 0.82: |0.82-0.65|=0.17, within 0.1725 but outside unshielded 0.15
      player.towers.push(
        makeTower({ id: '0', type: 'shield', slot: 5 }),
        makeTower({ id: '1', type: 'cannon', slot: 6 }),
      )
      const ship = makeShip({ id: 'a', progress: 0.82 })
      player.ships.push(ship)
      resolveAttacks(player)
      expect(player.ships[0].hp).toBe(75)  // cannon fired: 100 - 25
    })

    it('does not boost non-adjacent towers (|slot diff| > 1)', () => {
      const player = makePlayer()
      // shield at slot 0, cannon at slot 2 → not adjacent (|2-0|=2 > 1)
      player.towers.push(
        makeTower({ id: '0', type: 'shield', slot: 0 }),
        makeTower({ id: '1', type: 'cannon', slot: 2 }),
      )
      // cannon at slot 2, pos=0.25, unshielded range 0.15 → covers 0.10–0.40
      // ship at 0.41: just outside unshielded range; should not be hit (no shield boost)
      const ship = makeShip({ id: 'a', progress: 0.41 })
      player.ships.push(ship)
      resolveAttacks(player)
      expect(player.ships[0].hp).toBe(100)  // not hit
    })
  })
})
