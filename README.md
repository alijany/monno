# Web Boilerplate

A production-ready monorepo boilerplate for building web applications with a NestJS backend and Next.js frontend. Includes authentication, a dashboard shell, Docker-based CI/CD, and a server provisioning toolkit.

## Project Structure

```
apps/
  core-api/     NestJS backend service
  pwa/          Next.js 15 progressive web application
docker/
  base.Dockerfile   shared dependency layer for app images
scripts/
  setup/        interactive server provisioning wizard
.devcontainer/  VS Code Dev Container config
```

- **[PWA](apps/pwa/AGENTS.md)**: Next.js 15 frontend — App Router, auth, dashboard, domain-driven architecture
- **[Core-API](apps/core-api/AGENTS.md)**: NestJS backend — JWT/OTP auth, MikroORM, Redis, S3 storage

### Monorepo Setup

- **Package Manager**: [pnpm](https://pnpm.io/) workspaces
- **Root config**: `package.json`, `pnpm-workspace.yaml`, `docker-compose.yml`, `.env.example`, `.drone.yml`

### Branch Strategy

- **`main`**: Stable production-ready code
- **`dev`**: Active development branch
- **`prd`**: Production release branch — Drone CI deploys on push

## Technology Stack

### Backend (Core-API)

- **Framework**: NestJS with TypeScript — modular, DI-based, microservice-ready
- **Database**: PostgreSQL + MikroORM — type-safe operations, migrations
- **Cache & Queues**: Redis + BullMQ
- **Authentication**: Passport.js + JWT with OTP support, role-based access control
- **File Storage**: S3-compatible (RustFS for dev, AWS S3 / Arvan Cloud for production)

### Frontend (PWA)

- **Framework**: Next.js 15 with React 19 — App Router, SSR, PWA
- **Styling**: Tailwind CSS
- **Data Fetching**: SWR + custom fetcher
- **Forms**: React Hook Form + Zod
- **Authentication**: OTP-based with JWT, role-based route protection

### DevOps

- **Containerization**: Docker with multi-stage builds and a shared base image
- **Reverse Proxy**: Traefik with automatic Let's Encrypt SSL
- **CI/CD**: Drone CI (triggered on `prd` branch push)
- **Package Manager**: pnpm 9+
- **Dev Environment**: VS Code Dev Container (PostgreSQL + Redis included)

## CI/CD (Drone)

Application deploy is Drone-only. A push to `prd` triggers the pipeline in
`.drone.yml`; there is no local or offline deploy script. The Drone runner has
the repository checked out, so every compose-referenced file is already on disk.

1. Builds a shared base image (`${PROJECT_NAME}-base`) from `docker/base.Dockerfile`
2. Copies the production `.env` and related files from a host-mounted volume
3. Runs `docker compose up -d --wait --wait-timeout 180` — Compose builds the
   `api` and `pwa` images and then blocks until both report **healthy** via
   their `docker-compose.yml` healthchecks (`api` hits `GET /api/v1/health`, a
   readiness check that also verifies Postgres). A container that crash-loops,
   fails a migration, or is missing required env never goes healthy, so the
   step exits non-zero and prints `docker compose ps` + the failing service
   logs instead of a green build.
4. On success only, prunes dangling images.

Required Drone secrets: `project_name` (must match `PROJECT_NAME` in production `.env`).

Telegram notification steps are included in `.drone.yml` but commented out — add `token` and `user` secrets to enable them.

### Rolling back

Reverting a commit on `prd` is a **code rollback**: Drone redeploys the prior
code on the next push. It is not an application-plus-database rollback. The API
applies forward database migrations on startup (`MigrationService`); a Git
revert does not reverse schema or data changes already committed. Recovering
from a bad migration requires its own reviewed down/recovery procedure and the
database backup policy — this pipeline does not provide an atomic rollback.

## Getting Started

See [SETUP.md](SETUP.md) for the full first-run checklist.

## Working with coding agents

Codex reads [AGENTS.md](AGENTS.md) automatically. It contains the repository
map, exact verification commands, documentation routing, and durable project
rules. More specific guidance lives beside each app:

- [Core API agent guide](apps/core-api/AGENTS.md)
- [PWA agent guide](apps/pwa/AGENTS.md)

Start product tasks from [docs/README.md](docs/README.md), which points to the
current epic state and the document that owns each kind of decision. The small
`CLAUDE.md` file remains only as a compatibility bridge and should not duplicate
project instructions.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development workflow, coding standards, and commit guidelines.
