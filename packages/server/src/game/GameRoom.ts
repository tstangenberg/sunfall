import type { Room } from '../lobby/Room.js'
import type { Ship, PlayerState, GameRoomState } from './GameState.js'
import { STARTING_CINDERS, TOWER_DEFS, N_SLOTS, type TowerType } from './TowerDefs.js'
import { resolveAttacks } from './TowerAttack.js'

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
  private nextTowerId = 0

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
      towers: [],
      cinders: STARTING_CINDERS,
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

      // 1. Towers attack ships in lane (may apply slow or kill ships)
      resolveAttacks(player)

      // 2. Tick slow effects on ships in this lane
      for (const ship of player.ships) {
        if (ship.slowTicksLeft > 0) {
          ship.slowTicksLeft--
          if (ship.slowTicksLeft === 0) ship.speed = ship.baseSpeed
        }
      }

      // 3. Move ships; breach ships deal damage and are removed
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

      // 4. Check elimination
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
      baseSpeed: SHIP_SPEED,
      speed: SHIP_SPEED,
      damage: SHIP_DAMAGE,
      senderId,
      slowTicksLeft: 0,
    })
    return true
  }

  placeTower(socketId: string, slot: number, type: TowerType): boolean {
    if (this.phase !== 'game') return false
    const player = this.players.find(p => p.socketId === socketId)
    if (!player || player.eliminated) return false
    if (slot < 0 || slot >= N_SLOTS) return false
    if (player.towers.some(t => t.slot === slot)) return false

    const cost = TOWER_DEFS.get(type)!.placeCost[0]
    if (player.cinders < cost) return false

    player.cinders -= cost
    player.towers.push({
      id: String(this.nextTowerId++),
      type,
      tier: 1,
      slot,
      cooldownLeft: 0,
    })
    return true
  }

  upgradeTower(socketId: string, slot: number): boolean {
    const player = this.players.find(p => p.socketId === socketId)
    if (!player || player.eliminated) return false

    const tower = player.towers.find(t => t.slot === slot)
    if (!tower || tower.tier >= 5) return false

    const newTier = tower.tier + 1
    const cost = TOWER_DEFS.get(tower.type)!.placeCost[newTier - 1]
    if (player.cinders < cost) return false

    player.cinders -= cost
    tower.tier = newTier
    tower.cooldownLeft = 0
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
