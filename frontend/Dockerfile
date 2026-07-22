# ─────────────────────────────────────────────────────────────────────────────
# Frontend Dockerfile — Next.js standalone build
# Uses Next.js's `output: 'standalone'` to produce a minimal .next/standalone
# folder that doesn't need node_modules copied over (~500MB savings).
# ─────────────────────────────────────────────────────────────────────────────

# ─── Builder ────────────────────────────────────────────────────────────────
FROM node:20-bookworm-slim AS builder
WORKDIR /app

# Install build dependencies (some npm packages need python/make/g++)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .

# Build with standalone output
RUN npm run build

# ─── Runner ─────────────────────────────────────────────────────────────────
FROM node:20-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Don't run as root
RUN groupadd -r nextjs && useradd -r -g nextjs nextjs

# Copy standalone server + static assets
COPY --from=builder --chown=nextjs:nextjs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nextjs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nextjs /app/public ./public

USER nextjs

EXPOSE 3000

# Next.js standalone entry point
CMD ["node", "server.js"]
