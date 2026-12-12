# My Homelab Portal

Custom React + FastAPI portal foundation for the Synology NAS.

## Phase 1

- React, TypeScript, Vite, Tailwind CSS, React Router
- FastAPI backend with Pydantic
- Nginx frontend serving the built SPA and proxying API requests
- Docker Compose deployment as independent Portainer stack
- Backend health endpoint at `GET /api/health`
- Public and private frontend listeners separated at Nginx
- Backend has no published host port

Catalog, Uptime Kuma integration, admin authentication, admin UI, split DNS,
Cloudflare route changes, and webhook-dispatcher changes are deferred.

## Architecture

```text
Cloudflare Tunnel -> portal-frontend:80 (public listener)
                         |
                         +-> portal-backend:8000

DSM reverse proxy -> 127.0.0.1:3010 -> portal-frontend:8080 (private listener)
                                                   |
                                                   +-> portal-backend:8000
```

The frontend joins existing Docker networks `proxy` and `portal-private`.
The backend joins `portal-private` and existing `internal`. The backend has
no host-published port. The private listener is published only on NAS loopback.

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

## Portainer deployment

Create Git-backed stack named `portal`:

- Repository: `shen3340/homelab`
- Branch: `portal-phase-1`
- Compose path: `portal/compose.yml`

Deploy after confirming external networks exist.

Public Cloudflare origin, once configured: `http://portal-frontend:80`.
Private DSM reverse proxy target: `http://127.0.0.1:3010`.

Do not expose port 3010 on all NAS interfaces. Existing Cloudflare ingress is
not changed by this stack.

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

- Backend port 8000 is not published to host.
- Frontend port 3010 binds only to 127.0.0.1.
- Public Nginx listener on port 80 returns 404 for `/admin` and `/api/admin`.
- Private Nginx listener on port 8080 is reachable through NAS loopback mapping.
- No Docker socket, Portainer credentials, or Uptime Kuma credentials.
- Admin authentication and backend authorization are not implemented yet.
- Separate ingress is not sufficient by itself; admin endpoints must still verify
  authenticated sessions in a later phase.

## Verification

```bash
curl http://127.0.0.1:3010/
curl http://127.0.0.1:3010/api/health
docker compose ps
docker compose logs portal-backend
docker compose logs portal-frontend
```

Expected health response: `{"status":"healthy"}`.

Check backend has no published ports and frontend port 3010 binds to loopback.

## Next phases

1. Reconcile service inventory from Compose and Homepage.
2. Add public-safe catalog schemas and endpoints.
3. Integrate Uptime Kuma status page.
4. Implement private admin authentication and authorization.
5. Build service management UI.
6. Configure split-horizon DNS and independent ingress.
7. Add portal deployment mapping to webhook dispatcher.
