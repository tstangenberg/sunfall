# Tower Upgrade Tree Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 8-type tower system with a single base tower that branches through 4 binary upgrade choices, yielding 16 final forms.

**Architecture:** `TowerDefs.ts` becomes a 31-node map keyed by path string (`''`→`'BBBB'`). `Tower.type`/`Tower.tier` are replaced by `Tower.upgrades: ('A'|'B')[]`. `TowerAttack.ts` looks up stats by path string and uses `upgrades[0]==='B'` as the Scatter flag. `GameRoom` gains `sellTower`; `upgradeTower` takes a `choice` arg. All existing attack behaviors (chain, slow, splash, single/scatter) are preserved — driven by which optional stats fields are present.

**Tech Stack:** Node.js · TypeScript · Socket.io · Vitest

---

## File Map

| File | Change |
|------|--------|
| `packages/server/src/game/TowerDefs.ts` | Replace: delete `TowerType`, `TowerDef`, `TOWER_DEFS`; add `TowerNode`, `TOWER_NODES` (31 entries), `PLACE_COST`; remove `shieldBonus` from `TowerStats` |
| `packages/server/src/game/GameState.ts` | Replace `type: TowerType` + `tier: number` with `upgrades: ('A'\|'B')[]` on `Tower` |
| `packages/server/src/game/TowerAttack.ts` | Rewrite: path-based stat lookup, Scatter flag, remove shield logic, add `farthestFrom` helper |
| `packages/server/src/game/GameRoom.ts` | Update `placeTower` (no type arg), `upgradeTower` (add `choice`), add `sellTower` |
| `packages/server/src/game/gameHandlers.ts` | Add `place_tower`, update `upgrade_tower` payload, add `sell_tower` |
| `packages/server/src/game/__tests__/TowerDefs.test.ts` | Rewrite for `TOWER_NODES` |
| `packages/server/src/game/__tests__/TowerAttack.test.ts` | Rewrite with path-based towers |
| `packages/server/src/game/__tests__/GameRoom.test.ts` | Update tower tests for new signatures |

---

## Task 1: Rewrite TowerDefs.ts

**Files:**
- Modify: `packages/server/src/game/TowerDefs.ts`
- Modify: `packages/server/src/game/__tests__/TowerDefs.test.ts`

- [ ] **Step 1: Write failing tests for TOWER_NODES**

Replace the entire contents of `packages/server/src/game/__tests__/TowerDefs.test.ts`:

```typescript
import { describe, it, expect } from 'vitest'
import { TOWER_NODES, PLACE_COST, slotPosition, N_SLOTS, STARTING_CINDERS, KILL_REWARD } from '../TowerDefs.js'

describe('TowerDefs', () => {
  it('N_SLOTS is 10', () => { expect(N_SLOTS).toBe(10) })
  it('STARTING_CINDERS is 300', () => { expect(STARTING_CINDERS).toBe(300) })
  it('KILL_REWARD is 20', () => { expect(KILL_REWARD).toBe(20) })
  it('PLACE_COST is 100', () => { expect(PLACE_COST).toBe(100) })

  it('slotPosition returns correct values', () => {
    expect(slotPosition(0)).toBeCloseTo(0.05)
    expect(slotPosition(5)).toBeCloseTo(0.55)
    expect(slotPosition(9)).toBeCloseTo(0.95)
  })

  it('TOWER_NODES has 31 entries', () => {
    expect(TOWER_NODES.size).toBe(31)
  })

  it('base node has upgradeCost 250', () => {
    expect(TOWER_NODES.get('')!.upgradeCost).toBe(250)
  })

  it('tier-1 nodes have upgradeCost 600', () => {
    expect(TOWER_NODES.get('A')!.upgradeCost).toBe(600)
    expect(TOWER_NODES.get('B')!.upgradeCost).toBe(600)
  })

  it('tier-2 nodes have upgradeCost 1400', () => {
    for (const path of ['AA','AB','BA','BB']) {
      expect(TOWER_NODES.get(path)!.upgradeCost).toBe(1400)
    }
  })

  it('tier-3 nodes have upgradeCost 3000', () => {
    for (const path of ['AAA','AAB','ABA','ABB','BAA','BAB','BBA','BBB']) {
      expect(TOWER_NODES.get(path)!.upgradeCost).toBe(3000)
    }
  })

  it('tier-4 (final) nodes have upgradeCost null', () => {
    const finals = ['AAAA','AAAB','AABA','AABB','ABAA','ABAB','ABBA','ABBB',
                    'BAAA','BAAB','BABA','BABB','BBAA','BBAB','BBBA','BBBB']
    for (const path of finals) {
      expect(TOWER_NODES.get(path)!.upgradeCost).toBeNull()
    }
  })

  it('base tower stats', () => {
    const s = TOWER_NODES.get('')!.stats
    expect(s.range).toBeCloseTo(0.12)
    expect(s.damage).toBe(10)
    expect(s.cooldown).toBe(25)
  })

  it('Laser (AAAA) stats', () => {
    const s = TOWER_NODES.get('AAAA')!.stats
    expect(s.range).toBeCloseTo(0.35)
    expect(s.damage).toBe(15)
    expect(s.cooldown).toBe(3)
    expect(s.slowDuration).toBeUndefined()
  })

  it('Needle (AAAB) has slowDuration and slowFactor', () => {
    const s = TOWER_NODES.get('AAAB')!.stats
    expect(s.slowDuration).toBe(40)
    expect(s.slowFactor).toBeCloseTo(0.75)
  })

  it('Chain (AABA) has chainTargets and chainRadius', () => {
    const s = TOWER_NODES.get('AABA')!.stats
    expect(s.chainTargets).toBe(3)
    expect(s.chainRadius).toBeCloseTo(0.12)
  })

  it('Missile (BBBA) has splashRadius', () => {
    const s = TOWER_NODES.get('BBBA')!.stats
    expect(s.splashRadius).toBeCloseTo(0.15)
  })

  it('Annihilator (BBBB) has splashRadius, slowDuration, slowFactor', () => {
    const s = TOWER_NODES.get('BBBB')!.stats
    expect(s.splashRadius).toBeCloseTo(0.14)
    expect(s.slowDuration).toBe(50)
    expect(s.slowFactor).toBeCloseTo(0.60)
  })

  it('node names match expected', () => {
    expect(TOWER_NODES.get('')!.name).toBe('Tower')
    expect(TOWER_NODES.get('A')!.name).toBe('Focused')
    expect(TOWER_NODES.get('B')!.name).toBe('Scatter')
    expect(TOWER_NODES.get('AAAA')!.name).toBe('Laser')
    expect(TOWER_NODES.get('BBBB')!.name).toBe('Annihilator')
  })
})
```

