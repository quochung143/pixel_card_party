# PIXEL PARTY

An online multiplayer card game collection with a cozy pixel-art look. Seven games share one platform: accounts, friends, lobbies, private rooms, chat, reconnects, match history, statistics and achievements.

| Game         | Players | Inspired by                                                                                 |
| ------------ | ------- | ------------------------------------------------------------------------------------------- |
| Color Clash  | 2–6     | classic color-matching shedding games                                                       |
| Fuse Frenzy  | 2–5     | bomb-drawing survival games, plus a Fuse Meter                                              |
| Mask & Bluff | 3–6     | original bluffing game                                                                      |
| Lucky Dig    | 2–5     | original push-your-luck game                                                                |
| Night Thief  | 4–8     | original social deduction game                                                              |
| Punchline    | 3–10    | fill-in-the-blank party game with anonymous voting (Vietnamese cards)                       |
| Hell's Drink | 2–5     | original survival party game: roles, hidden glasses, 24 action cards, events, solo or teams |

All names, card designs, artwork and sounds are original and drawn procedurally in code.

Each game has optional **expansion packs** with extra cards (seven for Fuse Frenzy, three for Color Clash and Lucky Dig, two for Mask & Bluff and Night Thief; Punchline has a prompt topic filter instead, Hell's Drink has 10 roles, 12 round events and a Team Battle mode); the host switches them on in the table rules when creating a room. The **Card library** (`/library`) shows every card of every game, base set and expansions; hover over (or focus) a card to read what it does. The same hover tooltip works on cards at the game table.

The table also works on phones held sideways: in landscape the top bar hides, chat / game log / players share one tabbed side panel, and a **Full screen** button (touch devices) locks the screen to landscape. In portrait the room shows a hint to turn the phone.

The interface is available in **English** and **Tiếng Việt** (button in the top bar, or Settings → Language).

> 🇻🇳 Hướng dẫn cài đặt và khởi động bằng tiếng Việt: [docs/HUONG_DAN.md](docs/HUONG_DAN.md)

## Stack

- **Client** – React 19, React Router, Zustand, Phaser 3 (table rendering), Socket.IO client, Vite
- **Server** – Node 22, Express 5, Socket.IO 4, Prisma 6 + PostgreSQL, optional Redis (presence)
- **Shared** – TypeScript types for the protocol, game views and the game catalog (`packages/shared`)
- **Tests** – Vitest (engines and Socket.IO integration), Playwright (real browsers end to end)
- **Deploy** – Docker multi-stage image, Docker Compose, Caddy (static files, reverse proxy, automatic HTTPS)

## Quick start (development)

Requirements: Node 22+, Docker (for PostgreSQL/Redis).

```bash
npm install
cp .env.example .env
npm run db:up        # PostgreSQL + Redis in Docker
npm run db:migrate   # apply Prisma migrations
npm run dev          # API on :3001, client on http://localhost:5173
```

No Docker? Set `STORE=memory` in `.env` to run with an in-memory store (data is lost on restart).

Open two different browsers (or a normal and a private window) to play against yourself — each needs its own account.

## Scripts

| Command              | What it does                                                   |
| -------------------- | -------------------------------------------------------------- |
| `npm run dev`        | server (watch mode) + Vite client                              |
| `npm run build`      | Prisma client, bundled server (`packages/server/dist`), client |
| `npm test`           | server unit + Socket.IO integration tests (Vitest)             |
| `npm run test:e2e`   | Playwright browser tests (starts servers if not running)       |
| `npm run typecheck`  | TypeScript across all packages                                 |
| `npm run lint`       | ESLint                                                         |
| `npm run format`     | Prettier (`format:check` to verify only)                       |
| `npm run db:migrate` | create/apply migrations in development                         |
| `npm run db:deploy`  | apply migrations (production)                                  |

Database-backed store tests run when `TEST_DATABASE_URL` (and optionally `TEST_REDIS_URL`) are set, e.g.
`TEST_DATABASE_URL=postgresql://pixel:pixel@localhost:5432/pixelparty npm test`.

## Environment variables

See [.env.example](.env.example). The important ones:

| Variable                  | Default                 | Notes                                               |
| ------------------------- | ----------------------- | --------------------------------------------------- |
| `DATABASE_URL`            | –                       | PostgreSQL connection string                        |
| `STORE`                   | `prisma`                | `memory` runs without a database                    |
| `REDIS_URL`               | empty                   | enables Redis-backed presence                       |
| `JWT_SECRET`              | dev value               | **required** (24+ chars) when `NODE_ENV=production` |
| `CLIENT_ORIGIN`           | `http://localhost:5173` | comma-separated allowed origins (CORS + Socket.IO)  |
| `RECONNECT_GRACE_SECONDS` | `90`                    | seat is held this long after a disconnect mid-match |
| `TURN_TIME_SCALE`         | `1`                     | multiplies all turn timers (testing)                |

## Repository layout

```
packages/shared   protocol + view types, game catalog (rules, settings)
packages/server   Express API, Socket.IO rooms, game engines, Prisma store
packages/client   React screens, Phaser table scenes, pixel UI kit
e2e/              Playwright tests
deploy/           Caddyfile
docs/             architecture, protocol, game design notes, deployment
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md) – how the pieces fit, the game module contract, security model
- [Socket protocol](docs/PROTOCOL.md) – events, payloads, error codes, reconnects
- [Games and design decisions](docs/GAMES.md) – rules summary and every ambiguous rule we had to decide
- [Deployment](docs/DEPLOYMENT.md) – production Docker stack with HTTPS
- [Hướng dẫn tiếng Việt](docs/HUONG_DAN.md) – cài đặt, khởi động, chơi thử và đổi ngôn ngữ
- [Đưa lên Render](docs/DEPLOY_RENDER.md) – one-click hosting with `render.yaml` + `Dockerfile.render` (single service, free tier)
