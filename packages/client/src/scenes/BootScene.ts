import Phaser from 'phaser'
import { SocketClient } from '../network/SocketClient'

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3001'

export class BootScene extends Phaser.Scene {
  private statusText!: Phaser.GameObjects.Text

  constructor() {
    super({ key: 'BootScene' })
  }

  create(): void {
    const cx = this.scale.width / 2
    const cy = this.scale.height / 2

    this.statusText = this.add
      .text(cx, cy, 'Connecting to server...', {
        fontSize: '24px',
        color: '#ffffff',
        fontFamily: 'monospace',
      })
      .setOrigin(0.5)

    const socket = new SocketClient(SERVER_URL)
    socket
      .connect()
      .then(() => {
        this.statusText.setText('Connected!')
        this.statusText.setColor('#00ff88')
        this.time.delayedCall(500, () => {
          this.scene.start('MainMenuScene', { socket })
        })
      })
      .catch(() => {
        this.statusText.setText('Connection failed — is the server running?')
        this.statusText.setColor('#ff4444')
      })
  }
}
