# Sunfall — PvP Tower Defense Game Design

**Date:** 2026-05-10
**Status:** Approved

---

## Overview

Sunfall is a browser-based real-time PvP tower defense game for 2–16 players. Players defend their lane with towers, earn Cinders, and send ships to attack opponents in a rotating target system. Last player (or team) standing wins.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Client | Phaser 3 + TypeScript |
| Server | Node.js + TypeScript + WebSockets (Socket.io) |
| Communication | WebSocket (Socket.io) |

No database required for the initial version — no accounts, no persistence.

---

## Architecture

```
Browser (Phaser + TypeScript)
  └── WebSocket (Socket.io)
        └── Node.js Game Server (TypeScript)
              ├── Lobby Manager (room creation, join codes, public browser)
              ├── Game Room (one per match, fully isolated)
              │     ├── Game Loop (server-authoritative, ~20Hz)
              │     ├── Tower Manager
              │     ├── Ship Manager
              │     ├── Economy Manager
              │     └── Target Rotation Manager
              └── State Broadcaster (delta updates to all clients)
```

- **Server-authoritative**: all game logic runs on the server. Clients send inputs and render what the server tells them.
- Each match runs in an isolated **Game Room** with its own game loop.
- Server ticks at ~20Hz, resolves all logic, broadcasts state deltas to all players in the room.

---

## Game Structure

### Match Format
- **2–16 players** per match
- **Free-for-all** or **team-based** (creator chooses)
- **Win condition**: last player/team standing — base HP reaches zero = eliminated

### Phases
1. **Prep phase** (10 seconds) — players place initial towers before any ships are sent
2. **Game phase** — 10-second rotating attack windows until one player/team remains

### Target Rotation
- Attack targets rotate automatically on a 10-second cycle
- All ships sent during a window go to the current target
- On window end, target advances to the next player in the circle
- Eliminated players are skipped
- In team mode, teammates are skipped — only enemies are targeted

---

## Lane Structure

Each player has their own lane — a rectangular path that ships travel along from entry point to base.

```
[Entry Point] →→→ ships travel →→→ [Base]
     ↑ towers placed on fixed grid slots alongside the path
```

- Ships sent by opponents appear at the entry point of your lane
- Your towers shoot at ships passing through your lane
- If a ship reaches your base, it deals damage
- Base has HP — reaching zero eliminates the player

---

## Tower System

**8 tower types**, each with **5 upgrade tiers**. Towers are placed on fixed grid slots alongside the lane.

| Tower | Role |
|---|---|
| **Cannon** | High damage, slow fire rate, single target |
| **Laser** | Continuous beam, effective vs armored ships |
| **Missile** | Splash damage, hits groups |
| **Sniper** | Very long range, high single-target damage |
| **Slow Tower** | Reduces ship speed, deals no damage |
| **Chain Lightning** | Jumps between nearby ships |
| **Shield Tower** | Buffs adjacent towers (range/fire rate) |
| **Flak** | Rapid fire, low damage, effective vs swarms |

### Upgrade Tiers
- 5 tiers per tower type
- Each tier increases stats significantly and changes the tower's appearance
- Upgrading replaces the previous tier (not additive)
- Costs scale exponentially: e.g. 100 → 250 → 600 → 1400 → 3000 Cinders

### Placement
- Fixed grid slots alongside the lane — not free placement
- Keeps the game fair and readable for all player counts

---

## Ship System

**6 ship types**, each with **5 upgrade tiers**. Ship upgrades are permanent — they apply to all future sends of that type.

| Ship | Role |
|---|---|
| **Scout** | Cheap, fast, low HP — harassment and lane reconnaissance |
| **Frigate** | Balanced, medium speed and HP |
| **Cruiser** | Slow, high HP, tanky — maximizes living income |
| **Swarm** | Sends 5 small ships at once, low individual HP |
| **Armored** | Very high armor, resistant to most towers |
| **Interceptor** | Fast + armored, very expensive — hard to stop |

### Ship Stats
Each ship has: **HP**, **armor**, **speed**, **base damage** (damage dealt to base if it reaches the end), and **income rate** (Cinders/second earned while alive in the enemy lane).

### Upgrade Tiers
- 5 tiers per ship type
- Each tier increases all stats and changes appearance
- Costs scale exponentially, same structure as towers
- Sending a ship costs Cinders per send (separate from upgrade cost, scales with tier)

### Scout — Dual Role
The Scout serves two purposes:
1. Cheap, fast harassment
2. **Reconnaissance** — a Scout traveling through the target's lane reveals full tower details (type + tier) for the duration of its travel, piercing fog of war

---

## Economy System

Players earn Cinders through three streams:

### Base Income
- Every 5 seconds, all players receive a fixed Cinders amount
- Income increases when a player eliminates an opponent — rewards aggression

### Kill Rewards
- Each time your tower destroys a ship, you earn Cinders proportional to the ship's tier
- Higher tier ships pay out more on kill

### Living Ship Income

