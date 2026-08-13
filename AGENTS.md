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

For rendered-page validation, use the Camofox sidecar already included in the
devcontainer instead of installing a Playwright browser. Its REST API is at
`http://camofox:9377`. Because the `app` container shares the database network
namespace, a page opened *from Camofox* must use `http://db/` (for example,
`http://db/en`), not `localhost`. A minimal validation flow is:

1. `GET /health` on Camofox.
2. `POST /tabs` with a unique `userId`, matching `sessionKey`, and the page URL.
3. Use the returned `tabId` with
   `GET /tabs/:id/snapshot?userId=...` and
   `GET /tabs/:id/screenshot?userId=...`.
4. Inspect the accessibility snapshot and PNG, then
   `DELETE /tabs/:id?userId=...`.

An HTTP 200 from `/health` proves only that the sidecar server is responding.
Confirm `browserConnected: true` or successfully create a tab before claiming
browser validation. See
`docs/crawler/developer/browser-gateway-camofox.md` for the complete REST map.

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
