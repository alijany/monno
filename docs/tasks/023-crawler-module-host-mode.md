# Task — Bring the crawler module current and give it host-mode Camoufox settings

Filename: `023-crawler-module-host-mode.md`.

**Written:** 2026-11-25 · **Product backlog:** none
**Depends on:** boilerplate `58348a3` (local development without the devcontainer) on
`boilerplate/main` — landed
**Lands in:** `boilerplate/main-crawler` first, then merged here — see `AGENTS.md`
§Boilerplate and derived projects
**Source:** user decision 2026-11-25: Camoufox host-mode settings stay in this project
until `main-crawler` catches up with `boilerplate/main`

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog.

## 0. Working set

**Read:** `.claude/skills/upstream-sync/SKILL.md` (§Land upstream first, and the module-branch
note), then `apps/pwa/AGENTS.md` §Localization inside the boilerplate worktree.
**Do not read:** this project's product docs, Instagram/E2 code, or `docs/archive/`. Nothing
product-specific belongs on `main-crawler`.

**Files and precedents.**

```text
apps/pwa/src/components/dashboard/dashboard.constants.route-groups.tsx
    Conflict 1. Take boilerplate/main's `labelKey` structure; this project's copy
    (RouteItems.crawler with labelKey "crawler") is the precedent for the crawler entry.
apps/pwa/src/app/[locale]/dashboard/crawler/
    This project's localized crawler pages: precedent for moving main-crawler's
    apps/pwa/src/app/dashboard/crawler/ under [locale] (strip product-specific screens).
apps/pwa/src/messages/fa.json, en.json  `dashboard.routes.crawler` and crawler copy keys.
docs/README.md
    Conflict 2. Keep boilerplate/main's agent entry point; move main-crawler's crawler
    index to docs/crawler/README.md, as this project already did (docs/crawler/README.md).
scripts/setup-local-env.mjs, docker-compose.dev.yml, SETUP.md
    Project-local Camoufox host-mode settings added in e3e3c74 — the content to move.
```

**Task-specific invariants.**

- After the catch-up merge, the old non-localized `apps/pwa/src/app/dashboard/` tree
  (crawler pages plus stale copies of dashboard pages) must not survive: every dashboard
  route lives under `app/[locale]/`.
- The catch-up merge and the Camoufox change are separate commits on `main-crawler`
  (sync first, per the skill), so the module's history shows what came from core.

## 1. Outcome

A project that adopts the crawler module gets the current boilerplate core (fa/en
localization, Next.js 16, the devcontainer-free setup) without a broken crawler dashboard,
and can run the Camoufox sidecar on the host with `pnpm setup:local` + `pnpm infra:up`.
This project then receives the same settings by merge and drops its local copies.

## 2. Evidence and reason

Observed 2026-11-25: `boilerplate/main-crawler` (`0988eea`) is 10 commits behind
`boilerplate/main` (`58348a3`), including `cebfa9d` (localization, Next.js 16, routes moved
under `app/[locale]/`). A trial merge conflicted only in the two files above, but left the
crawler pages under the non-localized `app/dashboard/crawler/`, which the localized layout
no longer serves. The Camoufox host settings build on `scripts/setup-local-env.mjs` and
`docker-compose.dev.yml`, which exist only on `boilerplate/main`, so they cannot land on
`main-crawler` before this catch-up.

## 3. Decided behavior

1. In a boilerplate worktree, merge `boilerplate/main` into a branch off
   `boilerplate/main-crawler`; resolve the two conflicts as listed in §0, move the crawler
   pages under `app/[locale]/dashboard/crawler/`, and replace hardcoded Persian strings
   with `fa.json`/`en.json` keys.
2. On top of that, add the generic Camoufox host-mode settings, using this project's
   `e3e3c74` as the source but only the crawler parts:
   - the `CAMOFOX_BASE_URL` override (`http://camofox:9377` → `http://localhost:9377`) in
     `scripts/setup-local-env.mjs`;
   - the commented `camofox` service and `browser-data` volume in `docker-compose.dev.yml`;
   - the `CAMOFOX_BASE_URL` row in the SETUP.md Option B table.
3. With user approval, push and merge into `boilerplate/main-crawler`, then merge it into
   this project. Keep this project's `PUBLIC_SITE_URL` override and db-snapshot/tunnel
   notes from `e3e3c74`; drop only the now-duplicated Camoufox lines.

## 4. Scope

**In:**

- Catching `boilerplate/main-crawler` up with `boilerplate/main`, including the crawler
  dashboard's localization.
- Moving the Camoufox host-mode settings from this project to `main-crawler`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| New crawler features or providers | Not part of the catch-up |
| Enabling the Camoufox sidecar by default | It stays optional and commented out |
| `PUBLIC_SITE_URL` override | Project-only setting; `boilerplate/main` has no such config |

## 5. Decisions and blockers

None — this brief is decision-complete. Each push to the boilerplate still needs the
user's go-ahead at the time, per the upstream-sync skill.

## 6. Verification bar

- In the `main-crawler` worktree: `pnpm --filter pwa lint` and `pnpm --filter core-api lint`
  pass; no file remains under `apps/pwa/src/app/dashboard/`.
- `/fa/dashboard/crawler` and `/en/dashboard/crawler` render for an admin with localized
  sidebar labels (no raw message keys).
- `pnpm setup:local` on a fresh copy sets `CAMOFOX_BASE_URL=http://localhost:9377`, and a
  second run changes nothing.
- After merging down here: `pnpm setup:local` still sets `PUBLIC_SITE_URL`, and
  `git grep -n camofox docker-compose.dev.yml` shows one service block, not two.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/crawler/developer/browser-gateway-camofox.md` — host-mode sidecar address |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
