# Setup Checklist

## 1. Rename the Project

Update `"name"` in root `package.json` to match

## 2. Copy Environment Files

```bash
cp apps/core-api/.env.example apps/core-api/.env
cp apps/pwa/.env.example apps/pwa/.env.local
```

Edit each `.env` file with your actual values (DB password, JWT secrets, S3 keys, etc.).

## 3. Start Development Environment

### Option A — Dev Container (recommended)

1. Open the project in VS Code
2. When prompted, click **Reopen in Container** (or use Command Palette → `Dev Containers: Reopen in Container`)
3. PostgreSQL and Redis start automatically inside the container

```bash
pnpm --filter core-api start:dev   # backend on :4000
pnpm --filter pwa dev              # frontend on :8000
```

### Option B — Without the Dev Container

The apps run directly on your machine. Only Postgres, Redis, and RustFS run in
Docker, from `docker-compose.dev.yml`, published on `127.0.0.1`.

Prerequisites:

- Node.js 22+
- pnpm 9: `corepack enable`. Node 25+ no longer bundles Corepack, so there use
  `npm install -g pnpm@9`.
- Docker with Compose v2 (Docker Desktop, or Docker Engine on Linux)
- On Windows, use WSL2 (recommended), or run the bash-based `pnpm dev:back`
  from Git Bash

```bash
pnpm install
pnpm setup:local   # creates the env files (or updates them) for host networking
# review apps/core-api/.env (ADMIN_PHONE, secrets) before the first start
pnpm infra:up      # Postgres :5432, Redis :6379, RustFS :9000
pnpm dev:back      # backend on http://localhost:4000
pnpm dev:front     # frontend on http://localhost:8000
```

`pnpm setup:local` changes only the values that are specific to the Dev
Container. Values you have customized are reported and left unchanged:

| File | Key | Dev Container | Host |
| --- | --- | --- | --- |
| `apps/core-api/.env` | `PROJECT_NAME` | `App` | the checkout's folder name |
| | `DB_HOST` | `db` | `localhost` |
| | `REDIS_HOST` | `redis` | `localhost` |
| | `S3_ENDPOINT` | `http://rustfs:9000` | `http://localhost:9000` |
| | `S3_DOMAIN` | `http://localhost/rustfs` | `http://localhost:9000` |
| | `CAMOFOX_BASE_URL` | `http://camofox:9377` | `http://localhost:9377` |
| `apps/pwa/.env.local` | `NEXT_PUBLIC_API_URL` | `/api/v1` | `http://localhost:4000/api/v1` |
| | `PUBLIC_SITE_URL` | unset (`http://127.0.0.1`) | `http://localhost:8000` |

There is no nginx outside the Dev Container. Open the frontend at
`http://localhost:8000`; the browser calls the API on `:4000` directly.
`pnpm infra:down` stops the services but keeps the data volumes.

`PROJECT_NAME` names the Compose project (`<name>-dev`), so each project made
from this boilerplate gets its own containers and database volume. To run two
projects at once, also give one of them other ports in `apps/core-api/.env`:
`POSTGRES_PORT` and `REDIS_PORT` (Compose and the API both read them) and
`RUSTFS_PORT`, with `S3_ENDPOINT` and `S3_DOMAIN` set to the same port.

The Dev Container extras (the Playwright MCP Chromium, ShellCheck, and the
Cloudflare tunnel) are not set up by this path. `pnpm db:export`,
`pnpm db:import`, and `pnpm db:clear` work against these services too.

## 4. Provision a Fresh Server (first-time production setup)

Run the interactive setup wizard on the target server (local or remote via SSH):

```bash
./scripts/setup/main.sh setup
```

The wizard installs: Docker, Traefik (reverse proxy + SSL), Redis, RustFS (S3-compatible storage), Drone CI, and Portainer. Choose which components to install interactively.

### Tenant subdomains (`main-tenant-subdomains` module)

