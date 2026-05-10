import Phaser from 'phaser'
import { SocketClient } from '../network/SocketClient'
import { GameClient } from '../game/GameClient'
import type { GameRoomState, PlayerState } from '../game/types'
import type { Room } from '../lobby/types'

const MY_LANE_X = 320
const TARGET_LANE_X = 960
const LANE_W = 260
const LANE_H = 500
const LANE_Y = 90

export class GameScene extends Phaser.Scene {
  private socket!: SocketClient
  private gameClient!: GameClient
  private roomCode!: string
  private myId!: string
  private state: GameRoomState | null = null
  private phaseText!: Phaser.GameObjects.Text
  private myHpText!: Phaser.GameObjects.Text
  private targetHpText!: Phaser.GameObjects.Text
  private playerStatusGroup!: Phaser.GameObjects.Group
  private shipGraphics!: Phaser.GameObjects.Graphics

  constructor() {
    super({ key: 'GameScene' })
  }

  init(data: { socket: SocketClient; room: Room }): void {
    this.socket = data.socket
    this.roomCode = data.room.code
    this.myId = this.socket.id
    this.gameClient = new GameClient(this.socket)
  }

  create(): void {
    const cx = this.scale.width / 2

    // Lane backgrounds
    this.add.rectangle(MY_LANE_X, LANE_Y + LANE_H / 2, LANE_W, LANE_H, 0x0d1f0d)
    this.add.rectangle(TARGET_LANE_X, LANE_Y + LANE_H / 2, LANE_W, LANE_H, 0x1f0d0d)

    // Lane labels
    this.add.text(MY_LANE_X, LANE_Y - 18, 'YOUR LANE', {
      fontSize: '13px', color: '#44ff44', fontFamily: 'monospace',
    }).setOrigin(0.5)
    this.add.text(TARGET_LANE_X, LANE_Y - 18, 'TARGET LANE', {
      fontSize: '13px', color: '#ff4444', fontFamily: 'monospace',
    }).setOrigin(0.5)

    // HP text above each lane
    this.myHpText = this.add.text(MY_LANE_X, LANE_Y - 36, '', {
      fontSize: '14px', color: '#88ff88', fontFamily: 'monospace',
    }).setOrigin(0.5)
    this.targetHpText = this.add.text(TARGET_LANE_X, LANE_Y - 36, '', {
      fontSize: '14px', color: '#ff8888', fontFamily: 'monospace',
    }).setOrigin(0.5)

    // Phase text
    this.phaseText = this.add.text(cx, 28, '', {
      fontSize: '22px', color: '#ffffff', fontFamily: 'monospace',
    }).setOrigin(0.5)

    // Ship graphics layer
    this.shipGraphics = this.add.graphics()

    // Player status group (rebuilt on each state update)
    this.playerStatusGroup = this.add.group()

    // Send Ship button
    const btn = this.add.rectangle(cx, 655, 200, 48, 0x333355).setInteractive()
    this.add.text(cx, 655, 'Send Ship', {
      fontSize: '18px', color: '#ffffff', fontFamily: 'monospace',
    }).setOrigin(0.5)
    btn.on('pointerover', () => btn.setFillStyle(0x555599))
    btn.on('pointerout', () => btn.setFillStyle(0x333355))
    btn.on('pointerdown', () => this.gameClient.sendShip(this.roomCode))

    this.gameClient.onGameState(state => {
      this.state = state
      this.renderState()
    })
  }

  private renderState(): void {
    if (!this.state) return
    const { phase, prepTicksLeft, players, winnerId } = this.state
    const cx = this.scale.width / 2

    // Phase text
    if (phase === 'prep') {
      const secs = Math.ceil(prepTicksLeft / 20)
      this.phaseText.setText(`PREP  ${secs}s`).setColor('#ffff44')
    } else if (phase === 'game') {
      this.phaseText.setText('GAME').setColor('#44ff44')
    } else {
      const winner = players.find(p => p.socketId === winnerId)
      const msg = winnerId === this.myId ? 'YOU WIN!' : `${winner?.name ?? 'Unknown'} wins!`
      this.phaseText.setText(msg).setColor('#ff6600')
    }

    // Per-lane HP text
    const myState = players.find(p => p.socketId === this.myId)
    const targetState = myState ? players.find(p => p.socketId === myState.targetId) : undefined

    this.myHpText.setText(myState ? `${myState.baseHp}/${myState.maxBaseHp} HP` : '')
    this.targetHpText.setText(targetState ? `${targetState.baseHp}/${targetState.maxBaseHp} HP` : '')

    // Player status row at bottom
    this.playerStatusGroup.clear(true, true)
    players.forEach((p, i) => {
      const x = 100 + i * 130
      const y = 700
      const color = p.eliminated ? '#555555' : p.socketId === this.myId ? '#44ff44' : '#ff8888'
      this.playerStatusGroup.add(
        this.add.text(x, y, `${p.name}\n${p.baseHp}HP`, {
          fontSize: '12px', color, fontFamily: 'monospace', align: 'center',
        }).setOrigin(0.5)
      )
    })

    // Draw ships
    this.shipGraphics.clear()

    if (myState) {
      for (const ship of myState.ships) {
        const y = LANE_Y + ship.progress * LANE_H
        this.shipGraphics.fillStyle(0xff4444)
        this.shipGraphics.fillRect(MY_LANE_X - 10, y - 6, 20, 12)
      }
    }

    if (targetState) {
      for (const ship of targetState.ships) {
        const y = LANE_Y + ship.progress * LANE_H
        this.shipGraphics.fillStyle(0x44ff44)
        this.shipGraphics.fillRect(TARGET_LANE_X - 10, y - 6, 20, 12)
      }
    }
  }
}