Ships you send earn Cinders while alive in the target's lane through four stacking mechanics:

**1. Per-ship base income rate**
Each ship type has a distinct Cinders/second rate tied to its role:

| Ship | Income Rate | Notes |
|---|---|---|
| **Scout** | Low | Fast — earns quickly before dying or reaching the base |
| **Frigate** | Medium | Balanced earner |
| **Cruiser** | High | Slow — accumulates over a long journey |
| **Swarm** | Low (×5) | Each of the 5 ships earns individually — up to 5× income if they survive |
| **Armored** | Medium-High | Tanky — earns steadily through heavy fire |
| **Interceptor** | Medium | Fast + armored — earns reliably despite high cost |

**2. Upgrade tier multiplier**
Each upgrade tier increases the ship's income rate, not just its stats. A Tier 5 Cruiser earns significantly more per second than a Tier 1. Upgrading ships is an investment in future income, not just survivability.

**3. Lane position multiplier**
Ships earn more Cinders the deeper they are in the lane (closer to the base). A ship at 75% of the lane earns more per second than one at 25%. This creates urgency for defenders — letting ships advance is costly. It also rewards attackers who invest in ships that can push deep.

**4. Base breach bonus**
If a ship reaches the base, it deals damage **and** triggers a one-time Cinders bonus proportional to the ship's tier and remaining HP. A high-tier ship that survives the full lane pays out significantly on breach.

**Defender incentive**
Defenders are incentivized to kill ships early — every second a ship lives and every step it advances earns the attacker more Cinders. Slow Tower becomes economically valuable, not just defensively.

### Spending
| Action | Cost |
|---|---|
| Place tower | Fixed cost per tower type |
| Upgrade tower | Exponential per tier |
| Upgrade ship type | Exponential per tier |
| Send ship | Flat cost per send, scales with ship tier |

### Starting Cinders
Players begin with enough Cinders to place 2–3 towers, forcing immediate strategic decisions.

### Economy Tension
The core trade-off each player faces every 10-second window:
- **Defend** — place or upgrade towers
- **Attack** — send ships (and earn living income)
- **Invest** — upgrade ship types for future sends

---

## Fog of War

- By default, the target's lane preview shows tower **positions only** — not types or upgrade tiers
- The preview is a **snapshot** taken at the start of the current 10-second window, not a live feed
- Defenders can change their lane between windows without the attacker seeing it in real time
- A **Scout ship** pierces fog of war — full tower details are revealed while the Scout is alive in the lane, and persist until the next 10-second window snapshot resets them

---

## Lobby System

### Room Types
| Type | Description |
|---|---|
| **Private** | Join by code only (e.g. `SUNFALL-4X7K`) |
| **Public** | Listed in the public lobby browser |
| **Quick Join** | Instantly joins any available public room |

### Lobby Flow
1. Player creates a room — sets max players (2–16), free-for-all or team mode
2. Share join code with friends, or make it public
3. Players join and see the player list with ready status
4. In team mode, creator assigns teams before starting
5. Creator hits Start — 10-second prep phase begins

### No Accounts Required
No login, no registration. Join and play.

### Reconnection
- If a player disconnects, their lane keeps running (towers still fire, ships still move)
- 30-second reconnection window before the player is eliminated

---

## Client UI

### Main Screen
- Quick Join button
- Create Room button
- Browse Public Rooms list
- Join by code input

### Lobby Screen
- Player list with ready status
- Team assignment panel (team mode)
- Start button (room creator only)

### In-Game Layout

```
┌──────────────────────────────────────────────────┐
│   [Player status panel — all players: HP, ships] │
├──────────────────────────┬───────────────────────┤
│                          │                       │
│   YOUR LANE              │  TARGET LANE          │
│   (towers + ships)       │  (snapshot + fog)     │
│                          │                       │
├──────────────────────────┴───────────────────────┤
│  [Tower shop] [Ship shop] [Cinders: 450] [Timer: 7s]│
└──────────────────────────────────────────────────┘
```

- **Your lane** — main view, click grid slots to place/upgrade towers
- **Target lane** — snapshot preview with fog of war, shows current attack target
- **Bottom bar** — tower shop, ship shop, current Cinders, 10-second countdown timer
- **Top panel** — all players with base HP bars, ships-in-flight count, eliminated indicator
- Timer counts down the current attack window; when it hits zero, target advances

---

## Server Game Loop (20Hz)

Each tick (~50ms):
1. Move all ships along their lanes
2. Resolve tower attacks (find targets in range, apply damage)
3. Apply living ship income to ship senders
4. Check for ships reaching the base (apply base damage to base HP)
5. Check for eliminated players (base HP ≤ 0)
6. Tick base income timer (every 5s)
7. Advance target rotation timer (every 10s)
8. Broadcast state delta to all clients in the room

---

## Scope — Not In V1

- Player accounts or persistent stats
- Replay system
- Spectator mode
- Mobile support
- Sound/music (placeholder only)
- Ranked matchmaking