- [ ] **Step 2: Run tests — confirm failures**

```bash
pnpm --filter @sunfall/server test -- TowerDefs
```

Expected: multiple failures (`TOWER_NODES is not defined`, `PLACE_COST is not defined`).

- [ ] **Step 3: Rewrite TowerDefs.ts**

Replace the entire file:

```typescript
export interface TowerStats {
  range: number
  damage: number
  cooldown: number
  splashRadius?: number
  chainTargets?: number
  chainRadius?: number
  slowDuration?: number
  slowFactor?: number
}

export interface TowerNode {
  name: string
  upgradeCost: number | null
  stats: TowerStats
}

export const N_SLOTS = 10
export const STARTING_CINDERS = 300
export const KILL_REWARD = 20
export const PLACE_COST = 100

export function slotPosition(slot: number): number {
  return slot * 0.1 + 0.05
}

export const TOWER_NODES = new Map<string, TowerNode>([
  // ── Tier 0 ──────────────────────────────────────────────────────────
  ['', { name: 'Tower', upgradeCost: 250,
    stats: { range: 0.12, damage: 10, cooldown: 25 } }],

  // ── Tier 1 — Fork 1: Attack Pattern ─────────────────────────────────
  ['A', { name: 'Focused', upgradeCost: 600,
    stats: { range: 0.14, damage: 17, cooldown: 23 } }],
  ['B', { name: 'Scatter', upgradeCost: 600,
    stats: { range: 0.11, damage: 6,  cooldown: 20 } }],

  // ── Tier 2 — Fork 2: Fire Rate ───────────────────────────────────────
  ['AA', { name: 'Focused·Rapid', upgradeCost: 1400,
    stats: { range: 0.15, damage: 10, cooldown: 8 } }],
  ['AB', { name: 'Focused·Heavy', upgradeCost: 1400,
    stats: { range: 0.16, damage: 50, cooldown: 55 } }],
  ['BA', { name: 'Scatter·Rapid', upgradeCost: 1400,
    stats: { range: 0.12, damage: 4,  cooldown: 5 } }],
  ['BB', { name: 'Scatter·Heavy', upgradeCost: 1400,
    stats: { range: 0.13, damage: 28, cooldown: 42 } }],

  // ── Tier 3 — Fork 3: Specialization ─────────────────────────────────
  ['AAA', { name: 'FR·Reach', upgradeCost: 3000,
    stats: { range: 0.28, damage: 12, cooldown: 7 } }],
  ['AAB', { name: 'FR·Effect', upgradeCost: 3000,
    stats: { range: 0.15, damage: 8,  cooldown: 8, chainTargets: 1, chainRadius: 0.08 } }],
  ['ABA', { name: 'FH·Reach', upgradeCost: 3000,
    stats: { range: 0.30, damage: 62, cooldown: 50 } }],
  ['ABB', { name: 'FH·Effect', upgradeCost: 3000,
    stats: { range: 0.16, damage: 45, cooldown: 50, slowDuration: 80, slowFactor: 0.55 } }],
  ['BAA', { name: 'SR·Reach', upgradeCost: 3000,
    stats: { range: 0.25, damage: 5,  cooldown: 4 } }],
  ['BAB', { name: 'SR·Effect', upgradeCost: 3000,
    stats: { range: 0.12, damage: 3,  cooldown: 5, slowDuration: 60, slowFactor: 0.60 } }],
  ['BBA', { name: 'SH·Reach', upgradeCost: 3000,
    stats: { range: 0.27, damage: 36, cooldown: 38 } }],
  ['BBB', { name: 'SH·Effect', upgradeCost: 3000,
    stats: { range: 0.14, damage: 22, cooldown: 36, splashRadius: 0.10 } }],

  // ── Tier 4 — Final Forms ─────────────────────────────────────────────
  ['AAAA', { name: 'Laser', upgradeCost: null,
    stats: { range: 0.35, damage: 15, cooldown: 3 } }],
  ['AAAB', { name: 'Needle', upgradeCost: null,
    stats: { range: 0.35, damage: 12, cooldown: 3, slowDuration: 40, slowFactor: 0.75 } }],
  ['AABA', { name: 'Chain', upgradeCost: null,
    stats: { range: 0.18, damage: 10, cooldown: 6, chainTargets: 3, chainRadius: 0.12 } }],
  ['AABB', { name: 'Shocker', upgradeCost: null,
    stats: { range: 0.26, damage: 8,  cooldown: 5, chainTargets: 2, chainRadius: 0.10 } }],
  ['ABAA', { name: 'Sniper', upgradeCost: null,
    stats: { range: 0.55, damage: 200, cooldown: 65 } }],
  ['ABAB', { name: 'Executioner', upgradeCost: null,
    stats: { range: 0.55, damage: 160, cooldown: 60, slowDuration: 120, slowFactor: 0.40 } }],
  ['ABBA', { name: 'Crusher', upgradeCost: null,
    stats: { range: 0.18, damage: 55, cooldown: 45, slowDuration: 100, slowFactor: 0.35 } }],
  ['ABBB', { name: 'Juggernaut', upgradeCost: null,
    stats: { range: 0.28, damage: 55, cooldown: 48, slowDuration: 100, slowFactor: 0.35 } }],
  ['BAAA', { name: 'Flak', upgradeCost: null,
    stats: { range: 0.28, damage: 7,  cooldown: 3 } }],
  ['BAAB', { name: 'Storm', upgradeCost: null,
    stats: { range: 0.28, damage: 5,  cooldown: 3, chainTargets: 1, chainRadius: 0.08 } }],
  ['BABA', { name: 'Netcaster', upgradeCost: null,
    stats: { range: 0.14, damage: 4,  cooldown: 4, slowDuration: 80, slowFactor: 0.50 } }],
  ['BABB', { name: 'Vortex', upgradeCost: null,
    stats: { range: 0.22, damage: 3,  cooldown: 4, slowDuration: 70, slowFactor: 0.52 } }],
  ['BBAA', { name: 'Cannon', upgradeCost: null,
    stats: { range: 0.32, damage: 50, cooldown: 35 } }],
  ['BBAB', { name: 'Mortar', upgradeCost: null,
    stats: { range: 0.32, damage: 40, cooldown: 32, splashRadius: 0.12 } }],
  ['BBBA', { name: 'Missile', upgradeCost: null,
    stats: { range: 0.16, damage: 30, cooldown: 35, splashRadius: 0.15 } }],
  ['BBBB', { name: 'Annihilator', upgradeCost: null,
    stats: { range: 0.20, damage: 28, cooldown: 32, splashRadius: 0.14, slowDuration: 50, slowFactor: 0.60 } }],
])
```

