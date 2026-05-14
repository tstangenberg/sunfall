# Tower Upgrade Tree — Design Spec

**Date:** 2026-05-14  
**Replaces:** original 8-type tower system (TowerDefs.ts, TowerAttack.ts)

---

## Overview

Replace the 8 distinct tower types with a single base tower that branches on each upgrade. Players place one kind of tower and shape it through 4 binary choices, arriving at one of 16 distinct final forms. Each fork introduces a new mechanical dimension, so every upgrade decision meaningfully changes what the tower does — not just how hard it hits.

**Sell to reset.** No respec button. Players sell a tower (recovering 75% of total cinders spent) and place a new one if they want a different path.

---

## The 4 Fork Dimensions

| Fork | A | B |
|------|---|---|
| 1 — Attack Pattern | **Focused** — single target, concentrated damage | **Scatter** — hits all ships in range simultaneously (lower damage each) |
| 2 — Fire Rate | **Rapid** — fast fire, lower damage per shot | **Heavy** — slow fire, high damage per shot |
| 3 — Specialization | **Reach** — +80% effective range | **Effect** — adds a path-specific status effect |
| 4 — Mastery | **Pure** — amplifies the path's defining trait | **Fused** — grafts a secondary trait from the opposite fork-3 branch |

---

## The 16 Final Forms

Path notation: each letter is a fork choice (A or B, forks 1–4).

| Path | Name | Mechanic summary |
|------|------|-----------------|
| AAAA | **Laser** | Focused · Rapid · Reach · Pure — fast single-target, very long range |
| AAAB | **Needle** | Focused · Rapid · Reach · Fused — laser + slow on hit |
| AABA | **Chain** | Focused · Rapid · Effect · Pure — rapid single, bounces to 3 nearby ships |
| AABB | **Shocker** | Focused · Rapid · Effect · Fused — chain + extended range |
| ABAA | **Sniper** | Focused · Heavy · Reach · Pure — extreme range, very high single-target damage |
| ABAB | **Executioner** | Focused · Heavy · Reach · Fused — sniper + slow on hit |
| ABBA | **Crusher** | Focused · Heavy · Effect · Pure — slow, heavy hit that freezes ship briefly |
| ABBB | **Juggernaut** | Focused · Heavy · Effect · Fused — crusher + extended range |
| BAAA | **Flak** | Scatter · Rapid · Reach · Pure — rapid, all-in-range, extended reach |
| BAAB | **Storm** | Scatter · Rapid · Reach · Fused — flak + chains to 1 ship beyond range |
| BABA | **Netcaster** | Scatter · Rapid · Effect · Pure — rapid area slow |
| BABB | **Vortex** | Scatter · Rapid · Effect · Fused — netcaster + extended range |
| BBAA | **Cannon** | Scatter · Heavy · Reach · Pure — heavy area hit, long range |
| BBAB | **Mortar** | Scatter · Heavy · Reach · Fused — cannon + AOE splash on impact |
| BBBA | **Missile** | Scatter · Heavy · Effect · Pure — heavy hit + large AOE explosion |
| BBBB | **Annihilator** | Scatter · Heavy · Effect · Fused — missile + slow on all hit ships |

### Effect per path (Fork 3B)

| Fork 1+2 path | Effect type |
|---|---|
| Focused + Rapid + Effect | **Chain** — shot bounces to nearby ships |
| Focused + Heavy + Effect | **Stun-Slow** — heavy hit applies a strong slow |
| Scatter + Rapid + Effect | **Area Slow** — all hit ships are slowed |
| Scatter + Heavy + Effect | **Nova** — large AOE explosion on impact |

### Fused secondary trait (Fork 4B)

Fused borrows from the opposite Fork-3 branch:

- On a **Reach** path (fork 3A): Fused adds a minor Effect (slow on hit)
- On an **Effect** path (fork 3B): Fused adds extended range

---

## Data Model Changes

### Tower (GameState.ts)

Remove `type: TowerType` and `tier: number`. Add `upgrades`:

```typescript
export interface Tower {
  id: string
  slot: number
  upgrades: ('A' | 'B')[]  // length 0–4
  cooldownLeft: number
}
```

