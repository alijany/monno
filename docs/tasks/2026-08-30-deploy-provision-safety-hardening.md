# Task — Make the provisioning scripts safe to run non-interactively

**Written:** 2026-08-30 · **Product backlog:** none (ops/infra, not product scope)
**Depends on:** nothing
**Source:** Agent deployment-readiness audits + founder review, 2026-08-30 session. Founder
scoped deployment to Drone-only and confirmed infra resources (Traefik/Redis/RustFS/Drone)
are **host-shared** — so this brief only hardens the provisioning wizard; it does not build
any project-scoped ownership model.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice.

## 0. Working set

**Read:** `scripts/setup/README.md`, `scripts/setup/main.sh`,
`scripts/setup/commands/setup.sh`, `scripts/setup/lib/common.sh`,
`scripts/setup/lib/ssh.sh`, every file in `scripts/setup/modules/`,
`.devcontainer/Dockerfile`, `.devcontainer/README.md`, root `.env.example`,
`apps/core-api/.env.example`, and root `.gitignore`. **Do not read:** `docs/engine/*`,
`docs/e1-state.md`, `docs/e2-state.md`, the crawler docs — none bear on shell-script
safety.

**Files and precedents.**

```text
scripts/setup/commands/setup.sh   Wizard orchestrator; defines the exec_cmd that overrides common.sh and mutates with apt before confirmation
scripts/setup/lib/common.sh       First exec_cmd definition uses eval; becomes the single owner of prompt and transport primitives
scripts/setup/lib/ssh.sh          SSH options and payload are joined/re-split rather than transported safely
scripts/setup/modules/clean.sh    Wipes every Docker container/network on the shared host — delete this module
scripts/setup/modules/redis.sh    Prints its generated password and does not persist it
scripts/setup/modules/rustfs.sh   Prints its generated keys and does not persist them
scripts/setup/modules/drone.sh    Generates DRONE_RPC_SECRET without printing or persisting it
.devcontainer/Dockerfile          Install ShellCheck here so the documented environment provides the gate
.env.example                      PROJECT_NAME=App is not a valid Compose -p/image-name input; make it lowercase
```

**Task-specific invariants.**

- `commands/setup.sh` is sourced after `common.sh`, so its duplicate `exec_cmd` currently
  wins. The completed implementation has exactly one public definition.
- Every module currently sends one pre-quoted command string. The argv conversion must
  preserve Traefik `Host(\`domain\`)` label values byte-for-byte.
- OpenSSH does not transport argv: tokens after the target become one remote command string
  parsed by the login shell. Quoting the local array expansion alone is insufficient.
- Cloudflared remains local-only and interactive because browser authentication is part of
  its design.
- `PROJECT_NAME` is both a Compose project/image prefix and an app network name.

## 1. Outcome

An operator or an authorized agent can run `scripts/setup/main.sh` with stdin closed and a
fully specified environment without mutating the target before confirmation, hanging on an
SSH/sudo/prompt read, wiping workloads on a shared host, leaking generated secrets into
terminal/CI output, or breaking shell quoting when data contains metacharacters. Interactive
use remains available and behaviorally equivalent.

## 2. Evidence and reason

- `commands/setup.sh` runs `sudo apt update` before its installation summary and
  `confirm_or_exit`; local is the current silent target default.
- Both `commands/setup.sh` and `common.sh` define `exec_cmd` with `eval` locally and a
  reparsed command string remotely. Project names, domains, emails, passwords, and OAuth
  secrets flow into those strings.
- Direct `read` calls exist outside `prompt_*` in the orchestrator and several modules, so
  guarding only the current helpers cannot make stdin-closed execution work.
- `modules/clean.sh` enumerates every container and prunes networks although provisioned
  infra and unrelated projects share the host.
- Redis and RustFS print generated credentials. Drone does not print its generated RPC
  secret, but leaves no recoverable copy after the process exits.
- `main.sh` is mode `0644` although the README invokes it directly.

## 3. Decided behavior

### Named prompt and environment contract

Replace every direct `read` in `commands/setup.sh` and `modules/*.sh` with a helper owned by
`lib/common.sh`. Helpers receive the environment variable name first, for example
`prompt_required SETUP_TRAEFIK_EMAIL "Enter email for Let's Encrypt"`. They test variable
*presence* (`[[ -v NAME ]]`), not only non-emptiness, so an explicitly empty optional value
is distinguishable from a missing override. Yes/no accepts only `y`/`n`; enum helpers reject
values outside their documented set. Secret helpers keep interactive input hidden.

When stdin is not a TTY, no helper may call `read`. A missing required override exits
non-zero naming that exact variable. Safe scalar defaults may be applied without an
override; action, target, exposure, redirect, dashboard, and recreate choices never default
in non-interactive mode.

`--yes` and `SETUP_ASSUME_YES=1` only suppress `confirm_or_exit`; they never select a value.
Parse `--yes` in `main.sh` and reject unknown setup flags. Non-interactive runs require:

