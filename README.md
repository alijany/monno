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
- **Dev Environment**: VS Code Dev Container (PostgreSQL + Redis included), or host Node.js with `docker-compose.dev.yml` for the backing services — see [SETUP.md](SETUP.md)

## CI/CD (Drone)

Application deployment remains Drone-only; there is no local or offline deploy script.

The pipeline in `.drone.yml` runs on every push to `prd`. A concurrency limit of
one prevents overlapping builds and deployments within this repository.

1. Copies production env files from the host-mounted volume and loads `.env`
   with shell tracing disabled. `PROJECT_NAME` must be present and valid there;
   a separate `project_name` Drone secret is not needed.
2. Builds the shared `${PROJECT_NAME}-base:dependencies` image.
3. Records the running API/PWA image IDs under `rollback-<build number>` tags.
   Both existing services must be running and, when health checks exist, healthy.
   A partial deployment is rejected before any application container is replaced.
4. Builds both app images with `release-<commit SHA>-<build number>` tags before
   replacing either service. Compose then deploys those images with `--no-build`
   and waits up to 300 seconds for readiness.
5. If rollout fails, attempts to restore the previous app images and waits for
   readiness again. The pipeline remains failed even if recovery succeeds.
   A first deployment has no previous images to restore.
6. On success, removes older `release-*` and `rollback-*` tags for this project's
   API/PWA, keeping the deployed release and its rollback images.

The workspace file `.drone-deploy-result.txt` records whether rollout started,
passed, recovered, or requires manual recovery. It contains no credentials.

Validate changes with `python3 scripts/tests/drone-pipeline.test.py` (Python 3,
Docker and Compose required). It runs isolated Alpine fixtures for successful
deployments, build failures, health failures, recovery failures, first deploys,
partial baselines, and missing/invalid `PROJECT_NAME`; it never contacts production.

### Rollback limits

Automatic recovery restores **application images**, using the current Compose
configuration and production environment. It does not reverse database
migrations, restore database contents, or restore an older `.env`/Compose file.
Only deploy migrations compatible with the previous application version when
relying on this recovery path. A failed recovery requires operator intervention.

For a reviewed manual image rollback, set `DEPLOY_IMAGE_TAG` to a retained
`rollback-<build number>` or `release-<commit SHA>-<build number>` tag, then run
`docker compose up -d --no-build --pull never --no-deps --wait --wait-timeout 300 api pwa`
from a checkout with the intended Compose file and production `.env`. This is an
operator recovery procedure; agents do not run it against production without
authorization. A source-code revert on `prd` starts a new build; it does not
undo database migrations.

Drone emails the result of each completed production deploy from
`noreply@monno.ir`. The repository secrets `email_password` and
`email_recipients` hold the SMTP credential and the comma-separated recipient
list. The email step's result is logged separately from the deployment result.

The API health check uses `GET /api/v1/health`, which also checks Postgres.
The PWA health check follows its localized root route.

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