- `upgrades.length` is the tier (0 = base, 4 = max)
- Path string = `upgrades.join('')` — used as key into TOWER_NODES
- No upgrade is possible when `upgrades.length === 4`

### Removed

- `TowerType` union type — deleted entirely
- `TowerDef` interface — replaced by `TowerNode`
- `TOWER_DEFS` map — replaced by `TOWER_NODES`

---

## TowerDefs Redesign

### TowerNode interface

```typescript
export interface TowerNode {
  name: string
  upgradeCost: number | null  // null = final form, cannot upgrade
  stats: TowerStats
}
```

`TowerStats` is unchanged — same optional fields (`splashRadius`, `chainTargets`, `chainRadius`, `slowDuration`, `slowFactor`) drive attack behavior. Fused towers have both sets of optional fields populated.

### TOWER_NODES map

Key: path string `''` | `'A'` | `'B'` | `'AA'` … `'BBBB'` (31 entries total).

**Cost structure** (same as old tier costs):

| Tier (upgrades.length) | upgradeCost to reach next tier |
|---|---|
| 0 (base) | 250 |
| 1 | 600 |
| 2 | 1 400 |
| 3 | 3 000 |
| 4 (final) | null |

**Place cost** (paying to put a base tower in a slot): **100 cinders** (unchanged).

### Stat progression (starting values — subject to balancing)

Intermediate nodes (tiers 1–3) are stat waypoints. Their stats represent partial progress toward the final form's defining traits. Attack behavior at intermediate tiers follows the same resolution as the final form on that branch, but with weaker stats.

#### Tier 0 — Base

| Path | Name | range | damage | cooldown |
|------|------|-------|--------|----------|
| '' | Tower | 0.12 | 10 | 25 |

#### Tier 1 — Fork 1

| Path | Name | range | damage | cooldown | notes |
|------|------|-------|--------|----------|-------|
| A | Focused | 0.14 | 17 | 23 | single target |
| B | Scatter | 0.11 | 6 | 20 | hits all in range |

#### Tier 2 — Fork 2

| Path | Name | range | damage | cooldown | notes |
|------|------|-------|--------|----------|-------|
| AA | Focused·Rapid | 0.15 | 10 | 8 | single |
| AB | Focused·Heavy | 0.16 | 50 | 55 | single |
| BA | Scatter·Rapid | 0.12 | 4 | 5 | all in range |
| BB | Scatter·Heavy | 0.13 | 28 | 42 | all in range |

#### Tier 3 — Fork 3

| Path | Name | range | damage | cooldown | effect fields |
|------|------|-------|--------|----------|---------------|
| AAA | FR·Reach | 0.28 | 12 | 7 | — |
| AAB | FR·Effect | 0.15 | 8 | 8 | chainTargets:1, chainRadius:0.08 |
| ABA | FH·Reach | 0.30 | 62 | 50 | — |
| ABB | FH·Effect | 0.16 | 45 | 50 | slowDuration:80, slowFactor:0.55 |
| BAA | SR·Reach | 0.25 | 5 | 4 | all in range |
| BAB | SR·Effect | 0.12 | 3 | 5 | all in range; slowDuration:60, slowFactor:0.60 |
| BBA | SH·Reach | 0.27 | 36 | 38 | all in range |
| BBB | SH·Effect | 0.14 | 22 | 36 | all in range; splashRadius:0.10 |

#### Tier 4 — Final Forms

