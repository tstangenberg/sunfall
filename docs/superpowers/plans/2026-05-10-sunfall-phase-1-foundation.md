# Sunfall Phase 1: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set up the pnpm monorepo with a Vite + Phaser 3 TypeScript client and a Node.js + Socket.io TypeScript server, verified by a working WebSocket ping/pong connection.

**Architecture:** Two packages under `packages/` — `client` (Vite dev server port 3000, Phaser 3) and `server` (Node.js port 3001, Socket.io). The server exports a `createServer()` factory for testability. The client connects on load and shows connection status in a Phaser scene.

**Tech Stack:** pnpm 9, TypeScript 5, Vite 5, Phaser 3.88, Node.js 20, Socket.io 4, Vitest 2, concurrently 8

---

## File Structure

```
sunfall/
├── package.json                          # workspace root — dev/build/test scripts
├── pnpm-workspace.yaml                   # packages: [packages/*]
├── packages/
│   ├── client/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vite.config.ts
│   │   ├── index.html                    # mounts #app div, loads main.ts
│   │   └── src/
│   │       ├── main.ts                   # creates Phaser.Game, registers BootScene
│   │       ├── scenes/
│   │       │   └── BootScene.ts          # connects to server, shows status text
│   │       └── network/
│   │           ├── SocketClient.ts       # thin Socket.io-client wrapper
│   │           └── __tests__/
│   │               └── SocketClient.test.ts
│   └── server/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts                  # calls createServer(), starts on PORT or 3001
│           ├── server.ts                 # createServer() — returns { io, httpServer, close() }
│           ├── connection.ts             # registers socket event handlers (ping → pong)
│           └── __tests__/
│               └── connection.test.ts    # vitest — real socket.io-client, tests ping/pong
```

---

## Task 1: Monorepo Scaffold

**Files:**
- Create: `package.json`
- Create: `pnpm-workspace.yaml`

- [ ] **Step 1: Create the workspace root `package.json`**

```json
{
  "name": "sunfall",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "concurrently \"pnpm dev:server\" \"pnpm dev:client\"",
    "dev:server": "pnpm --filter @sunfall/server dev",
    "dev:client": "pnpm --filter @sunfall/client dev",
    "test": "pnpm --recursive test",
    "build": "pnpm --recursive build"
  },
  "devDependencies": {
    "concurrently": "^8.2.0"
  }
}
```

- [ ] **Step 2: Create `pnpm-workspace.yaml`**

```yaml
packages:
  - 'packages/*'
```

- [ ] **Step 3: Install root dependencies**

Run: `pnpm install`
Expected: `node_modules/.pnpm` created, `concurrently` installed.

- [ ] **Step 4: Commit**

```bash
git add package.json pnpm-workspace.yaml pnpm-lock.yaml
git commit -m "chore: init pnpm monorepo"
```

---

## Task 2: Server Package Scaffold

**Files:**
- Create: `packages/server/package.json`
- Create: `packages/server/tsconfig.json`

- [ ] **Step 1: Create `packages/server/package.json`**

```json
{
  "name": "@sunfall/server",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "test": "vitest run"
  },
  "dependencies": {
    "socket.io": "^4.7.5"
  },
  "devDependencies": {
    "@types/node": "^20.12.0",
    "socket.io-client": "^4.7.5",
    "tsx": "^4.7.2",
    "typescript": "^5.4.5",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: Create `packages/server/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Install server dependencies**

Run: `pnpm --filter @sunfall/server install`
Expected: `socket.io`, `tsx`, `vitest`, `socket.io-client` installed under `packages/server/node_modules`.

- [ ] **Step 4: Commit**

```bash
git add packages/server/
git commit -m "chore: add server package scaffold"
```

---

## Task 3: Write Failing Server Tests

**Files:**
- Create: `packages/server/src/__tests__/connection.test.ts`

- [ ] **Step 1: Create the test file**