This module serves every `<label>.${DOMAIN}` host from the PWA over HTTPS with one
wildcard certificate, alongside the existing `${DOMAIN}` routing. The PWA receives
the original `Host` header; deriving a tenant from it is the application's job, and
the application must validate the exact host because the router's regex cannot
escape the dots inside `${DOMAIN}`.

Wildcard certificates need the DNS-01 challenge, so the Traefik step asks for:

- `SETUP_TRAEFIK_DNS_PROVIDER` — a [lego DNS provider](https://go-acme.github.io/lego/dns/)
  code, for example `cloudflare`;
- `SETUP_TRAEFIK_DNS_CREDENTIALS` — that provider's variables as space-separated
  `NAME=value` pairs (hidden input), for example `CF_DNS_API_TOKEN=<token>`.

The credentials are written only to `/opt/traefik/dns.env` (mode 0600, owned by the
user that runs Docker) and passed to the container with `--env-file`; `traefik.yml`
names only the provider. Recreating Traefik replaces the file. Traefik gains a
second resolver, `letsencrypt-dns`; the HTTP-01 `letsencrypt` resolver and every
existing router are unchanged.

Before the first deploy:

1. **DNS.** Add a `*.${DOMAIN}` record pointing at the server, next to the existing
   `${DOMAIN}` record. A more specific record (for example `api.${DOMAIN}`) still
   wins for its own name.
2. **Token scope.** Give the provider credential the least access the challenge
   needs. For Cloudflare: an API token with *Zone → DNS → Edit* on that one zone.
3. **Staging first.** Add `caServer: https://acme-staging-v02.api.letsencrypt.org/directory`
   under `letsencrypt-dns.acme` in `/opt/traefik/traefik.yml`, run
   `docker restart traefik`, deploy, and check that `https://<any-label>.${DOMAIN}`
   presents a (staging) certificate for `${DOMAIN}` and `*.${DOMAIN}`. Then stop
   Traefik, remove the `letsencrypt-dns` entry from
   `/opt/traefik/letsencrypt/acme.json` (keep the file mode 0600), remove the
   `caServer` line, and start Traefik again so it issues the production certificate.

One Traefik instance holds one DNS-01 provider. Projects that share a server's
Traefik must keep their wildcard domains on that provider.

## 5. Deploy to Production

1. Set the `environments` host volume in `.drone.yml` to `/root/<project>-env`;
   it must match `PROJECT_NAME` in the production `.env`. No `project_name`
   Drone secret is required; both build steps load the mounted `.env`.
2. Place your production `.env` in `/root/${PROJECT_NAME}-env/` on the server (Drone mounts this volume)
3. Activate the repository in Drone and enable its trusted setting for the Docker
   socket and server environment mounts. Keep pull-request builds disabled.
4. Push to the `prd` branch — Drone CI will build and deploy automatically

```bash
git push origin prd
```

### Monno production on the shared VPS

Use `PROJECT_NAME=monno` with `/root/monno-env/.env` and the existing
`apps` and `traefik-public` Docker networks. Monno uses its own Redis logical
database and the Compose-managed `monno_production_postgres_data` volume.
The older Monno database volumes are archived separately from this deployment.

ArvanCloud manages the apex, wildcard, and `storage.monno.ir` DNS records.
The wildcard is DNS-only and points directly to Traefik. Approved partners
use `https://<slug>.monno.ir` without creating individual DNS records.
Reserve any new platform hostname that matches the partner slug format before
adding its DNS record. The list is in `apps/core-api/src/partner/partner.constants.ts`.
The existing Traefik `letsencrypt` resolver uses ArvanCloud DNS-01 to issue
one certificate for the apex and wildcard. Keep the application S3 endpoint
on `http://rustfs:9000`. Set `S3_DOMAIN=https://storage.monno.ir` and use the
Monno IAM identity and `monno-media` bucket. The public storage host serves
only GET and HEAD requests under that bucket path.
