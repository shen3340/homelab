# My Homelab Portal

Custom React + FastAPI portal for the Synology NAS. Production uses FastAPI to
serve both the built React application and API routes, following the deployment
pattern used by Buck-IQ.

## Phase 1

- React, TypeScript, Vite, Tailwind CSS, React Router
- FastAPI backend with Pydantic
- Multi-stage Docker build compiles React and packages `dist/` with FastAPI
- FastAPI serves static assets and React SPA routes
- Docker Compose deployment as an independent Portainer stack
- Backend health endpoint at `GET /api/health`
- One application container and one HTTP listener
- Port 8000 is published only on NAS loopback as port 3010

Catalog, Uptime Kuma integration, admin authentication, admin UI, split DNS,
Cloudflare route changes, and webhook-dispatcher changes are deferred.

## Architecture

```text
Cloudflare Tunnel -> portal:8000 (Docker proxy network)
                         |
                         +-> FastAPI serves React + /api/*

DSM reverse proxy -> 127.0.0.1:3010 -> portal:8000
```

The portal joins existing Docker networks `proxy` and `internal`. The host
port is bound to `127.0.0.1`, so it is reachable through NAS-local reverse
proxying but is not published on the NAS LAN interfaces.

Both ingress paths reach the same FastAPI listener. Network-level separation
between public and private URL paths is therefore not provided by this
single-listener design. Admin endpoints must enforce authentication and
authorization, and the public ingress must be configured appropriately before
admin functionality is deployed.

## Prerequisites

Existing Docker networks `proxy` and `internal` must exist.

## Local development

Backend:

```bash
cd portal/backend
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Frontend (separate terminal):

```bash
cd portal/frontend
npm install
npm run dev
```

Vite serves port 5173 and proxies `/api` to `http://127.0.0.1:8000`.
For local development, build the frontend with `npm run build` to test
FastAPI's production static-file serving.

## Portainer deployment

Create Git-backed stack named `portal`:

- Repository: `shen3340/homelab`
- Branch: `portal-phase-1`
- Compose path: `portal/compose.yml`

Deploy after confirming external networks exist.

Public Cloudflare origin: `http://portal:8000`.
Private DSM reverse proxy target: `http://127.0.0.1:3010`.

The Cloudflare Tunnel container must share the existing `proxy` network with
the portal. Existing Cloudflare ingress is not changed by this stack.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `PORTAL_ENV` | `production` | Runtime environment label |
| `PORTAL_CONFIG_PATH` | `/app/config` | Reserved configuration path |

No secrets or environment file are required in Phase 1.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Backend health |

OpenAPI and interactive docs are disabled.

## Security notes

- FastAPI port 8000 is published only as `127.0.0.1:3010` on the NAS host.
- The portal is also reachable by containers on the existing `proxy` network.
- Both public and private ingress paths reach the same FastAPI listener.
- Admin authentication and backend authorization are not implemented yet.
- Do not add admin endpoints until authentication and authorization are enforced.
- Do not treat a hidden frontend route or private DNS as authorization.
- No Docker socket, Portainer credentials, or Uptime Kuma credentials.

## Verification

```bash
curl http://127.0.0.1:3010/
curl http://127.0.0.1:3010/api/health
docker compose ps
docker compose logs portal
```

Expected health response: `{"status":"healthy"}`.

Confirm the container has no published port other than the loopback-bound
`127.0.0.1:3010:8000` mapping.

## Next phases

1. Reconcile service inventory from Compose and Homepage.
2. Add public-safe catalog schemas and endpoints.
3. Integrate Uptime Kuma status page.
4. Design public/private ingress and implement admin authentication and authorization.
5. Build service management UI.
6. Configure split-horizon DNS and independent ingress.
7. Add portal deployment mapping to webhook dispatcher.
