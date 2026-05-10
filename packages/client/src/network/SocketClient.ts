import { io, type Socket } from 'socket.io-client'

export class SocketClient {
  private socket: Socket

  constructor(url: string) {
    this.socket = io(url, { autoConnect: false })
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket.once('connect', resolve)
      this.socket.once('connect_error', reject)
      this.socket.connect()
    })
  }

  on<T>(event: string, callback: (data: T) => void): void {
    this.socket.on(event, callback)
  }

  emit(event: string, data?: unknown): void {
    this.socket.emit(event, data)
  }

  disconnect(): void {
    this.socket.disconnect()
  }

  get connected(): boolean {
    return this.socket.connected
  }

  get id(): string {
    return this.socket.id ?? ''
  }
}