```typescript
// packages/server/src/__tests__/connection.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AddressInfo } from 'net'
import { io as ioc, Socket } from 'socket.io-client'
import { createServer } from '../server.js'

describe('connection', () => {
  let server: ReturnType<typeof createServer>
  let port: number

  beforeEach(async () => {
    server = createServer()
    await new Promise<void>(resolve => {
      server.httpServer.listen(0, resolve)
    })
    port = (server.httpServer.address() as AddressInfo).port
  })

  afterEach(() => {
    server.close()
  })

  it('accepts a client connection', async () => {
    const client: Socket = ioc(`http://localhost:${port}`)
    await new Promise<void>(resolve => client.on('connect', resolve))
    expect(client.connected).toBe(true)
    client.disconnect()
  })

  it('responds to ping with pong', async () => {
    const client: Socket = ioc(`http://localhost:${port}`)
    await new Promise<void>(resolve => client.on('connect', resolve))

    const response = await new Promise<string>(resolve => {
      client.on('pong', (msg: string) => resolve(msg))
      client.emit('ping')
    })

    expect(response).toBe('pong')
    client.disconnect()
  })
})
```

- [ ] **Step 2: Run the tests — verify they fail**

Run: `pnpm --filter @sunfall/server test`
Expected: FAIL with `Cannot find module '../server.js'`

- [ ] **Step 3: Commit**

```bash
git add packages/server/src/__tests__/connection.test.ts
git commit -m "test: add failing server connection tests"
```

---

## Task 4: Implement Server to Pass Tests

**Files:**
- Create: `packages/server/src/server.ts`
- Create: `packages/server/src/connection.ts`
- Create: `packages/server/src/index.ts`

- [ ] **Step 1: Create `packages/server/src/connection.ts`**

```typescript
import type { Socket } from 'socket.io'

export function registerConnectionHandlers(socket: Socket): void {
  socket.on('ping', () => {
    socket.emit('pong', 'pong')
  })
}
```

- [ ] **Step 2: Create `packages/server/src/server.ts`**

```typescript
import { createServer as createHttpServer } from 'http'
import { Server as SocketIOServer } from 'socket.io'
import { registerConnectionHandlers } from './connection.js'

export function createServer() {
  const httpServer = createHttpServer()
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*' },
  })

  io.on('connection', socket => {
    registerConnectionHandlers(socket)
  })

  return {
    io,
    httpServer,
    close(): void {
      io.close()
      httpServer.close()
    },
  }
}
```

- [ ] **Step 3: Create `packages/server/src/index.ts`**

```typescript
import { createServer } from './server.js'

const PORT = Number(process.env.PORT) || 3001
const { httpServer } = createServer()

httpServer.listen(PORT, () => {
  console.log(`Sunfall server running on port ${PORT}`)
})
```

- [ ] **Step 4: Run the tests — verify they pass**

Run: `pnpm --filter @sunfall/server test`
Expected: PASS — 2 tests passing.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/
git commit -m "feat: add server with Socket.io connection handler"
```

---

## Task 5: Client Package Scaffold

**Files:**
- Create: `packages/client/package.json`
- Create: `packages/client/tsconfig.json`
- Create: `packages/client/vite.config.ts`
- Create: `packages/client/index.html`

- [ ] **Step 1: Create `packages/client/package.json`**

```json
{
  "name": "@sunfall/client",
  "version": "0.1.0",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "test": "vitest run"
  },
  "dependencies": {
    "phaser": "^3.88.0",
    "socket.io-client": "^4.7.5"
  },
  "devDependencies": {
    "@types/node": "^20.12.0",
    "typescript": "^5.4.5",
    "vite": "^5.2.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: Create `packages/client/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "sourceMap": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "esModuleInterop": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["vite/client"]
  },
  "include": ["src"]
}
```

- [ ] **Step 3: Create `packages/client/vite.config.ts`**

```typescript
import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    port: 3000,
  },
  build: {
    outDir: 'dist',
  },
})
```

- [ ] **Step 4: Create `packages/client/index.html`**

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Sunfall</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { background: #1a1a2e; display: flex; justify-content: center; align-items: center; height: 100vh; }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 5: Install client dependencies**

Run: `pnpm --filter @sunfall/client install`
Expected: `phaser`, `socket.io-client`, `vite` installed.

- [ ] **Step 6: Commit**

```bash
git add packages/client/
git commit -m "chore: add client package scaffold"
```

---

## Task 6: SocketClient with Unit Test

**Files:**
- Create: `packages/client/src/network/SocketClient.ts`
- Create: `packages/client/src/network/__tests__/SocketClient.test.ts`

- [ ] **Step 1: Write the failing test first**

```typescript
// packages/client/src/network/__tests__/SocketClient.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockSocket = {
  connected: false,
  once: vi.fn(),
  on: vi.fn(),
  emit: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
}

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => mockSocket),
}))

