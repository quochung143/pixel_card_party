# syntax=docker/dockerfile:1
# Multi-stage build for PIXEL PARTY.
#   target "migrate" - runs `prisma migrate deploy` once per deploy
#   target "server"  - the Node API + Socket.IO game server
#   target "web"     - Caddy serving the built client and reverse-proxying the API (auto HTTPS)

FROM node:22-alpine AS deps
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
RUN npm ci --ignore-scripts

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages ./packages
RUN npx prisma generate --schema packages/server/prisma/schema.prisma \
 && node packages/server/build.mjs \
 && npm run build -w @pixel/client

# One-shot migration runner (has the Prisma CLI from dev dependencies).
FROM build AS migrate
WORKDIR /app/packages/server
CMD ["npx", "prisma", "migrate", "deploy"]

# Production server: only runtime dependencies + the bundled server.
FROM node:22-alpine AS server
RUN apk add --no-cache openssl tini
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
RUN npm ci --omit=dev --ignore-scripts --workspace @pixel/server && npm cache clean --force
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/packages/server/dist ./packages/server/dist
WORKDIR /app/packages/server
USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:3001/api/health || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "--enable-source-maps", "dist/index.js"]

# Static client + reverse proxy.
FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/packages/client/dist /srv