- [ ] **Step 4: Run tests — confirm passing**

```bash
pnpm --filter @sunfall/server test -- TowerDefs
```

Expected: all TowerDefs tests pass. Other test files will have TypeScript errors — that's expected and resolved in Tasks 2–4.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/game/TowerDefs.ts packages/server/src/game/__tests__/TowerDefs.test.ts
git commit -m "feat: replace TowerDefs with TOWER_NODES upgrade tree (31 nodes)"
```

---

## Task 2: Update Tower interface in GameState.ts

**Files:**
- Modify: `packages/server/src/game/GameState.ts`

No new test file — the Tower type change is validated by tasks 3 and 4.

- [ ] **Step 1: Update GameState.ts**

Replace the `Tower` interface and its import:

```typescript
export interface Tower {
  id: string
  slot: number
  upgrades: ('A' | 'B')[]  // length 0–4; upgrades.length is the tier
  cooldownLeft: number
}

export interface Ship {
  id: string
  progress: number
  hp: number
  maxHp: number
  baseSpeed: number
  speed: number
  damage: number
  senderId: string
  slowTicksLeft: number
}

export interface PlayerState {
  socketId: string
  name: string
  baseHp: number
  maxBaseHp: number
  eliminated: boolean
  targetId: string | null
  ships: Ship[]
  towers: Tower[]
  cinders: number
}

export interface GameRoomState {
  roomCode: string
  phase: 'prep' | 'game' | 'over'
  prepTicksLeft: number
  players: PlayerState[]
  winnerId: string | null
}
```

Remove the `import type { TowerType } from './TowerDefs.js'` line — it is no longer needed.

- [ ] **Step 2: Commit**

```bash
git add packages/server/src/game/GameState.ts
git commit -m "feat: update Tower interface — replace type/tier with upgrades array"
```

---

## Task 3: Rewrite TowerAttack.ts

**Files:**
- Modify: `packages/server/src/game/TowerAttack.ts`
- Modify: `packages/server/src/game/__tests__/TowerAttack.test.ts`

### Attack behavior rules (reference for all steps)

| Condition | Behavior |
|---|---|
| `upgrades[0] === 'B'` (Scatter) | Acquire all ships in range; chain starts from farthest |
| `upgrades[0] !== 'B'` (Focused) | Acquire closest ship in range |
| `stats.chainTargets` present | After primary acquisition, bounce damage to N more nearby ships |
| `stats.splashRadius` present | Also damage ships within splashRadius of the primary target |
| `stats.slowDuration` + `stats.slowFactor` present | Apply slow to acquired target(s) |

Combined effects are additive: Annihilator (BBBB) is Scatter + Splash + Slow all at once.

- [ ] **Step 1: Rewrite TowerAttack.test.ts**

Replace the entire file:

```typescript
import { describe, it, expect } from 'vitest'
import { resolveAttacks } from '../TowerAttack.js'
import { KILL_REWARD } from '../TowerDefs.js'
import type { PlayerState, Tower, Ship } from '../GameState.js'

function makePlayer(): PlayerState {
  return {
    socketId: 's1', name: 'Test', baseHp: 100, maxBaseHp: 100,
    eliminated: false, targetId: null, ships: [], towers: [], cinders: 0,
  }
}

function makeTower(slot: number, upgrades: ('A' | 'B')[], cooldownLeft = 0): Tower {
  return { id: String(Math.random()), slot, upgrades, cooldownLeft }
}

function makeShip(progress: number, overrides: Partial<Ship> = {}): Ship {
  return {
    id: String(Math.random()), progress, hp: 100, maxHp: 100,
    baseSpeed: 0.015, speed: 0.015, damage: 10, senderId: 's2', slowTicksLeft: 0,
    ...overrides,
  }
}

