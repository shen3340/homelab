# Homelab

Personal self-hosted infrastructure running on a Synology NAS. This repository is the source of truth for Docker stacks, supporting services, and the public homelab homepage.

## Repository layout

- `app/`: React + FastAPI application for `https://shen3340.com`.
- `services/`: supporting infrastructure such as the webhook dispatcher and automation services.
- `stacks/`: independently deployed Docker Compose applications.

Independent stacks remain independently managed. Homepage application changes belong on the `homepage` branch; infrastructure deployments remain associated with `main`.

## Homepage development

See [app/README.md](app/README.md) for application architecture, local development, review commands, environment configuration, and deployment behavior.

## Deployment model

GitHub is source control. Portainer deploys Git-backed stacks on the Synology NAS. The webhook dispatcher maps changed paths and branch names to affected stacks. Homepage changes must only redeploy the `homepage` stack; unrelated stacks and the Discord bot remain outside this application's deployment boundary.
