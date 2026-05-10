import type { TowerType } from './TowerDefs.js'

export interface Tower {
  id: string
  type: TowerType
  tier: number          // 1–5
  slot: number          // 0–(N_SLOTS-1)
  cooldownLeft: number  // ticks until next fire (0 = ready)
}

export interface Ship {
  id: string
  progress: number      // 0 = entry point, 1 = base
  hp: number
  maxHp: number
  baseSpeed: number     // immutable natural speed; used to restore after slow expires
  speed: number         // effective speed (may be reduced by Slow Tower)
  damage: number        // base HP damage on breach
  senderId: string
  slowTicksLeft: number // ticks of slow remaining (0 = not slowed)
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
