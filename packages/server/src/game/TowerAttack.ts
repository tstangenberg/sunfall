import type { Ship, PlayerState } from './GameState.js'
import { TOWER_DEFS, slotPosition, KILL_REWARD } from './TowerDefs.js'

function closestTo(pos: number, ships: Ship[]): Ship {
  return ships.reduce((a, b) =>
    Math.abs(a.progress - pos) < Math.abs(b.progress - pos) ? a : b
  )
}

export function resolveAttacks(player: PlayerState): void {
  if (player.towers.length === 0) return

  // 1. Compute shield bonuses for adjacent towers
  const rangeBonus = new Map<string, number>()
  const cdBonus = new Map<string, number>()

  for (const shield of player.towers) {
    if (shield.type !== 'shield') continue
    const bonus = TOWER_DEFS.get('shield')!.stats[shield.tier - 1].shieldBonus!
    for (const other of player.towers) {
      if (other.id === shield.id) continue
      if (Math.abs(other.slot - shield.slot) <= 1) {
        rangeBonus.set(other.id, (rangeBonus.get(other.id) ?? 0) + bonus)
        cdBonus.set(other.id, (cdBonus.get(other.id) ?? 0) + bonus)
      }
    }
  }

  // 2. Accumulate damage per ship (prevents double-kill in one tick)
  const damageTaken = new Map<string, number>()

  // 3. Resolve each tower
  for (const tower of player.towers) {
    if (tower.type === 'shield') continue

    if (tower.cooldownLeft > 0) {
      tower.cooldownLeft--
      continue
    }

    const stats = TOWER_DEFS.get(tower.type)!.stats[tower.tier - 1]
    const rBonus = rangeBonus.get(tower.id) ?? 0
    const cBonus = cdBonus.get(tower.id) ?? 0
    const effectiveRange = stats.range * (1 + rBonus)
    const effectiveCooldown = Math.max(1, Math.round(stats.cooldown * (1 - cBonus)))
    const pos = slotPosition(tower.slot)

    const inRange = player.ships.filter(s => Math.abs(s.progress - pos) <= effectiveRange)
    if (inRange.length === 0) continue  // no target — stay ready (cooldownLeft stays 0)

    let fired = false

    switch (tower.type) {
      case 'cannon':
      case 'sniper':
      case 'laser': {
        const target = closestTo(pos, inRange)
        damageTaken.set(target.id, (damageTaken.get(target.id) ?? 0) + stats.damage)
        fired = true
        break
      }
      case 'missile': {
        const primary = closestTo(pos, inRange)
        const splash = stats.splashRadius!
        for (const s of player.ships) {
          if (Math.abs(s.progress - primary.progress) <= splash) {
            damageTaken.set(s.id, (damageTaken.get(s.id) ?? 0) + stats.damage)
          }
        }
        fired = true
        break
      }
      case 'slow': {
        const unslowed = inRange.filter(s => s.slowTicksLeft === 0)
        if (unslowed.length === 0) break
        const target = closestTo(pos, unslowed)
        target.speed = target.baseSpeed * stats.slowFactor!
        target.slowTicksLeft = stats.slowDuration!
        fired = true
        break
      }
      case 'chain': {
        const primary = closestTo(pos, inRange)
        damageTaken.set(primary.id, (damageTaken.get(primary.id) ?? 0) + stats.damage)
        const hit = new Set<string>([primary.id])
        let lastPos = primary.progress
        for (let i = 0; i < stats.chainTargets!; i++) {
          const next = player.ships.find(
            s => !hit.has(s.id) && Math.abs(s.progress - lastPos) <= stats.chainRadius!
          )
          if (!next) break
          damageTaken.set(next.id, (damageTaken.get(next.id) ?? 0) + stats.damage)
          hit.add(next.id)
          lastPos = next.progress
        }
        fired = true
        break
      }
      case 'flak': {
        for (const s of inRange) {
          damageTaken.set(s.id, (damageTaken.get(s.id) ?? 0) + stats.damage)
        }
        fired = true
        break
      }
    }

    if (fired) tower.cooldownLeft = effectiveCooldown - 1
  }

  // 4. Apply damage; remove killed ships and award cinders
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
