import Phaser from 'phaser'
import { SocketClient } from '../network/SocketClient'
import { LobbyClient } from '../lobby/LobbyClient'
import type { Room } from '../lobby/types'

export class LobbyScene extends Phaser.Scene {
  private socket!: SocketClient
  private lobby!: LobbyClient
  private room!: Room
  private myId!: string
  private playerListText!: Phaser.GameObjects.Text

  constructor() {
    super({ key: 'LobbyScene' })
  }

  init(data: { socket: SocketClient; room: Room }): void {
    this.socket = data.socket
    this.room = data.room
    this.myId = this.socket.id
    this.lobby = new LobbyClient(this.socket)
  }

  create(): void {
    const cx = this.scale.width / 2

    this.add.text(cx, 50, 'LOBBY', { fontSize: '40px', color: '#ff6600', fontFamily: 'monospace' }).setOrigin(0.5)

    this.add.text(cx, 110, `Code: ${this.room.code}`, {
      fontSize: '22px', color: '#aaaaff', fontFamily: 'monospace',
    }).setOrigin(0.5)

    const copyBtn = this.add.text(cx + 140, 110, '[copy]', {
      fontSize: '16px', color: '#888888', fontFamily: 'monospace',
    }).setOrigin(0.5).setInteractive()
    copyBtn.on('pointerover', () => copyBtn.setColor('#ffffff'))
    copyBtn.on('pointerout', () => copyBtn.setColor('#888888'))
    copyBtn.on('pointerdown', () => {
      navigator.clipboard.writeText(this.room.code)
      copyBtn.setText('[copied!]')
      copyBtn.setColor('#00ff88')
      this.time.delayedCall(1500, () => {
        copyBtn.setText('[copy]')
        copyBtn.setColor('#888888')
      })
    })

    this.add.text(cx, 150, `${this.room.mode.toUpperCase()}  •  max ${this.room.maxPlayers} players`, {
      fontSize: '16px', color: '#888888', fontFamily: 'monospace',
    }).setOrigin(0.5)

    this.playerListText = this.add.text(cx, 310, '', {
      fontSize: '18px', color: '#ffffff', fontFamily: 'monospace', align: 'center',
    }).setOrigin(0.5)
    this.refreshPlayerList()

    this.makeButton(cx, 540, 'Leave', () => {
      this.lobby.leaveRoom(this.room.code)
      this.scene.start('MainMenuScene', { socket: this.socket })
    })

    if (this.room.creatorId === this.myId) {
      this.makeButton(cx, 480, 'Start Game', () => this.lobby.startGame(this.room.code))
    }

    this.lobby.onRoomUpdated(room => {
      this.room = room
      this.refreshPlayerList()
    })

    this.lobby.onGameStarted(room => {
      this.add.text(cx, this.scale.height / 2, 'Game Starting!', {
        fontSize: '48px', color: '#00ff88', fontFamily: 'monospace',
      }).setOrigin(0.5)
      this.time.delayedCall(1000, () => {
        this.scene.start('GameScene', { socket: this.socket, room })
      })
    })
  }

  private refreshPlayerList(): void {
    const lines = this.room.players.map(p => {
      const me = p.id === this.myId ? ' (you)' : ''
      const crown = p.id === this.room.creatorId ? ' ►' : ''
      const ready = p.ready ? ' ✓' : ' ○'
      return `${ready} ${p.name}${me}${crown}`
    })
    this.playerListText.setText(lines.join('\n'))
  }

  private makeButton(x: number, y: number, label: string, onClick: () => void): void {
    const bg = this.add.rectangle(x, y, 200, 48, 0x333355).setInteractive()
    this.add.text(x, y, label, { fontSize: '18px', color: '#ffffff', fontFamily: 'monospace' }).setOrigin(0.5)
    bg.on('pointerover', () => bg.setFillStyle(0x555599))
    bg.on('pointerout', () => bg.setFillStyle(0x333355))
    bg.on('pointerdown', onClick)
  }
}
