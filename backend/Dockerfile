# ─────────────────────────────────────────────────────────────────────────────
# Backend Dockerfile — Fastify + SQLite (better-sqlite3)
#
# Uses Debian bookworm-slim (NOT Alpine) because better-sqlite3 ships prebuilt
# binaries for glibc that don't work on musl.
# ─────────────────────────────────────────────────────────────────────────────

# ─── Builder ────────────────────────────────────────────────────────────────
FROM node:20-bookworm-slim AS builder
WORKDIR /app

# Install build tools (needed if better-sqlite3 falls back to source build)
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

# Copy built artifacts + production deps
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules

# Create the database directory — the named volume mounts here.
# We run as root so the volume mount doesn't cause permission issues
# (Coolify's named volumes are owned by root by default).
RUN mkdir -p /app/database

EXPOSE 4000

# Healthcheck uses node's built-in fetch (no wget needed)
HEALTHCHECK --interval=15s --timeout=10s --retries=10 --start-period=60s \
  CMD node -e "fetch('http://localhost:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/server.js"]