beforeEach(() => {
  vi.clearAllMocks()
  mockSocket.connected = false
  mockSocket.once.mockImplementation((event: string, cb: () => void) => {
    if (event === 'connect') cb()
  })
})

describe('SocketClient', () => {
  it('resolves connect() once the socket connects', async () => {
    const { SocketClient } = await import('../SocketClient')
    const client = new SocketClient('http://localhost:3001')
    await expect(client.connect()).resolves.toBeUndefined()
    expect(mockSocket.connect).toHaveBeenCalled()
  })

  it('forwards emit to the underlying socket', async () => {
    const { SocketClient } = await import('../SocketClient')
    const client = new SocketClient('http://localhost:3001')
    client.emit('ping')
    expect(mockSocket.emit).toHaveBeenCalledWith('ping', undefined)
  })

  it('registers event listeners via on()', async () => {
    const { SocketClient } = await import('../SocketClient')
    const client = new SocketClient('http://localhost:3001')
    const handler = vi.fn()
    client.on('pong', handler)
    expect(mockSocket.on).toHaveBeenCalledWith('pong', handler)
  })

  it('disconnects the underlying socket', async () => {
    const { SocketClient } = await import('../SocketClient')
    const client = new SocketClient('http://localhost:3001')
    client.disconnect()
    expect(mockSocket.disconnect).toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run the test — verify it fails**

Run: `pnpm --filter @sunfall/client test`
Expected: FAIL with `Cannot find module '../SocketClient'`

- [ ] **Step 3: Implement `SocketClient.ts`**

```typescript
// packages/client/src/network/SocketClient.ts
import { io, type Socket } from 'socket.io-client'

export class SocketClient {
  private socket: Socket

  constructor(url: string) {
    this.socket = io(url, { autoConnect: false })
  }

  connect(): Promise<void> {
    return new Promise(resolve => {
      this.socket.once('connect', resolve)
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
}
```

- [ ] **Step 4: Run the tests — verify they pass**

Run: `pnpm --filter @sunfall/client test`
Expected: PASS — 4 tests passing.

- [ ] **Step 5: Commit**

```bash
git add packages/client/src/network/
git commit -m "feat: add SocketClient with unit tests"
```

---

## Task 7: BootScene and Phaser Entry Point

**Files:**
- Create: `packages/client/src/scenes/BootScene.ts`
- Create: `packages/client/src/main.ts`

- [ ] **Step 1: Create `packages/client/src/scenes/BootScene.ts`**

```typescript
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
      })
      .catch(() => {
        this.statusText.setText('Connection failed — is the server running?')
        this.statusText.setColor('#ff4444')
      })
  }
}
```

- [ ] **Step 2: Create `packages/client/src/main.ts`**

```typescript
import Phaser from 'phaser'
import { BootScene } from './scenes/BootScene'

new Phaser.Game({
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  backgroundColor: '#1a1a2e',
  scene: [BootScene],
  parent: 'app',
})
```

- [ ] **Step 3: Commit**

```bash
git add packages/client/src/
git commit -m "feat: add Phaser BootScene with server connection status"
```

---

## Task 8: Smoke Test the Full Stack

- [ ] **Step 1: Install all workspace dependencies**

Run: `pnpm install`
Expected: All packages resolved, lockfile updated.

- [ ] **Step 2: Run all tests**

Run: `pnpm test`
Expected: 6 tests passing across server and client packages, 0 failures.

- [ ] **Step 3: Start the server in one terminal**

Run: `pnpm dev:server`
Expected: `Sunfall server running on port 3001`

- [ ] **Step 4: Start the client in another terminal**

Run: `pnpm dev:client`
Expected: Vite dev server starts at `http://localhost:3000`

- [ ] **Step 5: Open the browser**

Navigate to: `http://localhost:3000`
Expected: Dark background canvas with text "Connected!" in green (`#00ff88`).

- [ ] **Step 6: Commit**

```bash
git add pnpm-lock.yaml
git commit -m "chore: lock full workspace dependencies"
```

---

## Next Phase

Phase 2 covers the Lobby system: room creation, join codes, private/public/quick-join, and the lobby UI.
See: `docs/superpowers/plans/2026-05-10-sunfall-phase-2-lobby.md` (to be written).
