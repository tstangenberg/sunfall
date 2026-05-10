import { describe, it, expect } from 'vitest'
import { TOWER_DEFS, slotPosition, N_SLOTS, STARTING_CINDERS, KILL_REWARD } from '../TowerDefs.js'

describe('TowerDefs', () => {
  it('N_SLOTS is 10', () => {
    expect(N_SLOTS).toBe(10)
  })

  it('STARTING_CINDERS is 300', () => {
    expect(STARTING_CINDERS).toBe(300)
  })

  it('KILL_REWARD is 20', () => {
    expect(KILL_REWARD).toBe(20)
  })

  it('slotPosition returns correct progress value for each slot', () => {
    expect(slotPosition(0)).toBeCloseTo(0.05)
    expect(slotPosition(5)).toBeCloseTo(0.55)
    expect(slotPosition(9)).toBeCloseTo(0.95)
  })

  it('TOWER_DEFS has entries for all 8 tower types', () => {
    const types = ['cannon', 'laser', 'missile', 'sniper', 'slow', 'chain', 'shield', 'flak']
    for (const t of types) expect(TOWER_DEFS.has(t as any)).toBe(true)
  })

  it('each tower def has 5 tiers of stats and costs', () => {
    for (const def of TOWER_DEFS.values()) {
      expect(def.stats).toHaveLength(5)
      expect(def.placeCost).toHaveLength(5)
    }
  })

  it('cannon tier 1 stats are correct', () => {
    const stats = TOWER_DEFS.get('cannon')!.stats[0]
    expect(stats.range).toBeCloseTo(0.15)
    expect(stats.damage).toBe(25)
    expect(stats.cooldown).toBe(30)
  })

  it('cannon placement costs match TIER_COSTS', () => {
    const costs = TOWER_DEFS.get('cannon')!.placeCost
    expect(costs).toEqual([100, 250, 600, 1400, 3000])
  })

  it('missile tier 1 has splashRadius', () => {
    const stats = TOWER_DEFS.get('missile')!.stats[0]
    expect(stats.splashRadius).toBeCloseTo(0.08)
  })

  it('slow tier 1 has slowDuration and slowFactor', () => {
    const stats = TOWER_DEFS.get('slow')!.stats[0]
    expect(stats.slowDuration).toBe(80)
    expect(stats.slowFactor).toBeCloseTo(0.5)
  })

  it('chain tier 1 has chainTargets and chainRadius', () => {
    const stats = TOWER_DEFS.get('chain')!.stats[0]
    expect(stats.chainTargets).toBe(2)
    expect(stats.chainRadius).toBeCloseTo(0.08)
  })

  it('shield tier 1 has shieldBonus', () => {
    const stats = TOWER_DEFS.get('shield')!.stats[0]
    expect(stats.shieldBonus).toBeCloseTo(0.15)
  })

  it('shield has zero damage and cooldown 0', () => {
    const stats = TOWER_DEFS.get('shield')!.stats[0]
    expect(stats.damage).toBe(0)
    expect(stats.cooldown).toBe(0)
  })
})
