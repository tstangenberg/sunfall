export interface Ship {
  id: string
  progress: number    // 0 = entry point, 1 = base
  hp: number
  maxHp: number
  speed: number       // progress units per tick (20Hz)
  damage: number      // base HP damage on breach
  senderId: string
}

export interface PlayerState {
  socketId: string
  name: string
  baseHp: number
  maxBaseHp: number
  eliminated: boolean
  targetId: string | null   // who this player currently attacks
  ships: Ship[]             // ships currently in THIS player's lane
}

export interface GameRoomState {
  roomCode: string
  phase: 'prep' | 'game' | 'over'
  prepTicksLeft: number
  players: PlayerState[]
  winnerId: string | null
}
