# Deployment

> For managed hosting on Render (one web service + Render PostgreSQL, no server to maintain) use [`render.yaml`](../render.yaml) and see [DEPLOY_RENDER.md](DEPLOY_RENDER.md). The server serves the built client itself when `STATIC_DIR` is set.

PIXEL PARTY ships as one multi-stage [`Dockerfile`](../Dockerfile) and a production Compose file, [`docker-compose.prod.yml`](../docker-compose.prod.yml):

| Service    | Image target | Role                                                                                        |
| ---------- | ------------ | ------------------------------------------------------------------------------------------- |
| `postgres` | postgres:16  | database (volume `pgdata`)                                                                  |
| `redis`    | redis:7      | online presence                                                                             |
| `migrate`  | `migrate`    | runs `prisma migrate deploy` once, then exits; the server waits for it to succeed           |
| `server`   | `server`     | Node API + Socket.IO game server on port 3001 (internal only), health-checked               |
| `web`      | `web`        | Caddy: serves the built client, proxies `/api` and `/socket.io`, obtains HTTPS certificates |

Only `web` publishes ports (80, 443 and 443/udp for HTTP/3).

## Requirements

- A Linux host with Docker Engine 24+ and the Compose plugin
- A DNS `A`/`AAAA` record for your domain pointing at the host
- Ports 80 and 443 open to the internet (Let's Encrypt HTTP/TLS challenges)

## First deploy

```bash
git clone <your repository> pixel-party && cd pixel-party
cp .env.production.example .env.production
# edit .env.production:
#   DOMAIN=play.example.com
#   POSTGRES_PASSWORD=$(openssl rand -base64 32)
#   JWT_SECRET=$(openssl rand -base64 48)
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

Startup order is enforced by health checks: postgres healthy → migrate exits successfully → server healthy → web starts. Caddy requests a certificate for `DOMAIN` on first start; watch it with `docker compose -f docker-compose.prod.yml logs -f web`.

Check it:

```bash
curl https://play.example.com/api/health     # {"ok":true,"store":"prisma",...}
```

The server refuses to start in production if `JWT_SECRET` is missing, shorter than 24 characters or still a placeholder.

### Trying it locally

With `DOMAIN=localhost`, Caddy uses its own local certificate authority. Browsers will warn unless you trust Caddy's root certificate, so for automated tests pass `ignoreHTTPSErrors`. HTTP is redirected to HTTPS.

## Updating

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

`migrate` runs again and applies any new migrations before the new server starts. Running matches are lost when the server container restarts (live game state is in memory), so deploy when the tables are quiet.

## Migrations

Migrations live in `packages/server/prisma/migrations`. Create them in development with `npm run db:migrate` (which runs `prisma migrate dev`) and commit them. Production only ever runs `prisma migrate deploy`, which applies committed migrations and never resets data.

## WebSockets

Caddy proxies WebSocket upgrades on `/socket.io/*` without extra configuration. If you put another proxy or load balancer in front:

- forward `Upgrade` and `Connection` headers and use long idle timeouts (≥ 60 s);
- keep **one server instance**: live rooms are held in that process's memory (see [Architecture → Limitations](ARCHITECTURE.md#limitations));
- the server trusts one proxy hop (`trust proxy = 1`) for client IPs in rate limiting. Adjust in `packages/server/src/app.ts` if you add hops.

## Backups

```bash
docker compose -f docker-compose.prod.yml exec postgres \
  pg_dump -U pixel -d pixelparty --format=custom > pixelparty-$(date +%F).dump
# restore into an empty database:
docker compose -f docker-compose.prod.yml exec -T postgres pg_restore -U pixel -d pixelparty --clean < pixelparty-YYYY-MM-DD.dump
```

Redis holds only presence and needs no backup. Back up the `caddy_data` volume if you want to keep certificates across hosts.

## Configuration reference

| Variable                    | Where                     | Notes                                              |
| --------------------------- | ------------------------- | -------------------------------------------------- |
| `DOMAIN`                    | web, server               | public hostname; also sets the allowed CORS origin |
| `POSTGRES_USER/PASSWORD/DB` | postgres, server, migrate | database credentials                               |
| `JWT_SECRET`                | server                    | signs login tokens; changing it logs everyone out  |
| `RECONNECT_GRACE_SECONDS`   | server                    | seat hold time after a disconnect (default 90)     |
| `LOG_LEVEL`                 | server                    | `debug`, `info`, `warn`, `error`                   |

## Verified

This stack was built and run locally with `DOMAIN=localhost`: migrations applied, the server reported healthy on PostgreSQL + Redis, Caddy served HTTPS with an HTTP → HTTPS redirect, and the full Playwright suite (every game, navigation, reconnect) passed against `https://localhost`.

To repeat that check against any running deployment:

```bash
E2E_BASE_URL=https://localhost npm run test:e2e
```

The suite registers about 20 accounts, which is near the auth rate limit (20 per minute per IP). If register calls get rate-limited, run the spec files one by one.