describe('resolveAttacks', () => {
  describe('base tower (upgrades=[])', () => {
    it('damages closest ship in range', () => {
      // base: range=0.12, damage=10, cooldown=25 — slot 0 pos=0.05
      const p = makePlayer()
      p.towers.push(makeTower(0, []))
      const s = makeShip(0.10)
      p.ships.push(s)
      resolveAttacks(p)
      expect(p.ships[0].hp).toBe(90)  // 100 - 10
    })

    it('does not fire at ship out of range', () => {
      const p = makePlayer()
      p.towers.push(makeTower(0, []))
      p.ships.push(makeShip(0.30))  // |0.30-0.05|=0.25 > range 0.12
      resolveAttacks(p)
      expect(p.ships[0].hp).toBe(100)
    })

    it('sets cooldownLeft after firing', () => {
      // base cooldown=25, so cooldownLeft = 25-1 = 24
      const p = makePlayer()
      p.towers.push(makeTower(0, []))
      p.ships.push(makeShip(0.10))
      resolveAttacks(p)
      expect(p.towers[0].cooldownLeft).toBe(24)
    })

    it('decrements cooldown when on cooldown', () => {
      const p = makePlayer()
      p.towers.push(makeTower(0, [], 10))
      p.ships.push(makeShip(0.10))
      resolveAttacks(p)
      expect(p.towers[0].cooldownLeft).toBe(9)
      expect(p.ships[0].hp).toBe(100)  // no damage
    })

    it('stays ready (cooldownLeft=0) when no ship in range', () => {
      const p = makePlayer()
      p.towers.push(makeTower(0, []))
      p.ships.push(makeShip(0.50))  // out of range
      resolveAttacks(p)
      expect(p.towers[0].cooldownLeft).toBe(0)
    })

    it('kills ship and awards cinders', () => {
      const p = makePlayer()
      p.towers.push(makeTower(0, []))
      p.ships.push(makeShip(0.10, { hp: 5 }))  // hp 5, damage 10
      resolveAttacks(p)
      expect(p.ships).toHaveLength(0)
      expect(p.cinders).toBe(KILL_REWARD)
    })
  })

  describe('Scatter (upgrades starting with B)', () => {
    it('hits all ships in range, not just closest', () => {
      // Scatter tier 1: range=0.11, damage=6 — slot 5, pos=0.55
      const p = makePlayer()
      p.towers.push(makeTower(5, ['B']))
      const s1 = makeShip(0.50)  // |0.50-0.55|=0.05 < 0.11 ✓
      const s2 = makeShip(0.60)  // |0.60-0.55|=0.05 < 0.11 ✓
      const s3 = makeShip(0.70)  // |0.70-0.55|=0.15 > 0.11 ✗
      p.ships.push(s1, s2, s3)
      resolveAttacks(p)
      expect(p.ships.find(s => s.progress === 0.50)!.hp).toBe(94)   // 100-6
      expect(p.ships.find(s => s.progress === 0.60)!.hp).toBe(94)   // 100-6
      expect(p.ships.find(s => s.progress === 0.70)!.hp).toBe(100)  // untouched
    })
  })

  describe('Chain (AABA)', () => {
    it('damages primary and chains to nearby ships', () => {
      // Chain: range=0.18, damage=10, cooldown=6, chainTargets=3, chainRadius=0.12
      // slot 5, pos=0.55
      const p = makePlayer()
      p.towers.push(makeTower(5, ['A','A','B','A']))
      const primary = makeShip(0.55)          // in range, closest
      const near1   = makeShip(0.60)          // |0.60-0.55|=0.05 < chainRadius 0.12
      const near2   = makeShip(0.65)          // |0.65-0.60|=0.05 < 0.12 (from near1)
      const far     = makeShip(0.90)
      p.ships.push(primary, near1, near2, far)
      resolveAttacks(p)
      expect(p.ships.find(s => s.progress === 0.55)!.hp).toBe(90)
      expect(p.ships.find(s => s.progress === 0.60)!.hp).toBe(90)
      expect(p.ships.find(s => s.progress === 0.65)!.hp).toBe(90)
      expect(p.ships.find(s => s.progress === 0.90)!.hp).toBe(100)
    })
  })

  describe('Focused+slow (Crusher ABBA)', () => {
    it('damages and slows the primary target', () => {
      // Crusher: range=0.18, damage=55, cooldown=45, slowDuration=100, slowFactor=0.35
      // slot 0, pos=0.05
      const p = makePlayer()
      p.towers.push(makeTower(0, ['A','B','B','A']))
      const s = makeShip(0.10, { baseSpeed: 0.015, speed: 0.015 })
      p.ships.push(s)
      resolveAttacks(p)
      expect(p.ships[0].hp).toBe(45)               // 100-55
      expect(p.ships[0].slowTicksLeft).toBe(100)
      expect(p.ships[0].speed).toBeCloseTo(0.015 * 0.35)
    })

    it('does not slow a second ship outside range', () => {
      const p = makePlayer()
      p.towers.push(makeTower(0, ['A','B','B','A']))
      const inRange  = makeShip(0.10)
      const outRange = makeShip(0.40)
      p.ships.push(inRange, outRange)
      resolveAttacks(p)
      expect(p.ships.find(s => s.progress === 0.40)!.slowTicksLeft).toBe(0)
    })
  })

  describe('Scatter+slow (Netcaster BABA)', () => {
    it('slows all ships in range', () => {
      // Netcaster: range=0.14, damage=4, cooldown=4, slowDuration=80, slowFactor=0.50
      // slot 5, pos=0.55
      const p = makePlayer()
      p.towers.push(makeTower(5, ['B','A','B','A']))
      const s1 = makeShip(0.50, { baseSpeed: 0.015, speed: 0.015 })  // dist 0.05 < 0.14 ✓
      const s2 = makeShip(0.58, { baseSpeed: 0.015, speed: 0.015 })  // dist 0.03 < 0.14 ✓
      const s3 = makeShip(0.80, { baseSpeed: 0.015, speed: 0.015 })  // dist 0.25 > 0.14 ✗
      p.ships.push(s1, s2, s3)
      resolveAttacks(p)
      expect(p.ships.find(s => s.progress === 0.50)!.slowTicksLeft).toBe(80)
      expect(p.ships.find(s => s.progress === 0.58)!.slowTicksLeft).toBe(80)
      expect(p.ships.find(s => s.progress === 0.80)!.slowTicksLeft).toBe(0)
    })
  })

  describe('Scatter+splash (Mortar BBAB)', () => {
    it('deals scatter damage to all in range and splash to ships near primary', () => {
      // Mortar: range=0.32, damage=40, cooldown=32, splashRadius=0.12
      // slot 5, pos=0.55 — scatter range covers 0.23–0.87
      const p = makePlayer()
      p.towers.push(makeTower(5, ['B','B','A','B']))
      // primary (closest to tower): at 0.55 (dist=0)
      const primary = makeShip(0.55)
      // in scatter range, within splash of primary (dist from primary=0.05 < 0.12)
      const nearPrimary = makeShip(0.60)
      // in scatter range, outside splash of primary (dist from primary=0.20 > 0.12)
      const farInRange = makeShip(0.75)
      p.ships.push(primary, nearPrimary, farInRange)
      resolveAttacks(p)
      // primary: scatter(40) + splash(40) = 80
      expect(p.ships.find(s => s.progress === 0.55)!.hp).toBe(20)
      // nearPrimary: scatter(40) + splash(40) = 80
      expect(p.ships.find(s => s.progress === 0.60)!.hp).toBe(20)
      // farInRange: scatter(40) only
      expect(p.ships.find(s => s.progress === 0.75)!.hp).toBe(60)
    })
  })

  describe('Scatter+chain (Storm BAAB)', () => {
    it('hits all in range and chains to one ship beyond range', () => {
      // Storm: range=0.28, damage=5, cooldown=3, chainTargets=1, chainRadius=0.08
      // slot 5, pos=0.55 — scatter range covers 0.27–0.83
      const p = makePlayer()
      p.towers.push(makeTower(5, ['B','A','A','B']))
      const inRange1 = makeShip(0.50)  // dist 0.05 < 0.28 ✓
      const inRange2 = makeShip(0.80)  // dist 0.25 < 0.28 ✓ — farthest from tower
      // outside range but within chainRadius of farthest (0.80):
      const chained  = makeShip(0.87)  // |0.87-0.80|=0.07 < 0.08 ✓
      const outFar   = makeShip(0.95)  // |0.95-0.80|=0.15 > 0.08 ✗
      p.ships.push(inRange1, inRange2, chained, outFar)
      resolveAttacks(p)
      expect(p.ships.find(s => s.progress === 0.50)!.hp).toBe(95)   // scatter
      expect(p.ships.find(s => s.progress === 0.80)!.hp).toBe(95)   // scatter
      expect(p.ships.find(s => s.progress === 0.87)!.hp).toBe(95)   // chain
      expect(p.ships.find(s => s.progress === 0.95)!.hp).toBe(100)  // untouched
    })
  })

  describe('Annihilator (BBBB) — scatter+splash+slow', () => {
    it('hits all in range, splashes around primary, slows all in range', () => {
      // Annihilator: range=0.20, damage=28, splashRadius=0.14, slowDuration=50, slowFactor=0.60
      // slot 5, pos=0.55
      const p = makePlayer()
      p.towers.push(makeTower(5, ['B','B','B','B']))
      const s1 = makeShip(0.55, { baseSpeed: 0.015, speed: 0.015 })  // in range, primary
      const s2 = makeShip(0.65, { baseSpeed: 0.015, speed: 0.015 })  // in range, within splash of s1
      p.ships.push(s1, s2)
      resolveAttacks(p)
      // s1: scatter(28) + splash(28) = 56; slowed
      expect(p.ships.find(s => s.progress === 0.55)!.hp).toBe(44)
      expect(p.ships.find(s => s.progress === 0.55)!.slowTicksLeft).toBe(50)
      // s2: scatter(28) + splash(28, since |0.65-0.55|=0.10 < 0.14) = 56; slowed
      expect(p.ships.find(s => s.progress === 0.65)!.hp).toBe(44)
      expect(p.ships.find(s => s.progress === 0.65)!.slowTicksLeft).toBe(50)
    })
  })

  describe('Fused focused+slow (Needle AAAB)', () => {
    it('deals damage and applies slow on single target hit', () => {
      // Needle: range=0.35, damage=12, cooldown=3, slowDuration=40, slowFactor=0.75
      // slot 0, pos=0.05
      const p = makePlayer()
      p.towers.push(makeTower(0, ['A','A','A','B']))
      const s = makeShip(0.20, { baseSpeed: 0.015, speed: 0.015 })  // dist 0.15 < 0.35 ✓
      p.ships.push(s)
      resolveAttacks(p)
      expect(p.ships[0].hp).toBe(88)  // 100-12
      expect(p.ships[0].slowTicksLeft).toBe(40)
      expect(p.ships[0].speed).toBeCloseTo(0.015 * 0.75)
    })
  })
})
```

- [ ] **Step 2: Run tests — confirm failures**

```bash
pnpm --filter @sunfall/server test -- TowerAttack
```

Expected: TypeScript errors and test failures — `Tower` type mismatch (old `type`/`tier` fields).

- [ ] **Step 3: Rewrite TowerAttack.ts**

Replace the entire file:

```typescript
import type { Ship, PlayerState } from './GameState.js'
import { TOWER_NODES, slotPosition, KILL_REWARD } from './TowerDefs.js'

