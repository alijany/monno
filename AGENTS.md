# Repository guide for coding agents

This repository is a pnpm monorepo for an Instagram-first B2B platform for
Iranian travel agencies. The backend is NestJS; the frontend is Next.js 16.

## Start here

Read only the context needed for the task:

1. Read this file.
2. Read the nearest app guide when touching an app:
   - `apps/core-api/AGENTS.md` for backend work.
   - `apps/pwa/AGENTS.md` for frontend work.
3. For product work, open `docs/README.md`, then the relevant living state file
   (`docs/e1-state.md` or `docs/e2-state.md`).
4. If the task has a brief in `docs/tasks/`, treat it as the agreed hand-off.
5. Open the owning engine or product document only when the task needs its
   decisions. Do not read `docs/archive/` for current requirements.

User instructions and the code in the current branch take precedence when a
document is stale. Call out material conflicts instead of silently guessing.

## Repository map

```text
apps/core-api/   NestJS API, PostgreSQL/MikroORM, Redis/BullMQ, S3
apps/pwa/        Next.js 16 App Router frontend, React 19, SWR, next-intl
docs/            Product scope, living state, architecture, and task briefs
scripts/setup/   Interactive server provisioning
.devcontainer/   Preferred local development environment
```

Keep feature code inside the owning app. Shared code belongs in that app's
`src/libs/` or `src/components/` only after it is used by at least two domains.

## Commands

Run commands from the repository root:

```bash
pnpm install
pnpm --filter core-api start:dev   # API on :4000
pnpm --filter pwa dev              # web app on :8000
pnpm --filter core-api lint        # type-check + ESLint (may auto-fix)
pnpm --filter pwa lint             # type-check + ESLint
pnpm --filter core-api build
pnpm --filter pwa build
```

Use the app-scoped `lint` command as the normal verification loop for changed
TypeScript/TSX. Tests are currently unreliable and the root `pnpm test` is a
placeholder, so do not report the repository test suite as passing. Run a
targeted app test only when the task changes tested behavior or the user asks.
Production builds are not required for routine edits; run one when changing
build/runtime configuration or when explicitly requested.

Do not run broad formatting or auto-fix commands across untouched files. Note
that both app lint scripts can modify files; inspect the resulting diff.

## Devcontainer runtime validation

Run the applications in separate terminals from the repository root:

```bash
pnpm dev:back    # NestJS on :4000
pnpm dev:front   # Next.js on :8000
```

The devcontainer forwards nginx on port 80 as the canonical browser entrypoint:

- `http://127.0.0.1/` → frontend
- `http://127.0.0.1/api/v1/` → backend
- `http://127.0.0.1/rustfs/` → object storage

Use direct ports to isolate an app and nginx URLs to validate the real routing.
For a normal smoke check, request both the changed page and one relevant API
endpoint; do not treat a successful frontend HTML response as proof that its
data requests work.

For rendered-page validation, use the Playwright MCP server registered in the
repository-root `.mcp.json` (the `mcp__playwright__*` tools: `browser_navigate`,
`browser_snapshot`, `browser_take_screenshot`, `browser_click`, `browser_type`,
`browser_close`, …). It is baked into the devcontainer image
(`.devcontainer/Dockerfile`), so no install step is needed. Its browser runs as
a child process inside the `app` container itself — not a separate sidecar
with its own network namespace — so reach pages the same way `curl` would:
`http://127.0.0.1/` (nginx) or a direct app port; no hostname rewriting is
required. A minimal validation flow is:

1. `browser_navigate` to the changed route, e.g. `http://127.0.0.1/en`.
2. `browser_snapshot` for an accessibility-tree read of the page, and
   `browser_take_screenshot` for a visual capture.
3. `browser_click` / `browser_type` to exercise the changed interaction, then
   re-snapshot.
4. `browser_close` when done.

This is unrelated to the Camoufox sidecar, which remains `core-api`'s crawler
browser gateway (real browser automation against third-party sites) — see
`docs/crawler/developer/browser-gateway-camofox.md`.

### Logging in and reaching admin-only routes

