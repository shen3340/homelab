# Homepage application

Single-page services directory for `https://shen3340.com`. Public visitors can browse the full service catalog, including private services. Private service links are intentionally visible but require connection to the personal VPN (Tailscale) to work.

Existing homepage visual design is retained with a neutral sage/olive accent palette. The directory does not host Promotions Tracker or NFC Music.

## Architecture

```text
Browser
  |
  v
FastAPI
  |-- services.json (public + private catalog)
  |-- Uptime Kuma public status API
  |-- Tailscale-protected access-detection API
  |
  +-- serves built React assets
```

- React 19, TypeScript, Vite, Tailwind CSS, and TanStack Query power the frontend.
- FastAPI serves API and production frontend from one origin.
- `app/config/services.json` is catalog source of truth. No database is required.
- `app/config/services.json` nests services under `services.public` and `services.private`, then by category. Individual entries contain service metadata, optional `logo_url`, and optional `url`; every catalog entry is displayed, and access and category are inferred from their parent keys. Unclassified services belong in `Unknown` until assigned.
- Service logos use the Homarr Dashboard Icons CDN where an official icon is available. Entries without a logo use a generated text fallback.
- The frontend renders non-empty access sections and category groups in alphabetical order; service cards are also sorted A–Z. Search spans the entire catalog, hides sections with no matches, and displays one no-results message only when nothing matches. Each configured service URL makes the entire card clickable; service URLs are maintained manually in the catalog. Cards without a configured URL remain non-clickable.
- Service cards display service icon, an external-link arrow when a URL is configured, and available health status; category is represented by its containing group, not repeated on each card.
- Frontend component styling uses Tailwind utility classes. Keep CSS for global resets and theme tokens; extract a reusable component when a repeated UI pattern warrants it rather than adding one-off class selectors. Do not use a per-entry `visible` flag to hide catalog entries.
- `/api/services` returns both public and private catalog entries. Access classification controls presentation only; it does not authorize or block requests to a service.
- `/api/status` proxies public Uptime Kuma status data. Backend caches successful responses for 30 seconds; frontend refreshes periodically. Provider failure returns unavailable state without exposing provider details.
- `/api/private/access` is protected by Tailscale middleware and is used only to identify Tailnet visitors in the header. It does not hide private catalog entries.
- Actual access restrictions for private services must be enforced by each service's network/proxy configuration. Do not rely on the catalog's `access` field as a security boundary.
- No generic service/repository layers: catalog loading belongs to home router; external status integration belongs to `features/home/status.py`.

## Structure

```text
app/
├── config/services.json
├── compose.yml
├── Dockerfile
├── frontend/
│   ├── public/favicon.ico
│   └── src/
│       ├── app/           # App, routes, providers
│       ├── features/home/ # Services page and API calls
│       ├── shared/        # API client, layout, access hook
│       └── ui/            # Tailwind-based UI components and theme tokens
└── backend/
    ├── app/
    │   ├── core/      # Settings, middleware, Tailscale checks
    │   ├── features/home
    │   ├── features/private
    │   └── main.py
    ├── pyproject.toml
    └── uv.lock
```

## Local development

Requirements: Node.js 22+, npm, Python 3.12+, and uv.

From repository root:

```bash
npm ci
npm run dev
```

Start FastAPI in second terminal:

```bash
cd app/backend
uv sync --extra dev
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Vite serves frontend on port 5173 and proxies `/api` to FastAPI on port 8000. Backend reads `app/config/services.json` by default when run from its project directory. Set `APP_CONFIG_PATH` to override it.

## Review commands

Run from repository root:

| Command | Purpose |
|---|---|
| `npm run review` | Format and validate frontend/backend |
| `npm run review:ci` | Read-only validation for CI |
| `npm run review:frontend` | Frontend formatting, lint, typecheck, build |
| `npm run review:backend` | Backend Ruff formatting and lint |
| `npm run build` | Production frontend build |

Backend validation is invoked directly by npm scripts using uv and Ruff. Root pre-commit configuration is intentionally unchanged and does not manage `app/backend/`. This project does not maintain an automated test suite. GitHub Actions runs read-only review, Gitleaks secret scanning, and Docker build validation only for pushes to `main` and pull requests targeting `main`.

## Environment

Copy `app/.env.example` to `app/.env` for local settings when needed.

| Variable | Purpose |
|---|---|
| `APP_ENV` | Runtime environment; enables API docs only in development |
| `APP_CONFIG_PATH` | Optional path to service catalog JSON |
| `UPTIME_KUMA_URL` | Internal base URL reachable by backend |
| `UPTIME_KUMA_STATUS_PAGE` | Public Uptime Kuma status-page slug |
| `TAILSCALE_CIDRS` | Tailnet address ranges |
| `TAILSCALE_TRUSTED_PROXY_CIDRS` | Optional, narrowly scoped trusted Tailscale proxy ranges |
| `TAILSCALE_CLIENT_IP_HEADER` | Header overwritten by trusted proxy with original client IP |

Do not put credentials or private provider tokens in `VITE_*` variables; Vite variables are public. Public Uptime Kuma status-page API should be used without exposing private credentials.

## Deployment and access

Portainer Git-backed stack uses branch `homepage` and Compose file `app/compose.yml`. Container listens on port 8000, publishes loopback port 3010 for NAS-local diagnostics, and joins existing `proxy` and `internal` Docker networks. Cloudflare Tunnel routes public hostname to `http://homepage:8000`.

Dispatcher maps `app/**`, root `package.json`, and `.dockerignore` changes on `refs/heads/homepage` to `homepage` stack. On `main`, it maps `stacks/<name>/**` and `services/<name>/**` to their respective stacks. Do not broaden homepage deployment routing into unrelated infrastructure paths.

Tailscale middleware trusts direct TCP peer by default. If a Tailscale-only reverse proxy is used, configure only that proxy's source CIDR and a header it overwrites with original client address. Never trust forwarding headers from Cloudflare or arbitrary clients. Verify actual ingress path before adding private endpoints.