function closestTo(pos: number, ships: Ship[]): Ship {
  return ships.reduce((a, b) =>
    Math.abs(a.progress - pos) < Math.abs(b.progress - pos) ? a : b
  )
}

function farthestFrom(pos: number, ships: Ship[]): Ship {
  return ships.reduce((a, b) =>
    Math.abs(a.progress - pos) > Math.abs(b.progress - pos) ? a : b
  )
}

export function resolveAttacks(player: PlayerState): void {
  if (player.towers.length === 0) return

  const damageTaken = new Map<string, number>()

  for (const tower of player.towers) {
    if (tower.cooldownLeft > 0) {
      tower.cooldownLeft--
      continue
    }

    const node = TOWER_NODES.get(tower.upgrades.join(''))
    if (!node) continue
    const stats = node.stats
    const isScatter = tower.upgrades[0] === 'B'
    const pos = slotPosition(tower.slot)

    const inRange = player.ships.filter(s => Math.abs(s.progress - pos) <= stats.range)
    if (inRange.length === 0) continue  // stay ready

    let fired = false

    if (isScatter) {
      // 1. Damage all ships in range
      for (const s of inRange) {
        damageTaken.set(s.id, (damageTaken.get(s.id) ?? 0) + stats.damage)
      }

      // 2. Splash around the primary target (closest to tower)
      if (stats.splashRadius) {
        const primary = closestTo(pos, inRange)
        for (const s of player.ships) {
          if (Math.abs(s.progress - primary.progress) <= stats.splashRadius) {
            damageTaken.set(s.id, (damageTaken.get(s.id) ?? 0) + stats.damage)
          }
        }
      }

      // 3. Slow all in-range ships
      if (stats.slowDuration && stats.slowFactor) {
        for (const s of inRange) {
          s.speed = s.baseSpeed * stats.slowFactor
          s.slowTicksLeft = stats.slowDuration
        }
      }

      // 4. Chain from farthest in-range ship outward (e.g. Storm)
      if (stats.chainTargets) {
        const farthest = farthestFrom(pos, inRange)
        const hit = new Set<string>(inRange.map(s => s.id))
        let lastPos = farthest.progress
        for (let i = 0; i < stats.chainTargets; i++) {
          const next = player.ships.find(
            s => !hit.has(s.id) && Math.abs(s.progress - lastPos) <= stats.chainRadius!
          )
          if (!next) break
          damageTaken.set(next.id, (damageTaken.get(next.id) ?? 0) + stats.damage)
          hit.add(next.id)
          lastPos = next.progress
        }
      }

      fired = true
    } else {
      // Focused: single target (or chain)
      if (stats.chainTargets) {
        // Chain: hit primary then bounce
        const primary = closestTo(pos, inRange)
        damageTaken.set(primary.id, (damageTaken.get(primary.id) ?? 0) + stats.damage)
        if (stats.slowDuration && stats.slowFactor) {
          primary.speed = primary.baseSpeed * stats.slowFactor
          primary.slowTicksLeft = stats.slowDuration
        }
        const hit = new Set<string>([primary.id])
        let lastPos = primary.progress
        for (let i = 0; i < stats.chainTargets; i++) {
          const next = player.ships.find(
            s => !hit.has(s.id) && Math.abs(s.progress - lastPos) <= stats.chainRadius!
          )
          if (!next) break
          damageTaken.set(next.id, (damageTaken.get(next.id) ?? 0) + stats.damage)
          hit.add(next.id)
          lastPos = next.progress
        }
      } else {
        // Pure single target
        const target = closestTo(pos, inRange)
        damageTaken.set(target.id, (damageTaken.get(target.id) ?? 0) + stats.damage)
        if (stats.slowDuration && stats.slowFactor) {
          target.speed = target.baseSpeed * stats.slowFactor
          target.slowTicksLeft = stats.slowDuration
        }
      }
      fired = true
    }

    if (fired) tower.cooldownLeft = Math.max(1, stats.cooldown) - 1
  }

  // Apply damage; remove killed ships; award cinders
  player.ships = player.ships.filter(ship => {
    const dmg = damageTaken.get(ship.id)
    if (dmg !== undefined) ship.hp -= dmg
    if (ship.hp <= 0) {
      player.cinders += KILL_REWARD
      return false
    }
    return true
  })
}
```

- [ ] **Step 4: Run tests — confirm passing**

```bash
pnpm --filter @sunfall/server test -- TowerAttack
```

Expected: all TowerAttack tests pass.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/game/TowerAttack.ts packages/server/src/game/__tests__/TowerAttack.test.ts
git commit -m "feat: rewrite TowerAttack for path-based stat lookup and Scatter flag"
```