| Path | Name | range | damage | cooldown | effect fields |
|------|------|-------|--------|----------|---------------|
| AAAA | Laser | 0.35 | 15 | 3 | — |
| AAAB | Needle | 0.35 | 12 | 3 | slowDuration:40, slowFactor:0.75 |
| AABA | Chain | 0.18 | 10 | 6 | chainTargets:3, chainRadius:0.12 |
| AABB | Shocker | 0.26 | 8 | 5 | chainTargets:2, chainRadius:0.10 |
| ABAA | Sniper | 0.55 | 200 | 65 | — |
| ABAB | Executioner | 0.55 | 160 | 60 | slowDuration:120, slowFactor:0.40 |
| ABBA | Crusher | 0.18 | 55 | 45 | slowDuration:100, slowFactor:0.35 |
| ABBB | Juggernaut | 0.28 | 55 | 48 | slowDuration:100, slowFactor:0.35 |
| BAAA | Flak | 0.28 | 7 | 3 | all in range |
| BAAB | Storm | 0.28 | 5 | 3 | all in range; chainTargets:1, chainRadius:0.08 |
| BABA | Netcaster | 0.14 | 4 | 4 | all in range; slowDuration:80, slowFactor:0.50 |
| BABB | Vortex | 0.22 | 3 | 4 | all in range; slowDuration:70, slowFactor:0.52 |
| BBAA | Cannon | 0.32 | 50 | 35 | all in range |
| BBAB | Mortar | 0.32 | 40 | 32 | all in range; splashRadius:0.12 |
| BBBA | Missile | 0.16 | 30 | 35 | all in range; splashRadius:0.15 |
| BBBB | Annihilator | 0.20 | 28 | 32 | all in range; splashRadius:0.14, slowDuration:50, slowFactor:0.60 |

---

## TowerAttack Changes

### resolveAttacks (TowerAttack.ts)

Single change to stat lookup:

```typescript
// Before
const stats = TOWER_DEFS.get(tower.type)!.stats[tower.tier - 1]

// After
const node = TOWER_NODES.get(tower.upgrades.join(''))!
const stats = node.stats
```

### Attack behavior

Determined entirely by which optional stats fields are present — **no behavior switch on path string needed**:

| Fields present | Behavior |
|---|---|
| none | Single-target (closest in range) |
| `chainTargets` | Chain to N additional ships |
| `slowDuration` / `slowFactor` | Apply slow to target(s) |
| `splashRadius` | AOE around primary target |
| Scatter flag (path starts with B) | Target all ships in range instead of closest |

The "Scatter flag" is the only new behavioral check: `tower.upgrades[0] === 'B'` determines whether the tower targets one ship or all in range. Everything else is already driven by existing optional fields.

### Shield tower

The `shield` type no longer exists as a placement option. Shield-boost as a secondary effect is not in scope for this spec — it can be added later as an "Effect" variant if desired.

---

## Sell Mechanic

### New socket event: `sell_tower`

**Client → Server:** `{ roomCode: string, slot: number }`

**Server logic:**

1. Validate game is in `'game'` phase, player is not eliminated, slot has a tower
2. Calculate refund: `Math.floor(totalSpent * 0.75)` where `totalSpent` is the place cost (100) plus the `upgradeCost` of each node the player has already upgraded *from* (e.g. a tier-2 tower on path `'AB'` has spent 100 + 250 + 600 = 950, refund = 712)
3. Remove tower from `player.towers`
4. Credit `player.cinders += refund`
5. Broadcast updated `game_state`

**No new server → client event needed** — the existing `game_state` broadcast carries the result.

---

## GameRoom Changes

### placeTower

Same signature. Cost is always **100 cinders** (place cost). Creates a tower with `upgrades: []`.

### upgradeTower

New signature: `upgradeTower(socketId: string, slot: number, choice: 'A' | 'B'): void`

Previously took a `targetType`. Now takes a binary choice for the current tier's fork.

**Validation:**
- Tower must exist at slot
- `upgrades.length < 4` (not already at max)
- `TOWER_NODES.get(upgrades.join('') + choice)` must exist (always true if choice is A or B and length < 4)
- Player has enough cinders: `TOWER_NODES.get(upgrades.join(''))!.upgradeCost`

**Socket event change:** `upgrade_tower` payload changes from `{ slot, targetType }` to `{ slot, choice: 'A' | 'B' }`.

---

## Constants (unchanged)

- `N_SLOTS = 10`
- `STARTING_CINDERS = 300`
- `KILL_REWARD = 20`
- `slotPosition(slot)` function — unchanged

---

## Out of Scope

- Client-side rendering of the upgrade tree UI (Phase 5 / GameScene work)
- Shield-boost effect
- Exact stat balancing (values in this spec are starting points)