Login is phone + OTP. The API loads `apps/core-api/.env` (the root `.env` is for
Compose), where `NODE_ENV=development` makes it print the code instead of
sending an SMS — so capture the backend log and read it from there:

`pnpm dev:back` mirrors backend output to `/tmp/back.log`, so after requesting
a code read it from there:

```bash
grep 'OTP for' /tmp/back.log | tail -1
```

`ADMIN_PHONE` in that same file is the admin identity: every boot ensures that
user exists with the `admin` role, so sign in with that number to reach
admin-only routes (`/dashboard/users`, `/dashboard/agencies`,
`/dashboard/crawler`, `/dashboard/inquiries`). Never add an auth bypass or relax
a route's `roles` to make validation easier.

In the browser: `browser_navigate` to `/en/login`, fill "Mobile number", submit,
read the code from the log, fill "One-time code", submit — the app lands on
`/dashboard`.

To skip the OTP round trip on later runs, reuse the tokens the real endpoints
return (`POST /api/v1/auth/otp/send`, then `/verify` with the logged code) and
`browser_evaluate` them into `localStorage` as `auth_token` / `refresh_token`
before navigating. Access tokens last 15 minutes.

`otp/send` is throttled to 5 requests per minute, and verifying an unknown
number creates a real user row — reuse an existing dev number rather than
inventing one, and delete the row if you do create one.

Dev Containers assigns the Compose project name dynamically; in this workspace
it is commonly `web-boilerplate_devcontainer`. If plain `docker compose ... ps`
shows no services, inspect `docker ps` for the actual prefix and pass it with
`docker compose -p <project> ...`. Do not hardcode that project name in files.

Some coding-agent command sandboxes use an isolated network namespace. If a
localhost probe fails there, repeat the reachability check in the devcontainer's
real network context before diagnosing nginx or changing bind addresses.

## Working agreements

- Preserve unrelated working-tree changes. Never discard or overwrite work you
  did not create.
- Do not design for hypothetical future requirements; implement observed scope.
- Prefer focused changes that follow nearby code over new abstractions.
- Do not add a production dependency or change infrastructure/provider choices
  without explicit approval.
- Never commit `.env` files or expose secrets. Update `.env.example` when a new
  variable is required.
- Search for existing implementations before creating helpers, components,
  entities, DTOs, or API wrappers.
- Update the owning document when behavior, scope, or a milestone changes.
  Keep status in state files, design in engine docs, and scope in
  `docs/product/mvp.md`; cross-link instead of duplicating facts.
- In the final hand-off, list changed files, verification run, and any remaining
  risk or manual step.

## Cross-cutting invariants

- Backend entities extend the bases in `apps/core-api/src/libs/orm/`; do not
  reimplement common persistence behavior.
- Frontend domains are self-contained under `apps/pwa/src/app/[locale]/`.
- Frontend requests use the shared fetchers and SWR helpers. Render async state
  with `DataView`; see `apps/pwa/AGENTS.md` for the complete pattern.
- The product supports `fa` and `en`; localization is automatic. Do not add a
  language switcher. Use next-intl
  formatters and `@/i18n/i18n.navigation`, not `toLocaleString('fa-IR')` or
  direct `next/link` imports in new localized UI.
- Add translation keys to `fa.json` first (the type source), then `en.json`.
- Do not create authentication bypasses for reviewer access. Reviewer
  credentials and SMS delivery are operational concerns.
- Keep Docker identifiers parameterized with `PROJECT_NAME`; do not hardcode
  the project name in Docker or Compose files.

## Documentation routing

- `docs/README.md`: current focus and documentation map.
- `docs/product/mvp.md`: authoritative scope and stable backlog IDs.
- `docs/e1-state.md`, `docs/e2-state.md`: current epic status and next steps.
- `docs/engine/`: architecture and implementation decisions.
- `docs/tasks/`: approved, not-yet-completed hand-off briefs.
- `docs/crawler/`: reusable crawler architecture and developer guides.
- `docs/archive/`: provenance only, never a planning source.

When a correction should persist for future agents, update the closest
`AGENTS.md` rather than expanding a one-off prompt or duplicating it elsewhere.