---

## Task 4: Update GameRoom.ts

**Files:**
- Modify: `packages/server/src/game/GameRoom.ts`
- Modify: `packages/server/src/game/__tests__/GameRoom.test.ts`

- [ ] **Step 1: Update GameRoom tower tests**

In `packages/server/src/game/__tests__/GameRoom.test.ts`, find and replace the `placeTower`, `upgradeTower`, and `tower attack integration` describe blocks, and any inline tower literals:

Replace the `placeTower` describe block:

```typescript
describe('placeTower', () => {
  it('returns false during prep phase', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    expect(game.placeTower('s1', 0)).toBe(false)
  })

  it('returns true and deducts PLACE_COST (100) during game phase', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    const before = game.getState().players.find(p => p.socketId === 's1')!.cinders
    expect(game.placeTower('s1', 0)).toBe(true)
    const after = game.getState().players.find(p => p.socketId === 's1')!.cinders
    expect(after).toBe(before - 100)
  })

  it('adds a base tower (upgrades=[]) to the correct slot', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    game.placeTower('s1', 3)
    const towers = game.getState().players.find(p => p.socketId === 's1')!.towers
    expect(towers).toHaveLength(1)
    expect(towers[0].slot).toBe(3)
    expect(towers[0].upgrades).toEqual([])
    expect(towers[0].cooldownLeft).toBe(0)
  })

  it('returns false if slot is already occupied', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    game.placeTower('s1', 0)
    expect(game.placeTower('s1', 0)).toBe(false)
  })

  it('returns false if slot index is out of range', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    expect(game.placeTower('s1', -1)).toBe(false)
    expect(game.placeTower('s1', 10)).toBe(false)
  })

  it('returns false if player has insufficient cinders', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    const p1 = game.getState().players.find(p => p.socketId === 's1')!
    p1.cinders = 50
    expect(game.placeTower('s1', 0)).toBe(false)
  })
})
```

