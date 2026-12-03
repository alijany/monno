# Repository guide for coding agents

This repository is a pnpm monorepo for tour discovery and agency follow-up for
Iranian travel agencies. The current launch does not require direct Instagram access;
the retained integration is a later gated capability. The backend is NestJS; the
frontend is Next.js 16.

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
pnpm dev:back                      # API on :4000, output mirrored to /tmp/back.log (%TEMP%\back.log on Windows)
pnpm logs:back                     # last 100 lines of that log; -f follows, -n sets the count
pnpm dev:front                     # web app on :8000
pnpm --filter core-api lint        # type-check + ESLint --fix (modifies files)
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

## Runtime validation

When a task needs runtime, browser, authenticated-route, or container-network
validation, read `.devcontainer/README.md` and follow the relevant section.
Outside the devcontainer (host Node plus `docker-compose.dev.yml`; see `SETUP.md`
Option B), there is no nginx: use `http://localhost:8000` for the frontend and
`http://localhost:4000/api/v1` for the API.
Use Playwright for rendered frontend checks and verify a relevant API request
separately; frontend HTML alone does not prove its data path works. Never add an
auth bypass or weaken roles for validation.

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
- Task briefs use a stable numeric filename prefix (`007-lead-workspace.md`). The ID
  never changes with priority or gets reused; `docs/tasks/README.md` owns allocation and
  execution order. Keep the writing date inside the brief.
- In the final hand-off, list changed files, verification run, and any remaining
  risk or manual step.

## Cross-cutting invariants

- Backend entities extend the bases in `apps/core-api/src/libs/orm/`; do not
  reimplement common persistence behavior.
- Frontend domains are self-contained under `apps/pwa/src/app/[locale]/`.
- Frontend requests use the shared fetchers and SWR helpers. Render async state
  with `DataView`; see `apps/pwa/AGENTS.md` for the complete pattern.
- The product is written in `fa` and `en`, but every visitor currently gets `fa`; nothing is
  detected automatically (`docs/engine/localization.md`). A manual language switch is future
  work: do not add one without a brief. Keep both catalogs complete. Use next-intl
  formatters and `@/i18n/i18n.navigation`, not `toLocaleString('fa-IR')` or
  direct `next/link` imports in new localized UI.
- Add translation keys to `fa.json` first (the type source), then `en.json`.
- Do not create authentication bypasses for reviewer access. Reviewer
  credentials and SMS delivery are operational concerns.
- Keep Docker identifiers parameterized with `PROJECT_NAME`; do not hardcode
  the project name in Docker or Compose files.

## Boilerplate and derived projects

This project was created from the web boilerplate and keeps it as a Git remote
named `boilerplate`, so both share history. `boilerplate/main` holds what every
project gets; `boilerplate/main-<module>` branches hold optional capabilities a
project adopts by merging them.

Generic work lands on the boilerplate first and reaches this project by merge.
Before starting work here, classify it:

- **Boilerplate-first** — it would serve another product unchanged: no domain entity,
  product copy, or product decision. Fixes and improvements to code the boilerplate
  already owns are always boilerplate-first.
- **Project-only** — domain features, product copy and docs, project identity, and
  deployment values.
- **Mixed** — split it: the generic seam goes to the boilerplate, a thin adapter stays in
  the project.
- **Extraction candidate** — probably generic, but its shape is not yet proven by use.
  Build it here, mark it as a candidate, and backport it once it is stable.

Propose the classification and the target branch, and wait for the user's approval before
touching the boilerplate: a push there reaches every derived project. Move work down with
`git merge`, never by cherry-picking or copying files. The `upstream-sync` skill owns the
procedure, including auditing this project for generic work that never reached the
boilerplate.

## Documentation routing

- `docs/README.md`: current focus and documentation map.
- `docs/product/mvp.md`: authoritative scope and stable backlog IDs.
- `docs/e1-state.md`, `docs/e2-state.md`: current epic status and next steps.
- `docs/engine/`: architecture and implementation decisions.
- `docs/tasks/`: approved, not-yet-completed hand-off briefs; its `README.md` owns both
  the scheduled queue and the deferred backlog.
- `docs/crawler/`: reusable crawler architecture and developer guides.
- `docs/archive/`: provenance only, never a planning source.

When a correction should persist for future agents, update the closest
`AGENTS.md` rather than expanding a one-off prompt or duplicating it elsewhere.

## Agent harness feedback

If repository-induced friction materially affects a task, append a factual observation to
`docs/agent-friction-log.md`. Log the event only when it caused a concrete execution cost,
such as a wrong implementation, failed verification, substantial avoidable search, a retry,
or human intervention. Do not log routine exploration or infer a harness change from the
event; the `agent-harness-review` skill owns that decision.
