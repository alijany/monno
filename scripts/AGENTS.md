# scripts/

Two unrelated concerns live here; do not conflate them.

## Provisioning — `scripts/setup/`

Interactive, host-shared server provisioning (Docker, Traefik, Redis, RustFS,
Cloudflared, DNS, …). It mutates a real host and its shared infrastructure, so
it is run **rarely**, by a human operator or an explicitly authorized agent —
never as part of an application deploy. See `scripts/setup/README.md`.

## Application deploy — Drone only

The app is deployed by pushing to the `prd` branch, which triggers `.drone.yml`
(`docker compose up -d --wait` against `docker-compose.yml`). See the README
"CI/CD (Drone)" section. There is **no** local, offline, or agent-run deploy
script — an agent deploys by landing code on `prd`.

## Loose helpers

`clear-db.sh`, `gen-env.sh`, and `db-backup.sh` (with its `db-backup-media.mjs`
helper; see `.devcontainer/README.md`) are local developer conveniences, not part of any
deploy path.
