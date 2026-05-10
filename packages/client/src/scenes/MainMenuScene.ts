import Phaser from 'phaser'
import { SocketClient } from '../network/SocketClient'
import { LobbyClient } from '../lobby/LobbyClient'
import type { Room } from '../lobby/types'

export class MainMenuScene extends Phaser.Scene {
  private socket!: SocketClient
  private lobby!: LobbyClient

  constructor() {
    super({ key: 'MainMenuScene' })
  }

  init(data: { socket: SocketClient }): void {
    this.socket = data.socket
    this.lobby = new LobbyClient(this.socket)
  }

  create(): void {
    const cx = this.scale.width / 2
    const cy = this.scale.height / 2

    this.add.text(cx, cy - 220, 'SUNFALL', {
      fontSize: '56px', color: '#ff6600', fontFamily: 'monospace',
    }).setOrigin(0.5)

    this.makeButton(cx, cy - 80, 'Create Room', () => {
      this.lobby.createRoom({ mode: 'ffa', visibility: 'public', maxPlayers: 16 })
    })

    this.makeButton(cx, cy, 'Quick Join', () => {
      this.lobby.quickJoin()
    })

    this.makeButton(cx, cy + 80, 'Join by Code', () => {
      const code = window.prompt('Enter room code:')
      if (code) this.lobby.joinRoom(code.trim().toUpperCase())
    })

    this.makeButton(cx, cy + 160, 'Browse Rooms', () => {
      this.lobby.listRooms()
    })

    this.lobby.onRoomCreated(room => this.goToLobby(room))
    this.lobby.onRoomJoined(room => this.goToLobby(room))

    this.lobby.onNoRoomsAvailable(() => {
      this.lobby.createRoom({ mode: 'ffa', visibility: 'public', maxPlayers: 16 })
    })

    this.lobby.onRoomError(err => this.showError(err.message))

    this.lobby.onRoomsList(rooms => this.showRoomBrowser(rooms))
  }

  private makeButton(x: number, y: number, label: string, onClick: () => void): void {
    const bg = this.add.rectangle(x, y, 260, 52, 0x333355).setInteractive()
    this.add.text(x, y, label, { fontSize: '20px', color: '#ffffff', fontFamily: 'monospace' }).setOrigin(0.5)
    bg.on('pointerover', () => bg.setFillStyle(0x555599))
    bg.on('pointerout', () => bg.setFillStyle(0x333355))
    bg.on('pointerdown', onClick)
  }

  private goToLobby(room: Room): void {
    this.scene.start('LobbyScene', { socket: this.socket, room })
  }

  private showError(message: string): void {
    const t = this.add.text(this.scale.width / 2, this.scale.height - 60, message, {
      fontSize: '16px', color: '#ff4444', fontFamily: 'monospace',
    }).setOrigin(0.5)
    this.time.delayedCall(3000, () => t.destroy())
  }

  private showRoomBrowser(rooms: Room[]): void {
    const cx = this.scale.width / 2
    const cy = this.scale.height / 2
    const panel = this.add.container(0, 0)

    const bg = this.add.rectangle(cx, cy, 640, 480, 0x111133, 0.95)
    panel.add(bg)

    const closeText = this.add.text(cx + 295, cy - 220, '✕', {
      fontSize: '22px', color: '#ffffff', fontFamily: 'monospace',
    }).setInteractive()
    closeText.on('pointerdown', () => panel.destroy())
    panel.add(closeText)

    if (rooms.length === 0) {
      panel.add(this.add.text(cx, cy, 'No public rooms available', {
        fontSize: '18px', color: '#aaaaaa', fontFamily: 'monospace',
      }).setOrigin(0.5))
      return
    }

    rooms.slice(0, 10).forEach((room, i) => {
      const y = cy - 160 + i * 40
      const label = `${room.code}   ${room.players.length}/${room.maxPlayers}   ${room.mode.toUpperCase()}`
      const t = this.add.text(cx, y, label, {
        fontSize: '16px', color: '#ffffff', fontFamily: 'monospace',
      }).setOrigin(0.5).setInteractive()
      t.on('pointerover', () => t.setColor('#ffff88'))
      t.on('pointerout', () => t.setColor('#ffffff'))
      t.on('pointerdown', () => { this.lobby.joinRoom(room.code); panel.destroy() })
      panel.add(t)
    })
  }
}