Replace the `upgradeTower` describe block:

```typescript
describe('upgradeTower', () => {
  it('returns false if no tower in slot', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    expect(game.upgradeTower('s1', 0, 'A')).toBe(false)
  })

  it('pushes choice onto upgrades and deducts cost', () => {
    // base node upgradeCost = 250
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    const p1 = game.getState().players.find(p => p.socketId === 's1')!
    p1.cinders = 500
    game.placeTower('s1', 0)  // costs 100, upgrades=[]
    const before = game.getState().players.find(p => p.socketId === 's1')!.cinders
    expect(game.upgradeTower('s1', 0, 'A')).toBe(true)
    const p = game.getState().players.find(p => p.socketId === 's1')!
    expect(p.towers[0].upgrades).toEqual(['A'])
    expect(p.cinders).toBe(before - 250)  // base node upgradeCost
  })

  it('returns false at max tier (upgrades.length === 4)', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    const p1 = game.getState().players.find(p => p.socketId === 's1')!
    p1.cinders = 999999
    game.placeTower('s1', 0)
    game.upgradeTower('s1', 0, 'A')  // → ['A']
    game.upgradeTower('s1', 0, 'A')  // → ['A','A']
    game.upgradeTower('s1', 0, 'A')  // → ['A','A','A']
    game.upgradeTower('s1', 0, 'A')  // → ['A','A','A','A']
    expect(game.upgradeTower('s1', 0, 'A')).toBe(false)
  })

  it('returns false if insufficient cinders', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    game.placeTower('s1', 0)
    const p1 = game.getState().players.find(p => p.socketId === 's1')!
    p1.cinders = 0
    expect(game.upgradeTower('s1', 0, 'B')).toBe(false)
  })
})
```

Add a `sellTower` describe block after `upgradeTower`:

```typescript
describe('sellTower', () => {
  it('returns false if no tower in slot', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    expect(game.sellTower('s1', 0)).toBe(false)
  })

  it('removes the tower and refunds 75% of spent cinders', () => {
    // place (100) + upgrade to A (250) = 350 spent; refund = floor(350*0.75) = 262
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    const p1 = game.getState().players.find(p => p.socketId === 's1')!
    p1.cinders = 500
    game.placeTower('s1', 0)    // cinders: 500-100=400
    game.upgradeTower('s1', 0, 'A')  // cinders: 400-250=150
    expect(game.sellTower('s1', 0)).toBe(true)
    const p = game.getState().players.find(p => p.socketId === 's1')!
    expect(p.towers).toHaveLength(0)
    expect(p.cinders).toBe(150 + 262)  // 412
  })

  it('refunds 75% of place cost only for unupgraded tower', () => {
    // place (100) only; refund = floor(100*0.75) = 75
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    game.placeTower('s1', 0)
    const cindersBefore = game.getState().players.find(p => p.socketId === 's1')!.cinders
    game.sellTower('s1', 0)
    const cindersAfter = game.getState().players.find(p => p.socketId === 's1')!.cinders
    expect(cindersAfter).toBe(cindersBefore + 75)
  })

  it('returns false during prep phase', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    expect(game.sellTower('s1', 0)).toBe(false)
  })
})
```

Replace the inline tower literal in `tower attack integration`:

```typescript
describe('tower attack integration in tick', () => {
  it('base tower kills a ship and awards cinders to the defending player', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    game.sendShip('s1')
    const p2 = game.getState().players.find(p => p.socketId === 's2')!
    p2.ships[0].progress = 0.10
    p2.ships[0].hp = 8  // base tower damage=10, will kill
    // base tower at slot 0 (pos=0.05, range=0.12 → ship at 0.10 in range)
    p2.towers.push({ id: '0', upgrades: [], slot: 0, cooldownLeft: 0 })
    game.tick()
    const updated = game.getState().players.find(p => p.socketId === 's2')!
    expect(updated.ships).toHaveLength(0)
    expect(updated.cinders).toBe(300 + 20)  // STARTING + KILL_REWARD
  })

  it('Crusher (ABBA) slows a ship during tick movement', () => {
    // Crusher: range=0.18, slowDuration=100, slowFactor=0.35 — slot 0, pos=0.05
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    game.sendShip('s1')
    const p2 = game.getState().players.find(p => p.socketId === 's2')!
    p2.ships[0].progress = 0.10
    p2.towers.push({ id: '0', upgrades: ['A','B','B','A'], slot: 0, cooldownLeft: 0 })
    game.tick()
    const updated = game.getState().players.find(p => p.socketId === 's2')!
    expect(updated.ships[0].slowTicksLeft).toBe(99)           // 100-1 ticked
    expect(updated.ships[0].speed).toBeCloseTo(0.015 * 0.35)
  })

  it('slow expires and restores baseSpeed', () => {
    const game = new GameRoom(makeRoom(['s1', 's2']))
    skipPrep(game)
    game.sendShip('s1')
    const p2 = game.getState().players.find(p => p.socketId === 's2')!
    p2.ships[0].slowTicksLeft = 1
    p2.ships[0].speed = 0.015 * 0.35
    p2.ships[0].baseSpeed = 0.015
    game.tick()
    const updated = game.getState().players.find(p => p.socketId === 's2')!
    expect(updated.ships[0].slowTicksLeft).toBe(0)
    expect(updated.ships[0].speed).toBeCloseTo(0.015)
  })
})
```

