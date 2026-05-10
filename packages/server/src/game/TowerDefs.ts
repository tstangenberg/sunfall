export type TowerType = 'cannon' | 'laser' | 'missile' | 'sniper' | 'slow' | 'chain' | 'shield' | 'flak'

export interface TowerStats {
  range: number
  damage: number
  cooldown: number
  splashRadius?: number
  chainTargets?: number
  chainRadius?: number
  slowDuration?: number
  slowFactor?: number
  shieldBonus?: number
}

export interface TowerDef {
  type: TowerType
  placeCost: [number, number, number, number, number]
  stats: [TowerStats, TowerStats, TowerStats, TowerStats, TowerStats]
}

export const N_SLOTS = 10
export const STARTING_CINDERS = 300
export const KILL_REWARD = 20

export function slotPosition(slot: number): number {
  return slot * 0.1 + 0.05
}

const TIER_COSTS: [number, number, number, number, number] = [100, 250, 600, 1400, 3000]

export const TOWER_DEFS = new Map<TowerType, TowerDef>([
  ['cannon', {
    type: 'cannon',
    placeCost: TIER_COSTS,
    stats: [
      { range: 0.15, damage: 25, cooldown: 30 },
      { range: 0.18, damage: 38, cooldown: 28 },
      { range: 0.21, damage: 55, cooldown: 25 },
      { range: 0.24, damage: 80, cooldown: 22 },
      { range: 0.27, damage: 115, cooldown: 18 },
    ],
  }],
  ['laser', {
    type: 'laser',
    placeCost: TIER_COSTS,
    stats: [
      { range: 0.12, damage: 6, cooldown: 1 },
      { range: 0.14, damage: 9, cooldown: 1 },
      { range: 0.16, damage: 13, cooldown: 1 },
      { range: 0.18, damage: 19, cooldown: 1 },
      { range: 0.20, damage: 28, cooldown: 1 },
    ],
  }],
  ['missile', {
    type: 'missile',
    placeCost: TIER_COSTS,
    stats: [
      { range: 0.20, damage: 15, cooldown: 40, splashRadius: 0.08 },
      { range: 0.23, damage: 23, cooldown: 37, splashRadius: 0.09 },
      { range: 0.26, damage: 34, cooldown: 33, splashRadius: 0.10 },
      { range: 0.29, damage: 50, cooldown: 29, splashRadius: 0.11 },
      { range: 0.32, damage: 72, cooldown: 25, splashRadius: 0.12 },
    ],
  }],
  ['sniper', {
    type: 'sniper',
    placeCost: TIER_COSTS,
    stats: [
      { range: 0.35, damage: 50, cooldown: 60 },
      { range: 0.40, damage: 75, cooldown: 55 },
      { range: 0.45, damage: 112, cooldown: 50 },
      { range: 0.50, damage: 168, cooldown: 44 },
      { range: 0.55, damage: 250, cooldown: 38 },
    ],
  }],
  ['slow', {
    type: 'slow',
    placeCost: TIER_COSTS,
    stats: [
      { range: 0.15, damage: 0, cooldown: 20, slowDuration: 80, slowFactor: 0.50 },
      { range: 0.18, damage: 0, cooldown: 18, slowDuration: 90, slowFactor: 0.45 },
      { range: 0.21, damage: 0, cooldown: 15, slowDuration: 100, slowFactor: 0.40 },
      { range: 0.24, damage: 0, cooldown: 12, slowDuration: 110, slowFactor: 0.35 },
      { range: 0.27, damage: 0, cooldown:  9, slowDuration: 120, slowFactor: 0.30 },
    ],
  }],
  ['chain', {
    type: 'chain',
    placeCost: TIER_COSTS,
    stats: [
      { range: 0.15, damage: 12, cooldown: 30, chainTargets: 2, chainRadius: 0.08 },
      { range: 0.17, damage: 18, cooldown: 28, chainTargets: 3, chainRadius: 0.09 },
      { range: 0.19, damage: 27, cooldown: 25, chainTargets: 4, chainRadius: 0.10 },
      { range: 0.21, damage: 40, cooldown: 22, chainTargets: 5, chainRadius: 0.11 },
      { range: 0.23, damage: 60, cooldown: 18, chainTargets: 6, chainRadius: 0.12 },
    ],
  }],
  ['shield', {
    type: 'shield',
    placeCost: TIER_COSTS,
    stats: [
      { range: 0, damage: 0, cooldown: 0, shieldBonus: 0.15 },
      { range: 0, damage: 0, cooldown: 0, shieldBonus: 0.20 },
      { range: 0, damage: 0, cooldown: 0, shieldBonus: 0.25 },
      { range: 0, damage: 0, cooldown: 0, shieldBonus: 0.30 },
      { range: 0, damage: 0, cooldown: 0, shieldBonus: 0.40 },
    ],
  }],
  ['flak', {
    type: 'flak',
    placeCost: TIER_COSTS,
    stats: [
      { range: 0.10, damage: 4, cooldown: 6 },
      { range: 0.11, damage: 6, cooldown: 5 },
      { range: 0.12, damage: 9, cooldown: 4 },
      { range: 0.13, damage: 14, cooldown: 3 },
      { range: 0.14, damage: 20, cooldown: 2 },
    ],
  }],
])
