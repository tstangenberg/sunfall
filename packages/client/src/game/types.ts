export interface Ship {
  id: string
  progress: number
  hp: number
  maxHp: number
  senderId: string
}

export interface PlayerState {
  socketId: string
  name: string
  baseHp: number
  maxBaseHp: number
  eliminated: boolean
  targetId: string | null
  ships: Ship[]
}

export interface GameRoomState {
  roomCode: string
  phase: 'prep' | 'game' | 'over'
  prepTicksLeft: number
  players: PlayerState[]
  winnerId: string | null
}
