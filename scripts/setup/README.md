# Setup Toolkit

A modular server-provisioning wizard for local or remote (SSH) targets. It
installs host-shared infrastructure — Traefik, Drone, Portainer, Redis, RustFS,
Docker, DNS, cloudflared — and is safe to run either interactively or fully
non-interactively from automation.

## Quick start

```bash
./scripts/setup/main.sh            # interactive wizard (same as `setup`)
./scripts/setup/main.sh setup
./scripts/setup/main.sh help
```

## Drone versions

Provisioning pins Drone `2.28.2` and Docker runner `1.8.5`. Both images are
pulled before existing containers are removed, so a failed download leaves
them running.

## Architecture

```
scripts/setup/
├── main.sh              # entry point: sources libs + modules, parses --yes
├── commands/setup.sh    # wizard orchestrator (prompts, summary, dispatch)
├── lib/
│   ├── common.sh        # prompts, validation, exec_cmd/exec_script, secrets
│   └── ssh.sh           # SSH option array + ssh_exec transport
└── modules/             # one file per component: <name>_resolve + module_<name>_install
```

### Execution model

All prompts run locally. Commands run on the target (local or remote) through
exactly two primitives in `lib/common.sh`:

- **`exec_cmd <argv…>`** — runs one command with **no shell**. Locally it execs
  the argv directly; for a remote target it POSIX-single-quotes every argument
  into one payload for the login shell, so arguments containing spaces, quotes,
  `;`, `$()`, or backticks are transported literally.
- **`exec_script "$arg1" … <<'SH' … SH`** — sends a **fixed** script (a quoted
  heredoc) and exposes data only as `$1, $2, …`. Pipelines and redirections are
  allowed in the script body; data is never interpolated into it.
  `exec_script_root` is the same with a `sudo` wrapper that becomes `sudo -n` in
  non-interactive mode.

Building a command by string evaluation, interpolating data into a command
string, and `exec_cmd bash -c "… $data …"` are all forbidden. `shellcheck`
(baked into the devcontainer image) must report no `SC2086`/`SC2046`/`SC2048`
under `scripts/setup/**`.

## Interactive use

The wizard asks for the project name and target, then for each component and its
options, prints a summary, and asks for one final confirmation before it changes
anything. `--yes` (or `SETUP_ASSUME_YES=1`) skips only that final confirmation.

## Non-interactive use

When stdin is not a TTY, **no value is read from the terminal**. Every choice
must come from the environment; a missing required variable exits non-zero
naming that exact variable, before any `apt`, `docker`, `sudo`, SSH command, or
file write. Safe scalar defaults (ports, volume names, DNS servers) are applied
without an override; action, target, exposure, redirect, dashboard, and
recreate choices never default.

```bash
printf '' | DEPLOY_TARGET=local PROJECT_NAME=app \
  SETUP_INSTALL_DNS=n SETUP_CONFIGURE_DOCKER_REGISTRY=n SETUP_CONFIGURE_DOCKER_USER=y \
  SETUP_INSTALL_TRAEFIK=n SETUP_INSTALL_DRONE=n SETUP_INSTALL_PORTAINER=n \
  SETUP_INSTALL_CLOUDFLARED=n SETUP_INSTALL_REDIS=y SETUP_INSTALL_RUSTFS=n \
  SETUP_ASSUME_YES=1 ./scripts/setup/main.sh setup
```

### Always required

| Variable | Values | Notes |
|---|---|---|
| `DEPLOY_TARGET` | `local` \| `remote` | — |
| `PROJECT_NAME` | `^[a-z0-9][a-z0-9_-]*$` | Compose `-p`, image prefix, container + network name |
| `REMOTE_HOST`, `REMOTE_USER` | hostname/IP, Unix username | remote only; validated before any target command |
| `REMOTE_PORT` | 1–65535 | remote only; safe default `22` |
| `SSH_IDENTITY` | path | remote only; optional |

### Action flags (each `y` / `n`, required when applicable)

`SETUP_INSTALL_DNS`, `SETUP_INSTALL_DOCKER` (only when Docker is absent),
`SETUP_CONFIGURE_DOCKER_REGISTRY`, `SETUP_CONFIGURE_DOCKER_USER`,
`SETUP_INSTALL_TRAEFIK`, `SETUP_INSTALL_DRONE`, `SETUP_INSTALL_PORTAINER`,
`SETUP_INSTALL_CLOUDFLARED`, `SETUP_INSTALL_REDIS`, `SETUP_INSTALL_RUSTFS`.

