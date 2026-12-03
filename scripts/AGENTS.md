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

`clear-db.sh` (drops and recreates the local development database), `gen-env.sh` (creates
the root `.env` with random secrets), `db-backup.sh` (with its `db-backup-media.mjs`
helper; see `.devcontainer/README.md`), `setup-local-env.mjs` (`pnpm setup:local`: app
env files for running without the devcontainer; see `SETUP.md`), and `logs-back.mjs`
(`pnpm logs:back`: reads the `pnpm dev:back` log) are local developer
conveniences, not part of any deploy path. `setup-local-env.mjs` only rewrites devcontainer
defaults and is safe to re-run.
