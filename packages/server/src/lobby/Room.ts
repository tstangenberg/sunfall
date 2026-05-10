export type RoomMode = 'ffa' | 'teams'
export type RoomVisibility = 'private' | 'public'

export interface Player {
  id: string
  name: string
  ready: boolean
  team: number
}

export interface Room {
  code: string
  creatorId: string
  mode: RoomMode
  visibility: RoomVisibility
  maxPlayers: number
  players: Player[]
  started: boolean
}
