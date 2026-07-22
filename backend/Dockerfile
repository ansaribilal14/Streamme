# ─────────────────────────────────────────────────────────────────────────────
# Backend Dockerfile — Fastify + SQLite (better-sqlite3)
#
# Uses Debian bookworm-slim (NOT Alpine) because better-sqlite3 ships prebuilt
# binaries for glibc that don't work on musl. Building from source on Alpine
# requires python3/make/g++ and is slow + fragile.
# ─────────────────────────────────────────────────────────────────────────────

# ─── Builder ────────────────────────────────────────────────────────────────
FROM node:20-bookworm-slim AS builder
WORKDIR /app

# Install build tools (needed if better-sqlite3 has to fall back to source build)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
RUN npm run build

# ─── Runner ─────────────────────────────────────────────────────────────────
FROM node:20-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0

# wget is needed for the Docker healthcheck
RUN apt-get update && apt-get install -y --no-install-recommends wget \
    && rm -rf /var/lib/apt/lists/*

# Don't run as root
RUN groupadd -r streamhub && useradd -r -g streamhub streamhub

# Copy built artifacts + production deps
COPY --from=builder --chown=streamhub:streamhub /app/dist ./dist
COPY --from=builder --chown=streamhub:streamhub /app/package.json ./package.json
COPY --from=builder --chown=streamhub:streamhub /app/node_modules ./node_modules

# Create the database directory (the named volume mounts here in Coolify)
RUN mkdir -p /app/database && chown -R streamhub:streamhub /app/database

USER streamhub

EXPOSE 4000

CMD ["npm", "start"]
