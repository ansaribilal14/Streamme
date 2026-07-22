# StreamHub — Coolify Deployment Guide

> Deploy StreamHub on Coolify with zero manual Docker commands. Coolify watches your GitHub repo, rebuilds on push, and Traefik handles HTTPS automatically.

## Architecture (Coolify-native)

```
                    ┌────────────────────────────────┐
                    │  Coolify's Traefik (port 80/443)│
                    │  Auto HTTPS via Let's Encrypt   │
                    └─────────────┬──────────────────┘
                                  │ routes to :3000
                    ┌─────────────▼──────────────────┐
                    │  Frontend (Next.js standalone)  │
                    │  • Serves PWA UI                │
                    │  • Proxies /api/* → backend:4000│
                    │  • Internal Docker network only │
                    └─────────────┬──────────────────┘
                                  │ http://backend:4000
                    ┌─────────────▼──────────────────┐
                    │  Backend (Fastify + SQLite)     │
                    │  • REST API on /api/*           │
                    │  • Named volume: streamhub-db   │
                    │  • Calls cs3bridge:5000         │
                    └─────────────┬──────────────────┘
                                  │ http://cs3bridge:5000
                    ┌─────────────▼──────────────────┐
                    │  CS3 Bridge (Provider adapters) │
                    │  • Named volume: extensions     │
                    │  • 6 built-in providers         │
                    └────────────────────────────────┘
```

**Key design decisions:**

- **No nginx** — Coolify's Traefik already does reverse proxy + HTTPS. Bundling our own nginx would conflict on ports 80/443.
- **Named volumes** (not bind mounts) — `streamhub-db` and `streamhub-extensions` survive container rebuilds. Coolify manages them automatically.
- **Next.js rewrites** — the frontend's `next.config.mjs` has `rewrites()` that proxy `/api/:path*` to `http://backend:4000/api/:path*` server-side. Browser sees same-origin requests (no CORS).
- **Healthchecks on all 3 services** — Coolify knows exactly when each service is ready. `depends_on: condition: service_healthy` ensures correct startup order.
- **Only frontend port exposed** — backend (4000) and bridge (5000) are internal-only. Traefik routes traffic to the frontend's port 3000.

---

## Step-by-Step Coolify Setup

### 1. Prerequisites

- Coolify v4.x installed on your VPS
- A domain pointed at your Coolify instance (e.g. `streamhub.example.com`)
- Optional: TMDB API key from https://www.themoviedb.org/settings/api

### 2. Add a new resource

In Coolify dashboard:

1. Click **+ New Resource**
2. Choose **Docker Compose based**
3. Select your GitHub repo: `ansaribilal14/Streamme`
4. Branch: `main`
5. Coolify will detect `docker-compose.yml` automatically

### 3. Configure the frontend service

In the Coolify resource editor, find the `frontend` service:

- **Domains**: `streamhub.example.com` (your domain)
- **Port**: Coolify auto-detects `3000` from `ports:` in the compose file
- **Healthcheck**: Already configured — Coolify will use it

### 4. Set environment variables

In Coolify's environment editor, add:

```env
# Required for TMDB metadata (posters, ratings, cast, trailers)
TMDB_API_KEY=your_tmdb_api_key_here

# Optional — subtitle search
OPENSUBTITLES_API_KEY=
SUBDL_API_KEY=

# Optional — OMDb fallback metadata (rarely needed)
OMDB_API_KEY=
```

You can also set these per-service in Coolify, but the root-level env vars are inherited by all services.

### 5. Deploy

Click **Deploy**. Coolify will:

1. Pull the repo
2. Build all 3 Docker images (~3-5 min first time, faster on rebuilds)
3. Create the `streamhub-db` and `streamhub-extensions` named volumes
4. Start containers in dependency order: cs3bridge → backend → frontend
5. Wait for healthchecks to pass
6. Configure Traefik to route `streamhub.example.com` → `frontend:3000`
7. Issue a Let's Encrypt certificate automatically

### 6. Verify

Once deployed, visit `https://streamhub.example.com`. You should see the StreamHub home screen.

To set your admin PIN:
1. Visit `https://streamhub.example.com/admin`
2. Set a 4-8 digit PIN on first visit
3. Configure providers, view logs, manage cache from the admin panel

---

## Updating StreamHub

Push to GitHub → Coolify auto-deploys (if you enabled "Auto Deploy" on the resource). Or click **Deploy** manually in the dashboard.

Coolify will:
1. Pull the latest code
2. Rebuild only the changed images (cache-aware)
3. Stop old containers
4. Start new containers
5. Wait for healthchecks
6. Swap Traefik routing to the new containers (zero-downtime)

Your `streamhub-db` volume persists across deploys — history and favorites are safe.

---

## Managing the Database