- `DEPLOY_TARGET` (`local` | `remote`) and `PROJECT_NAME`.
- `REMOTE_HOST` and `REMOTE_USER` for remote; `REMOTE_PORT` safely defaults to `22`, and
  `SSH_IDENTITY` is optional.
- Every applicable action flag: `SETUP_INSTALL_DNS`, `SETUP_INSTALL_DOCKER` when Docker is
  absent, `SETUP_CONFIGURE_DOCKER_REGISTRY`, `SETUP_CONFIGURE_DOCKER_USER`,
  `SETUP_INSTALL_DRONE`, `SETUP_INSTALL_PORTAINER`, `SETUP_INSTALL_TRAEFIK`,
  `SETUP_INSTALL_CLOUDFLARED`, `SETUP_INSTALL_REDIS`, and `SETUP_INSTALL_RUSTFS`.

`SETUP_INSTALL_CLOUDFLARED=y` is rejected in non-interactive mode with a browser-auth
error; automation must explicitly select `n`.

Selected modules use this exact conditional contract:

| Module | Required choice/input when applicable | Safe default or optional override |
|---|---|---|
| DNS | — | `SETUP_DNS_PRIMARY=1.1.1.1`, `SETUP_DNS_SECONDARY=8.8.8.8` |
| Docker registry | `SETUP_DOCKER_REGISTRY_MIRROR` | — |
| Drone | `SETUP_DRONE_HOST`, `SETUP_GITHUB_CLIENT_ID`, `SETUP_GITHUB_CLIENT_SECRET`, `SETUP_GITHUB_ADMIN_USERNAME`; `SETUP_RECREATE_DRONE` if it exists | RPC secret is generated |
| Portainer | `SETUP_PORTAINER_EXPOSURE` (`traefik` \| `host`); `SETUP_PORTAINER_DOMAIN` for Traefik; `SETUP_RECREATE_PORTAINER` if it exists | `SETUP_PORTAINER_VOLUME=portainer_data`, `SETUP_PORTAINER_PORT=9000` for host |
| Traefik | `SETUP_TRAEFIK_EMAIL`, `SETUP_TRAEFIK_REDIRECT`, `SETUP_TRAEFIK_DASHBOARD`; domain/password if dashboard is enabled; `SETUP_RECREATE_TRAEFIK` if it exists | HTTP `8080`, HTTPS `8443`, dashboard user `admin`, existing `TRAEFIK_IMAGE` default |
| Redis | `SETUP_REDIS_EXPOSURE` (`none` \| `loopback`); `SETUP_RECREATE_REDIS` if it exists | volume `redis_data`, loopback port `6379`; absent `SETUP_REDIS_PASSWORD` means generate |
| RustFS | `SETUP_RUSTFS_EXPOSURE` (`traefik` \| `host`); `SETUP_RUSTFS_DOMAIN` for Traefik; `SETUP_RECREATE_RUSTFS` if it exists | volume `rustfs_data`, host port `9000`; absent key overrides mean generate; existing `RUSTFS_IMAGE` default |

The Traefik dashboard values are `SETUP_TRAEFIK_DASHBOARD_DOMAIN`,
`SETUP_TRAEFIK_DASHBOARD_USER`, and `SETUP_TRAEFIK_DASHBOARD_PASSWORD`. RustFS key
overrides are `SETUP_RUSTFS_ACCESS_KEY` and `SETUP_RUSTFS_SECRET_KEY`. Document this table
and its conditional rules in `scripts/setup/README.md`.

### Confirmation, SSH, and sudo

Move `sudo apt update` and every other target mutation below `confirm_or_exit`. Before the
summary, only command-existence probes, SSH reachability, and `sudo -n true` may run. They
are read-only on the target.

SSH always uses `BatchMode=yes`. When selected modules require root, local and remote
non-interactive runs preflight `sudo -n true`; subsequent privileged commands use
`sudo -n`, so they fail clearly instead of prompting. Document passwordless sudo as an
automation prerequisite. `StrictHostKeyChecking=accept-new` may add a first-seen key to the
operator's `known_hosts`; this is the sole permitted pre-confirmation local write and must
be disclosed in the summary/README.

### Shell-safe local and remote execution

Delete the duplicate `exec_cmd` from `commands/setup.sh`; `lib/common.sh` owns the only two
public primitives, and every module is converted:

- `exec_cmd <argv…>` executes one command with no shell. Local is `"$@"`. Remote execution
  builds one payload by POSIX-single-quoting every argv element, including embedded single
  quotes, then gives that one payload to SSH. Never claim that
  `ssh host command "$@"` preserves argv; it does not.
- `exec_script "$arg1" … <<'SH' … SH` sends a fixed, single-quoted heredoc on stdin and
  exposes all data as `$1,$2,…`; variable data is never interpolated into the script body.
  Local is `bash -s -- "$@"`. Remote builds the `bash -s -- <encoded args>` payload with
  the same POSIX quote encoder and sends the fixed script on stdin.

