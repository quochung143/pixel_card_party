# Architecture

## Overview

```
 Browser (React + Phaser)                 Node server                         Storage
 ┌────────────────────────┐   HTTPS   ┌──────────────────────────┐
 │ screens (React Router) │──/api────▶│ Express REST (http.ts)   │──────▶ PostgreSQL (Prisma)
 │ Zustand stores         │           │  auth, profile, friends, │        users, rooms, matches,
 │ Phaser TableScene      │◀─socket──▶│  history, room list      │        stats, achievements
 └────────────────────────┘    WSS    │ Socket.IO (socket.ts)    │
                                      │  RoomManager (rooms.ts)  │──────▶ Redis (optional)
                                      │  GameModule engines      │        online presence
                                      └──────────────────────────┘
```

In production Caddy sits in front: it serves the built client and proxies `/api` and `/socket.io` to the server.

## Server-authoritative games

The browser never decides anything about the game. It sends an **intent** (`game:action`), the server validates and applies it, and every player receives a fresh **snapshot** filtered for them.

Each game is a `GameModule` (`packages/server/src/games/types.ts`):

| Method                               | Purpose                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `initialize`                         | build the starting state from seats, settings and an RNG                 |
| `parseAction`                        | structural check of untrusted input (returns `null` if malformed)        |
| `validateAction`                     | rule check against the current state: turn order, legality, amounts      |
| `processAction`                      | apply the action, return new state + public events + log lines           |
| `getPublicState`                     | what everybody may see (hand _counts_, not hands)                        |
| `getPlayerPrivateState`              | what one player may additionally see (their hand, peeked cards, options) |
| `getActivePlayers`                   | who is expected to act (drives turn indicators)                          |
| `getTimer`                           | next automatic step: turn timeout or a system step (e.g. dealer play)    |
| `removePlayer`                       | a player left or forfeited mid-match                                     |
| `checkGameOver` / `calculateResults` | end detection and placements                                             |

Engines are pure and synchronous: no sockets, no clock, no `Math.random`. Randomness comes from an injected `Rng` (`crypto.randomInt` in production, a seeded generator in tests), so every engine is unit-tested deterministically, including long random "bot" simulations that check invariants such as card and chip conservation.

The room passes a `structuredClone` of the state into `processAction`, so a throwing engine can never leave a half-mutated match behind.

Automatic moves (turn timeouts, stage clears) are actions from the `SYSTEM` actor, scheduled by the room from `getTimer`. A timeout therefore goes through exactly the same validation path as a player action.

### Hidden information

Snapshots are built per recipient: `public` from `getPublicState`, `private` from `getPlayerPrivateState(state, userId)`. Hands, the deck order, peeked cards and Scanner results are never in another player's snapshot. Tests assert, for each game, that serialized public state contains no private fields.

### Action safety

- **Authentication** – the socket handshake carries the JWT; unauthenticated sockets are refused.
- **Turn / legality** – `validateAction` on the server.
- **Duplicates** – each action carries a client `actionId`; the room remembers the last 200 ids per player and rejects repeats (`DUPLICATE`).
- **Stale clients** – each action carries the snapshot `version` it was based on; older versions are rejected (`STALE`) and the client resyncs.
- **Rate limits** – token buckets per socket and event (`realtime/rateLimit.ts`), plus an HTTP limit on login/register.
- **Input** – all payloads are `unknown` until parsed; chat is stripped of control characters and capped at 200 characters.

## Rooms

`RoomManager` (`realtime/rooms.ts`) owns every live room in memory.

Lifecycle: `WAITING → READY → STARTING → PLAYING → FINISHED → WAITING` (rematch). `READY` means every seated player is ready and the minimum player count is met; the host can then start. `STARTING` is a short countdown during which a leave aborts back to `WAITING`.

- A user sits in at most one room. Creating or joining another room leaves the current one (forfeiting a running match).
- Hosts migrate to the next player when the host leaves.
- Changing settings resets everyone's ready flag.
- Room codes use an unambiguous alphabet (no `0/O/1/I`).
- Room records and results are written to PostgreSQL; live game state is not (see _Limitations_).

### Reconnects

On joining, a player receives a secret **seat token** (stored in `sessionStorage`). If the socket drops:

1. Others receive `player:disconnected` with the grace period.
2. The seat is held for `RECONNECT_GRACE_SECONDS` (shorter while waiting in a lobby). Turn timers keep running, so a disconnected player times out rather than blocking the table.
3. The client reconnects automatically and sends `game:reconnect { code, seatToken }`; it receives the full room, snapshot and chat again.
4. If the grace period expires, the player is removed (forfeit in a running match).

A seat can be attached to several sockets (e.g. two tabs of the same account); it only counts as disconnected when the last one is gone.

## Persistence

`Store` (`store/types.ts`) has two implementations: `PrismaStore` (PostgreSQL) and `MemoryStore` (tests, no-database development). Prisma models: `User`, `UserProfile`, `Friend`, `GameRoom`, `RoomPlayer`, `Match`, `MatchPlayer`, `GameStatistics`, `Achievement`, `UserCosmetic`.

When a match finishes, the room records the match and per-player placements, updates statistics, evaluates achievements, and grants cosmetic rewards (avatars, colors, card backs). Profile edits check cosmetic ownership on the server.

## Client

- **React** renders every screen, the HUD around the table, controls, chat and modals.
- **Phaser** renders the table. Each game has a `Scene` (extends `TableScene`) and a React `Controls` component, registered in `packages/client/src/game/registry.ts`. The scene is redrawn from each snapshot; card sprites are pooled by card id and tweened from their old to new position, which is where the deal/play/flip animations come from.
- Every action available on the canvas is also reachable through accessible buttons (visually hidden hand lists, labelled controls), so the games are keyboard and screen-reader playable.
- All art (cards, avatars, icons, fonts for the canvas) is drawn procedurally at runtime; sound effects and music are synthesized with WebAudio.

## Adding a game

1. Add view types to `packages/shared/src/games/` and a catalog entry (rules, tutorial, settings) in `catalog.ts`.
2. Implement a `GameModule` in `packages/server/src/games/<id>/engine.ts`, register it in `games/registry.ts`, and add engine tests.
3. Add a scene and controls in `packages/client/src/game/` and register them in `registry.ts`.

## Limitations

- **Single server instance.** Live rooms and timers live in the server's memory, so the game server cannot be horizontally scaled yet; Redis only shares presence. Scaling out would need sticky sessions plus room ownership (e.g. Socket.IO Redis adapter and a room → instance map).
- A server restart ends running matches: live rooms are dropped and their database records keep the last status written. Players simply create a new room.
