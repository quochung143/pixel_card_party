# Socket protocol

Types live in [`packages/shared/src/protocol.ts`](../packages/shared/src/protocol.ts); this page explains them.

## Connecting

Socket.IO path `/socket.io`, same origin as the client. Authenticate in the handshake:

```ts
io({ auth: { token: '<JWT from /api/auth/login or /register>' } });
```

Connections without a valid token are refused with `UNAUTHORIZED`.

## Requests and acknowledgements

Every client → server event takes a payload and an acknowledgement callback:

```ts
type AckResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: ErrorCode };
```

| Code           | Meaning                                                    |
| -------------- | ---------------------------------------------------------- |
| `UNAUTHORIZED` | not logged in / bad token                                  |
| `NOT_FOUND`    | room or user does not exist                                |
| `FORBIDDEN`    | e.g. only the host can start, kick or change settings      |
| `INVALID`      | malformed payload or illegal move                          |
| `RATE_LIMITED` | too many requests (see limits below)                       |
| `STALE`        | action based on an old snapshot version; resync and retry  |
| `DUPLICATE`    | this `actionId` was already processed                      |
| `FULL`         | room is full                                               |
| `STATE`        | not allowed in the current room state (e.g. match running) |

## Client → server

| Event             | Payload                                                          | Ack data            |
| ----------------- | ---------------------------------------------------------------- | ------------------- |
| `room:create`     | `{ gameId, isPrivate, name?, maxPlayers?, settings? }`           | `JoinedRoomPayload` |
| `room:join`       | `{ code }`                                                       | `JoinedRoomPayload` |
| `room:quick-play` | `{ gameId }` – joins the fullest open public room or creates one | `JoinedRoomPayload` |
| `room:leave`      | `{}`                                                             | `null`              |
| `room:ready`      | `{ ready }`                                                      | `null`              |
| `room:settings`   | `{ settings?, isPrivate?, maxPlayers?, name? }` (host)           | `null`              |
| `room:kick`       | `{ userId }` (host, not during a match)                          | `null`              |
| `room:invite`     | `{ userId }` – accepted, online friends only                     | `null`              |
| `room:list`       | `{ gameId? }` – open public rooms                                | `{ rooms }`         |
| `room:return`     | `{}` – host moves a finished room back to the lobby              | `null`              |
| `game:start`      | `{}` (host, room `READY`)                                        | `null`              |
| `game:action`     | `{ actionId, version, action }`                                  | `{ version }`       |
| `game:chat`       | `{ text }` (≤ 200 chars)                                         | `null`              |
| `game:reconnect`  | `{ code, seatToken }`                                            | `JoinedRoomPayload` |

`JoinedRoomPayload = { room, seatToken, snapshot, chat, results }`. Keep `seatToken` secret; it reclaims the seat after a network drop.

### Game actions

`action` is game specific and validated on the server. Examples:

| Game         | Actions                                                                                                                                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color Clash  | `play {cardId, color?, targetId?, callLast?}`, `draw`, `pass`, `callLast`, `catch {targetId}`                                                                                                                           |
| Fuse Frenzy  | `draw`, `play {cardId, targetId?}`, `combo {cardIds, targetId, namedKind?}`, `arrange {cardIds}` (Rewire), `pick {cardId}` (Salvage), `blindplay` (Blindfold: play a random card), `defuse {position}`                  |
| Mask & Bluff | `play {cardIds, theme?}` (theme only when leading), `pass`, `challenge`                                                                                                                                                 |
| Lucky Dig    | `draw` (dig one card), `bank`                                                                                                                                                                                           |
| Night Thief  | `choose {itemId}`, `clue {attr}`, `smoke`, `disguise {itemId}`, `investigate {targetId}`, `watch {targetId}`, `vote {targetId \| null}`                                                                                 |
| Punchline    | `submit {cardIds}` (one id per blank, in order), `vote {submissionId}`, `next`                                                                                                                                          |
| Hell's Drink | `pick {role}`, `play {cardId, glassIds?, targetIds?, value?}`, `ability {abilityId, glassIds?, targetIds?, value?}`, `give {cardId, targetId}` (Team Battle), `pass`, `drink {glassId}`, `ban`, `allow`, `duel {index}` |

## Server → client

| Event                  | Payload                                             |
| ---------------------- | --------------------------------------------------- |
| `room:updated`         | `RoomView` – status, players, ready flags, settings |
| `room:player-joined`   | `{ room, player }`                                  |
| `room:player-left`     | `{ room, userId, kicked? }`                         |
| `room:kicked`          | `{ code }` – sent to the kicked player              |
| `game:started`         | `GameSnapshot`                                      |
| `game:state-updated`   | `GameSnapshot` (after every accepted action)        |
| `game:turn-changed`    | `{ activePlayerIds, deadline }`                     |
| `game:action-rejected` | `{ actionId, reason, code? }`                       |
| `game:finished`        | `MatchResults` – placements, scores, achievements   |
| `game:chat`            | `ChatMessage` (system messages included)            |
| `player:disconnected`  | `{ userId, graceSeconds }`                          |
| `player:reconnected`   | `{ userId }`                                        |
| `invite:received`      | `{ from, code, gameId }`                            |
| `presence:changed`     | `{ userId, online }` – sent to friends              |

### Snapshots

```ts
interface GameSnapshot {
  gameId;
  roomCode;
  version: number; // increases with every accepted action
  public: unknown; // same for everyone
  private: unknown; // only for the recipient
  activePlayerIds: string[];
  deadline: number | null; // epoch ms of the current turn timer
  serverTime: number; // lets the client correct clock skew for the timer bar
  log: LogEntry[]; // recent human-readable log
  events: GameEventView[]; // what just happened (drives animations and sounds)
}
```

Clients ignore snapshots with a lower `version` than the one they have.

## Rate limits (per socket)

Token buckets, `capacity` burst then `refill/second`:

| Event             | Capacity | Refill/s |
| ----------------- | -------- | -------- |
| `game:action`     | 10       | 5        |
| `game:chat`       | 5        | 1        |
| `room:create`     | 3        | 0.2      |
| `room:join`       | 6        | 1        |
| `room:quick-play` | 3        | 0.5      |
| `room:invite`     | 5        | 0.5      |
| everything else   | 20       | 10       |

HTTP: `/api/auth/login` and `/api/auth/register` allow 20 requests per minute per IP.

## REST API (summary)

`GET /api/health` · `POST /api/auth/register` · `POST /api/auth/login` · `GET/PATCH /api/me` · `GET /api/users/search?q=` · `GET /api/users/:id/profile` · `GET /api/matches` · `GET /api/rooms` · `GET /api/friends` · `POST /api/friends/request` · `POST /api/friends/:userId/accept` · `DELETE /api/friends/:userId`

All but health, register and login require `Authorization: Bearer <token>`.