Rebuild `lib/ssh.sh` around real SSH-option arrays and the centralized payload encoder;
never return a space-joined options string. Explicitly forbid `eval` and the escape hatch
`exec_cmd bash -c "… $untrusted …"`. Fixed scripts may contain pipelines/redirections, but
all data still arrives positionally. Convert `ensure_traefik_network`, container/network
checks, config writes, and every Docker command. Comment the Traefik label builder and
preserve its produced label bytes.

### Validation and ownership

`PROJECT_NAME` must match `^[a-z0-9][a-z0-9_-]*$`, which is valid for Compose `-p`, Docker
image prefixes, containers, and networks. Update root and core-api `.env.example` from
`App` to `app`. Validate `REMOTE_USER` as a Unix-style username, all domains/hosts
(including `REMOTE_HOST`), and every port (1–65535) before target execution. This prevents
the combined SSH target from being parsed as an option as well as rejecting bad target
data early.

Delete `modules/clean.sh`, its source line, wizard prompt, summary row, execution branch,
and README references. Provisioning owns neither an app checkout nor a Compose working
directory on the remote target, and all provisioned infra is host-shared. Add no replacement
Docker enumeration/prune/down command and no destructive-operation flag.

### Generated secrets and executable entry points

When Redis, RustFS, or Drone generates a credential, upsert it into the local checkout's
`deploy/.secrets.generated.env`, created with mode `0600`: replace an existing key, append a
new key once, and never duplicate. Use consumer-facing keys `REDIS_PASSWORD`,
`S3_ACCESS_KEY`, `S3_SECRET_KEY`, and `DRONE_RPC_SECRET`. Stop printing values; print one
warning naming the file. Ignore the file through root `.gitignore` or `deploy/.gitignore`.

This file is a secure hand-off, not an automatic edit to Drone's host-mounted production
`.env`. Document that the operator/agent must copy Redis/S3 values through the existing
operational secret path. Mark `main.sh` and every README-invoked script executable.

## 4. Scope

**In:**

- `scripts/setup/**`: the orchestrator, shared libs, all remaining modules, README, and
  entry-point modes; delete `modules/clean.sh`.
- Generated-secret helper plus gitignore entry.
- Root and core-api `.env.example`: lowercase `PROJECT_NAME=app`.
- `.devcontainer/Dockerfile` and `.devcontainer/README.md`: install/document ShellCheck as
  a real repository gate.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Drone health gate, API readiness, and deleting `deploy-offline.sh` | `2026-08-30-drone-deploy-health-gate.md` |
| Agent-run deploy CLI/config file/`validate`/`status` verbs | Deployment is Drone-only on `prd` |
| Immutable images, release dirs, or application rollback machinery | Separate from host provisioning |
| Rewriting the wizard in Node/TypeScript | Keep Bash per founder decision |
| Project-scoped ownership labels for infra | Infra is host-shared; provisioning never deletes it |

## 5. Decisions and blockers

None — this brief is decision-complete. `clean` is deleted, the complete conditional env
contract is fixed above, and the SSH transport rebuild is part of this same atomic change.
The task cannot close while either old `exec_cmd` definition, a direct prompt `read`, or a
string-eval execution path remains.

## 6. Verification bar

- `printf '' | scripts/setup/main.sh setup` with no environment exits non-zero before any
  `apt`, `docker`, `sudo`, SSH, or file write and names `DEPLOY_TARGET`.
- A complete stdin-closed configuration reaches the summary without reading stdin and,
  with `SETUP_ASSUME_YES=1`, executes against stubbed `apt`/`sudo`/`docker`/`ssh` commands.
  Omitting each applicable action or conditional variable names that variable and fails.
- Selecting Cloudflared non-interactively fails before mutation. A sudo credential
  requirement fails promptly at `sudo -n` preflight and never hangs.
- Dry runs reject `PROJECT_NAME` values `App`, `app.name`, `-app`, and `a b;rm`, accept
  `app-demo_1`, and execute no target command for rejected values.
- Local and fake-SSH transport tests preserve arguments containing spaces, a single quote,
  `;`, `$()`, and backticks without executing payload text. Exactly one `exec_cmd()` remains,
  and `rg -n '\beval\b' scripts/setup` finds no code use.
- `rg -n "module_clean_install|Clean Install|docker (network prune|ps -aq)" scripts/setup`
  returns no matches and `modules/clean.sh` is gone.
- After Redis generation, the secrets file is `0600`, ignored by Git, contains one current
  `REDIS_PASSWORD`, and stdout contains no value. Re-running replaces rather than duplicates.
  RustFS and Drone keys meet the same rule.
- `bash -n` passes every setup script. Repository-provided `shellcheck` reports no
  `SC2086`/`SC2046`/`SC2048` in `scripts/setup/**`; do not install it ad hoc at validation
  time or report the gate passed without rebuilding the changed devcontainer.
- Interactive Traefik + Redis setup still prompts normally, and its Traefik
  `Host(\`domain\`)` label is byte-identical to the pre-change output.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | none (no engine doc owns provisioning) |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
| Operator-facing usage | `scripts/setup/README.md`; `.devcontainer/README.md` for ShellCheck availability |

Do not write root-cause or completion narration into project docs.