- [ ] **Step 2: Run tests — confirm failures**

```bash
pnpm --filter @sunfall/server test -- GameRoom
```

Expected: TypeScript errors on old `placeTower('s1', 0, 'cannon')` calls, and test failures on missing `sellTower`.

- [ ] **Step 3: Rewrite GameRoom.ts tower methods**

Replace the `placeTower`, `upgradeTower` methods and add `sellTower`. Keep all other methods unchanged.

Replace the import line at the top:

```typescript
import { STARTING_CINDERS, TOWER_NODES, N_SLOTS, PLACE_COST } from './TowerDefs.js'
```

Remove `type TowerType` from the import (it no longer exists).

Replace `placeTower`:

```typescript
placeTower(socketId: string, slot: number): boolean {
  if (this.phase !== 'game') return false
  const player = this.players.find(p => p.socketId === socketId)
  if (!player || player.eliminated) return false
  if (slot < 0 || slot >= N_SLOTS) return false
  if (player.towers.some(t => t.slot === slot)) return false
  if (player.cinders < PLACE_COST) return false

  player.cinders -= PLACE_COST
  player.towers.push({
    id: String(this.nextTowerId++),
    upgrades: [],
    slot,
    cooldownLeft: 0,
  })
  return true
}
```

Replace `upgradeTower`:

```typescript
upgradeTower(socketId: string, slot: number, choice: 'A' | 'B'): boolean {
  const player = this.players.find(p => p.socketId === socketId)
  if (!player || player.eliminated) return false

  const tower = player.towers.find(t => t.slot === slot)
  if (!tower || tower.upgrades.length >= 4) return false

  const node = TOWER_NODES.get(tower.upgrades.join(''))
  if (!node || node.upgradeCost === null) return false
  if (player.cinders < node.upgradeCost) return false

  player.cinders -= node.upgradeCost
  tower.upgrades.push(choice)
  tower.cooldownLeft = 0
  return true
}
```

Add `sellTower` after `upgradeTower`:

```typescript
sellTower(socketId: string, slot: number): boolean {
  if (this.phase !== 'game') return false
  const player = this.players.find(p => p.socketId === socketId)
  if (!player || player.eliminated) return false

  const idx = player.towers.findIndex(t => t.slot === slot)
  if (idx === -1) return false
  const tower = player.towers[idx]

  let totalSpent = PLACE_COST
  let path = ''
  for (const choice of tower.upgrades) {
    const node = TOWER_NODES.get(path)
    if (node && node.upgradeCost !== null) totalSpent += node.upgradeCost
    path += choice
  }

  player.cinders += Math.floor(totalSpent * 0.75)
  player.towers.splice(idx, 1)
  return true
}
```

- [ ] **Step 4: Run all server tests**

```bash
pnpm --filter @sunfall/server test
```

Expected: all tests pass (TowerDefs, TowerAttack, GameRoom).

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/game/GameRoom.ts packages/server/src/game/__tests__/GameRoom.test.ts
git commit -m "feat: update GameRoom — placeTower/upgradeTower/sellTower for upgrade tree"
```

---

## Task 5: Update gameHandlers.ts

**Files:**
- Modify: `packages/server/src/game/gameHandlers.ts`

No unit tests — handlers are thin wrappers; GameRoom tests cover the logic.

- [ ] **Step 1: Rewrite gameHandlers.ts**

```typescript
import type { Socket } from 'socket.io'
import type { GameManager } from './GameManager.js'

export function registerGameHandlers(socket: Socket, gameManager: GameManager): void {
  socket.on('send_ship', (data: { roomCode: string }) => {
    const game = gameManager.getGame(data.roomCode)
    if (game) game.sendShip(socket.id)
  })

  socket.on('place_tower', (data: { roomCode: string, slot: number }) => {
    const game = gameManager.getGame(data.roomCode)
    if (game) game.placeTower(socket.id, data.slot)
  })

  socket.on('upgrade_tower', (data: { roomCode: string, slot: number, choice: 'A' | 'B' }) => {
    const game = gameManager.getGame(data.roomCode)
    if (game) game.upgradeTower(socket.id, data.slot, data.choice)
  })

  socket.on('sell_tower', (data: { roomCode: string, slot: number }) => {
    const game = gameManager.getGame(data.roomCode)
    if (game) game.sellTower(socket.id, data.slot)
  })
}
```

- [ ] **Step 2: Run all server tests to confirm nothing broken**

```bash
pnpm --filter @sunfall/server test
```

Expected: all tests pass.

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/game/gameHandlers.ts
git commit -m "feat: wire place_tower, upgrade_tower (choice), sell_tower socket events"
```

---

## Self-Review

**Spec coverage check:**

| Spec requirement | Covered by |
|---|---|
| Tower.type/tier replaced by upgrades array | Task 2 |
| TOWER_NODES map with 31 entries | Task 1 |
| PLACE_COST = 100 | Task 1 |
| Upgrade costs 250/600/1400/3000 per tier | Task 1 |
| All 16 final form names and stats | Task 1 |
| Scatter flag (upgrades[0]==='B') | Task 3 |
| Chain behavior | Task 3 |
| Slow behavior (focused and scatter) | Task 3 |
| Splash behavior | Task 3 |
| Fused towers (Needle, Annihilator, etc.) | Task 3 (stats-driven) |
| sell_tower event + 75% refund | Tasks 4, 5 |
| upgradeTower takes choice arg | Tasks 4, 5 |
| Shield tower removed | Tasks 1, 3 |
| place_tower socket event | Task 5 |

**All spec requirements covered. No placeholders.**