`SETUP_INSTALL_CLOUDFLARED=y` is rejected non-interactively (it needs browser
auth); automation must select `n`.

### Conditional configuration (only when the module is selected)

| Module | Required override(s) | Safe default / optional override |
|---|---|---|
| DNS | — | `SETUP_DNS_PRIMARY=1.1.1.1`, `SETUP_DNS_SECONDARY=8.8.8.8` |
| Docker registry | `SETUP_DOCKER_REGISTRY_MIRROR` | — |
| Drone | `SETUP_DRONE_HOST`, `SETUP_GITHUB_CLIENT_ID`, `SETUP_GITHUB_CLIENT_SECRET`, `SETUP_GITHUB_ADMIN_USERNAME`; `SETUP_RECREATE_DRONE` if the container exists | RPC secret is generated. Registration is closed; `SETUP_DRONE_USER_FILTER` (comma-separated GitHub logins/orgs allowed to sign in) defaults to `SETUP_GITHUB_ADMIN_USERNAME` |
| Portainer | `SETUP_PORTAINER_EXPOSURE` (`traefik` \| `host`); `SETUP_PORTAINER_DOMAIN` for `traefik`; `SETUP_RECREATE_PORTAINER` if it exists | `SETUP_PORTAINER_VOLUME=portainer_data`, `SETUP_PORTAINER_PORT=9000` (host) |
| Traefik | `SETUP_TRAEFIK_EMAIL`, `SETUP_TRAEFIK_REDIRECT`, `SETUP_TRAEFIK_DASHBOARD`; `SETUP_TRAEFIK_DASHBOARD_DOMAIN` + `SETUP_TRAEFIK_DASHBOARD_PASSWORD` if the dashboard is enabled; `SETUP_TRAEFIK_DNS_PROVIDER` (lego code) + `SETUP_TRAEFIK_DNS_CREDENTIALS` (space-separated `NAME=value` pairs, written only to `/opt/traefik/dns.env`, mode 0600); `SETUP_RECREATE_TRAEFIK` if it exists | HTTP `8080` / HTTPS `8443` (`SETUP_TRAEFIK_HTTP_PORT` / `_HTTPS_PORT`), `SETUP_TRAEFIK_DASHBOARD_USER=admin`, `TRAEFIK_IMAGE` default |
| Redis | `SETUP_REDIS_EXPOSURE` (`none` \| `loopback`); `SETUP_RECREATE_REDIS` if it exists | `SETUP_REDIS_VOLUME=redis_data`, `SETUP_REDIS_PORT=6379` (loopback); absent `SETUP_REDIS_PASSWORD` → generate |
| RustFS | `SETUP_RUSTFS_EXPOSURE` (`traefik` \| `host`); `SETUP_RUSTFS_DOMAIN` for `traefik` (one host or a comma-separated list — all are routed to the same container); `SETUP_RECREATE_RUSTFS` if it exists | `SETUP_RUSTFS_VOLUME=rustfs_data`, `SETUP_RUSTFS_PORT=9000` (host); absent `SETUP_RUSTFS_ACCESS_KEY` / `SETUP_RUSTFS_SECRET_KEY` → generate; `RUSTFS_IMAGE` default |

## Confirmation, SSH, and sudo

- Nothing on the target is changed before the summary and `confirm_or_exit`.
  Before that point only read-only probes run: command-existence checks, an SSH
  reachability check, and `sudo -n true`.
- SSH always uses `BatchMode=yes`, so a missing key or a password requirement
  fails immediately instead of hanging.
- **Passwordless sudo is an automation prerequisite** for the modules that need
  root (DNS, Docker install, Docker registry/user, Traefik). Non-interactive
  runs preflight `sudo -n true` and fail early if it is not available;
  privileged commands then use `sudo -n`.
- `StrictHostKeyChecking=accept-new` may add a first-seen host key to your local
  `known_hosts`. This is the only write that can happen before confirmation and
  is disclosed in the summary.

## Generated secrets

When Redis, RustFS, or Drone generates a credential it is written to
`deploy/.secrets.generated.env` (created `0600`, git-ignored) as
`REDIS_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `DRONE_RPC_SECRET`.
Re-running replaces a key in place rather than duplicating it. Values are never
printed. This file is a secure hand-off, **not** an automatic edit to any
production `.env`: copy the values into the operator secret path yourself.

## Notes

- **cloudflared** installs locally only (interactive browser auth).
- **apt-based targets only** (Debian/Ubuntu).
- **Redis / RustFS** are reached by app containers over the `PROJECT_NAME`
  network by hostname; host exposure is loopback-only and optional.