The SQLite database lives in the `streamhub-db` Docker volume. To back it up:

```bash
# On the Coolify host:
docker run --rm -v streamhub-db:/data -v $(pwd):/backup alpine \
  tar czf /backup/streamhub-db-$(date +%Y%m%d).tar.gz -C /data .

# To restore:
docker run --rm -v streamhub-db:/data -v $(pwd):/backup alpine \
  tar xzf /backup/streamhub-db-YYYYMMDD.tar.gz -C /data
```

Or use Coolify's built-in volume backup feature (Settings → Volumes → Backup).

---

## Adding .cs3 Provider Files

The `streamhub-extensions` volume mounts at `/app/extensions` inside the cs3bridge container. To add a new `.cs3` file:

```bash
# Find the cs3bridge container name (Coolify prefixes it with the resource name)
docker ps | grep cs3bridge

# Copy the .cs3 file into the container
docker cp ./myprovider.cs3 <container-name>:/app/extensions/

# Reload the bridge (no restart needed)
docker exec <container-name> wget -qO- --post-data '' http://localhost:5000/reload
```

Or click **Update All** in the Admin → Providers panel (calls the same `/reload` endpoint).

---

## Troubleshooting

### Backend container keeps restarting

Check the backend logs in Coolify's "Logs" tab. Common causes:

- **`Cannot open database because the directory does not exist`** — should not happen now (we auto-create the dir in `database.ts`), but if it does, the named volume `streamhub-db` may not be mounted correctly. Verify the volume exists in Coolify's Volumes tab.
- **`better-sqlite3` native binding error** — fixed by using `node:20-bookworm-slim` (not Alpine). If you see this, the Dockerfile may have been edited.

### Frontend can't reach backend

Check that the frontend container's env var `BACKEND_URL` is set to `http://backend:4000` (this is in `docker-compose.yml`). The Next.js server uses this to proxy `/api/*` requests.

Test by curling the frontend directly:
```bash
curl https://streamhub.example.com/api/health
# Should return: {"status":"ok","ts":"..."}
```

If this returns 404 or 502, the rewrite isn't working. Check `frontend/next.config.mjs` has the `rewrites()` block.

### Healthcheck failing

Each service has a healthcheck that hits its own `/health` or `/api/health` endpoint. If a service shows as "unhealthy" in Coolify:

1. Check the service's logs
2. SSH into the host and curl the endpoint directly:
   ```bash
   docker exec streamhub-frontend wget -qO- http://localhost:3000/
   docker exec streamhub-backend wget -qO- http://localhost:4000/api/health
   docker exec streamhub-cs3bridge wget -qO- http://localhost:5000/health
   ```

### Port 80/443 already in use

This means Coolify's Traefik isn't running, OR another service on the host is using those ports. Stop the conflicting service:

```bash
sudo lsof -i :80
sudo lsof -i :443
```

Traefik should be the only thing on those ports.

### Want to expose backend separately (e.g. for direct API access)

By default, the backend is internal-only. If you want a public API endpoint (e.g. `api.streamhub.example.com`):

1. In Coolify, edit the `backend` service
2. Add a domain: `api.streamhub.example.com`
3. Change `expose: ["4000"]` to `ports: ["4000"]` in the compose file
4. Redeploy

But for typical use, the frontend's `/api/*` proxy is sufficient and avoids exposing the backend publicly.

---

## Comparison: Manual vs Coolify

| Task | Manual Docker | Coolify |
|---|---|---|
| Initial deploy | SSH + `docker compose up -d --build` | Click "Deploy" in dashboard |
| HTTPS setup | Manual Certbot + nginx config | Automatic via Traefik |
| SSL renewal | Cron + `certbot renew` | Automatic |
| Code update | `git pull && docker compose up -d --build` | Auto-deploy on Git push |
| Logs | `docker compose logs -f` | Web UI with search + filter |
| Container restart | `docker compose restart backend` | Click "Restart" on the service |
| Volume backup | Manual `docker run --rm -v ...` | One-click in UI |
| Domain routing | Edit nginx.conf + reload | Add domain in UI, Traefik handles it |

---

## Quick Reference

| File | Purpose |
|---|---|
| `docker-compose.yml` | Coolify-native compose (named volumes, healthchecks, no nginx) |
| `docker-compose.dev.yml` | Local dev compose (all ports exposed for debugging) |
| `frontend/next.config.mjs` | Next.js config with `rewrites()` proxying `/api/*` to backend |
| `frontend/Dockerfile` | Standalone Next.js build (small image, runs as non-root) |
| `backend/Dockerfile` | Debian bookworm-slim (for better-sqlite3 native binary compat) |
| `backend/src/db/database.ts` | Auto-creates DB directory on startup |
| `cs3-bridge/Dockerfile` | Slim bridge image with wget for healthcheck |
