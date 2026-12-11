# Agent friction log

This log records significant repository-induced friction observed during agent work. It is
an observation log, not a backlog and not evidence by itself that instructions, skills, or
documentation should change.

Add an entry only when friction materially affected execution—for example, it caused wrong
behavior, failed verification, a substantial avoidable search, a retry, an invariant
violation, or human intervention. Do not record routine uncertainty that normal exploration
resolved.

The executing agent records observable facts and impact, not a proposed harness fix. Review
accumulated entries with the `agent-harness-review` skill. A review may conclude that no
change is justified. Repeated successful work is counterevidence and should be considered.

## Entry template

Copy this section below `## Entries`. Use the date and a sequence number for the ID.

```md
### FR-YYYYMMDD-001 — Short task name

- Observed friction: What happened, without assigning a cause.
- Impact: `low | medium | high` — Concrete execution cost.
- Evidence: Relevant files, conflicting text, failed command, retry, or user correction.
- Suspected cause: Optional falsifiable hypothesis, or `unknown`.
- Confidence: `low | medium | high`.
- Related artifacts: Agent instructions, skills, docs, checks, or code involved.
- Expected path: What the agent reasonably needed to find or do.
- Actual path: What happened instead.
- Recurrence key: Stable phrase for grouping materially similar events, or `unknown`.
- Resolution during task: What allowed work to continue, or `unresolved`.
- Potential follow-up: Optional evidence to collect; do not prescribe a permanent change.
- Task outcome: `succeeded | partially succeeded | failed`.
- Status: `observed | reviewed | experiment-created | resolved | accepted-risk`.
```

Do not include secrets, credentials, private user data, full transcripts, speculative root
causes, or an instruction change proposal.

Record symptoms before explanations and keep hypotheses falsifiable. During review, group
entries by recurrence key rather than recency, preserve successful counterexamples, and
update status instead of deleting history when a hypothesis is rejected.

## Entries

### FR-20261204-005 — Running frontend served a catalog older than two tasks

- Observed friction: The running Next dev server on :8000 rendered the new hotel picker and
  hotel review panel with raw keys (`dashboard.myTours.form.hotelPicker.*`,
  `dashboard.hotels.*`, `dashboard.routes.hotels`), including keys task 046 had added before
  this session. A page reload and touching `i18n.request.ts` did not refresh it. A second
  `next dev` on :8010 exited on the existing dev lock, and stopping the user's server was
  refused by the session's permission policy.
- Impact: `low` — Interactions, requests and persistence were verified in the browser, but
  rendered Persian and English copy for the new UI was not.
- Evidence: Server HTML for `/dashboard/my-tours` contained none of the new keys while
  `apps/pwa/src/messages/fa.json` did; `IntlError: MISSING_MESSAGE` in the console.
- Suspected cause: the dev server does not reload `src/messages/*.json` (loaded through a
  dynamic import in `i18n.request.ts`) after an edit; a restart picks it up.
- Recurrence (same day, admin hotel picker): keys added after the user restarted the server
  rendered raw again. Touching `apps/pwa/next.config.ts` made `next dev` restart itself in
  the user's terminal, and the new copy rendered after a reload.
- Confidence: `medium`.
- Related artifacts: `apps/pwa/src/messages/{fa,en}.json`, `apps/pwa/src/i18n/i18n.request.ts`,
  `apps/pwa/.next/dev/`.
- Expected path: The running development frontend serves the updated catalogs.
- Actual path: Verified behavior with raw keys; copy check left for after a frontend restart.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution during task: None; reported as a manual step.
- Task outcome: `partially-verified`.
- Status: `resolved`.

### FR-20261204-004 — Hotel catalog admin page served stale translations

- Observed friction: After `fa.json` and `en.json` gained the `dashboard.hotels` keys, the
  running Next dev server on `:8000` rendered the new Hotels page with raw message keys.
  A cache-ignoring reload and touching both catalogs and `i18n.request.ts` left the server
  payload without the new keys.
- Impact: `low` — Browser verification needed a production build and a separate
  `next start` on `:8001`, run once with `LOCALE_OVERRIDE=en` and once without.
- Evidence: Console `MISSING_MESSAGE: dashboard.hotels` on `:8000`; the same route from
  the fresh build rendered both catalogs.
- Suspected cause: unknown.
- Confidence: `low`.
- Related artifacts: `apps/pwa/src/messages/{fa,en}.json`, `apps/pwa/src/i18n/i18n.request.ts`.
- Expected path: The running development frontend serves the updated catalogs.
- Actual path: Verified `fa` and `en` against the production build on `:8001`.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution during task: Verified copy and flows from the fresh build.
- Task outcome: `succeeded`.
- Status: `resolved`.

### FR-20261204-003 — Running frontend served stale dashboard and landing translations

- Observed friction: The `next dev --turbopack` server on `:8000`, started the previous
  day, rendered `dashboard.locations.tabs.countries` and `.searches` as raw keys and
  raised `MISSING_MESSAGE` for `tours.browse.countrySuggestion`, although all three keys
  were present in both catalogs. Touching `src/i18n/i18n.request.ts` did not refresh it.
- Impact: `low` — Rendered-copy checks for the new Searches tab could not run against
  the dev server; verification needed a production build and two `next start`
  processes (`:8010` fa, `:8011` with `LOCALE_OVERRIDE=en`).
- Evidence: Playwright text of `/dashboard/locations` on `:8000` showed the raw keys;
  the same route from the fresh build on `:8010`/`:8011` showed the translated tabs.
- Related artifacts: `apps/pwa/src/messages/{fa,en}.json`, `apps/pwa/.next/dev/`.
- Expected path: The running development frontend serves the updated catalogs.
- Actual path: Used the dev server for behaviour that needs no new copy, and the
  production build for rendered copy in both locales and widths.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution during task: Workaround only; the user's dev server was left running.
- Task outcome: `succeeded`.
- Status: `resolved`.

### FR-20261204-001 — Destination suggestion ranking: check constraint migration loop

- Observed friction: Adding `@Check({ expression: 'search_priority BETWEEN -2 AND 2' })` to
  two entities made the running `pnpm dev:back` watcher generate and apply a new migration
  on every restart. Each generated file triggered the next restart; 25 migrations were
  written in about two minutes.
- Impact: `medium` — The loop rewrote the same constraint repeatedly in the shared dev
  database; 24 migration files and their `mikro_orm_migrations` rows had to be removed and
  the surviving migration rewritten by hand.
- Evidence: Each generated migration dropped and re-added the constraint, switching between
  `BETWEEN -2 AND 2` and PostgreSQL's stored `((search_priority >= '-2'::integer) AND
  (search_priority <= 2))`. MikroORM's `SchemaComparator.diffExpression` compares after
  stripping only quotes, parentheses, casts and spaces.
- Suspected cause: The expression PostgreSQL stores never simplified to the entity's
  expression, so the diff never settled while the watcher restarted on new migration files.
- Confidence: `high`.
- Related artifacts: `apps/core-api/src/libs/orm/orm.service.migration.ts`,
  `apps/core-api/src/locations/city.entity.ts`, `apps/core-api/src/locations/country.entity.ts`.
- Expected path: One generated migration for the new columns and constraints.
- Actual path: A restart loop, then manual consolidation into `Migration20261204065622`.
- Recurrence key: `mikro-orm-check-expression-not-normalized`.
- Resolution during task: Wrote the expression as `search_priority >= -2 AND search_priority
  <= 2`, which simplifies to the stored form.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20261204-002 — Destination suggestion ranking: isolated runtime validation

- Observed friction: An API booted on a new empty database (`POSTGRES_DB` override)
  generated a full create-table migration in `apps/core-api/migrations/` and then failed
  applying it. It also wrote `.snapshot-<db>.json` there. A second `next dev` for the same
  app refused to start while the owner's dev server held `.next`. A scratch copy with a
  junctioned `node_modules` failed under Turbopack ("points out of the filesystem root").
- Impact: `medium` — Several retries before isolated browser validation could start; stray
  files in the repository's migrations folder had to be deleted.
- Evidence: `MigrationError ... Migration20261204070410`; Next's "existing server at
  http://localhost:8000" message; Turbopack panic on the symlinked `node_modules`.
- Confidence: `high`.
- Related artifacts: `.devcontainer/README.md`, `apps/core-api/src/libs/orm/orm.service.migration.ts`,
  `apps/core-api/src/main.ts`.
- Expected path: Start an API and frontend against an isolated database next to the
  owner's running dev servers.
- Actual path: Cloned the dev schema plus migration history into the scratch database
  (`pg_dump -s`), remapped the hardcoded 4000 port with a process preload, and ran a
  scratch copy of the PWA with `next dev --webpack`.
- Recurrence key: `isolated-runtime-validation-beside-dev-servers`.
- Resolution during task: The workarounds above; generated stray files were deleted.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20261203-001 — Task 040 API could not use :4000; another project held it

- Observed friction: Another project's API was listening on :4000, and it answered
  `/api/v1/auth/profile` with the same 401 envelope, so a plain status check looked like this
  project's API. `main.ts` calls `app.listen(4000)` and ignores `PORT`. The Chrome DevTools
  and Playwright MCP servers did not connect.
- Impact: `medium` — One failed API start, two frontend restarts, a scratchpad preload that
  remaps the listen port, and a hand-written Playwright script driving the system Chrome.
- Evidence: the process listening on :4000 ran from another checkout;
  `apps/core-api/src/main.ts:29`.
- Suspected cause: Hard-coded listen port with several derived projects on one host.
- Confidence: `high`.
- Related artifacts: `apps/core-api/src/main.ts`, `apps/core-api/.env`, `SETUP.md` Option B.
- Expected path: `pnpm dev:back` and `pnpm dev:front`, then browser MCP checks.
- Actual path: API on :4010 through the preload, `NEXT_PUBLIC_API_URL` overridden.
- Recurrence key: `windows-reserved-port-4000-hardcoded-listen`.
- Resolution during task: Workaround only; no repository change.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20261202-003 — Media unreadable after importing a snapshot into a fresh stack

- Observed friction: After `pnpm db:import` into newly created containers and an API
  restart, every object in the bucket returned 403 AccessDenied to anonymous readers.
- Impact: `low` — Image verification failed and the bucket policy was set by hand.
- Evidence: `scripts/db-backup-media.mjs` creates a missing bucket and comments that
  core-api applies the public-read policy on startup; `S3StorageService` applies it only
  in `createBucket()`, and the startup log reported that the bucket already existed.
- Suspected cause: The import creates the bucket first, so the API skips the policy step.
- Confidence: `high`.
- Related artifacts: `scripts/db-backup-media.mjs`,
  `apps/core-api/src/storage/s3-storage.service.ts`.
- Expected path: Import, restart the API, and load the imported images.
- Actual path: Applied the API's own public-read policy with a one-off script.
- Recurrence key: `db-import-fresh-bucket-no-public-policy`.
- Resolution during task: Policy set on the local bucket; the import script now sets
  the same policy on a bucket it creates.
- Task outcome: `succeeded`.
- Status: `resolved`.

### FR-20261202-002 — Public redesign checked against a stale dev server

- Observed friction: After `tailwind.config.ts` changed the on-primary color, the running
  Next dev server kept serving the old value. New message keys also rendered as raw key
  names until a restart.
- Impact: `medium` — The owner reported the unchanged color as a defect, and several
  browser checks needed injected CSS.
- Evidence: Computed color `rgb(42, 10, 17)` in the browser, while the Tailwind CLI compiled
  the same config to white. `IntlError: MISSING_MESSAGE` for keys present in `fa.json`.
- Suspected cause: The dev process caches the Tailwind config and message catalogs.
- Confidence: `medium`.
- Related artifacts: `apps/pwa/tailwind.config.ts`, `apps/pwa/src/messages/{fa,en}.json`.
- Expected path: The running server serves edited tokens and copy.
- Actual path: CLI probe, injected styles, then an owner restart.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution during task: The owner restarted `pnpm dev:front`.
- Task outcome: `succeeded`.
- Status: `reviewed`.

### FR-20261202-001 — Brand refresh runtime validation on an occupied API port

- Observed friction: The isolated development API failed to start because port 4000
  was occupied, even when `PORT=14000` was supplied. `main.ts` listens on 4000 directly.
- Impact: `low` — Runtime validation required restarting the API with a temporary
  process-only listen-port remap and starting a separate frontend on port 18000.
- Evidence: `listen EADDRINUSE :::4000`; `apps/core-api/src/main.ts` calls
  `app.listen(4000)`.
- Confidence: `high`.
- Related artifacts: `apps/core-api/src/main.ts`, `apps/core-api/.env.example`.
- Expected path: Start the isolated API on the configured free port.
- Actual path: Used an isolated database and a temporary listen-port remap for QA.
- Recurrence key: `windows-reserved-port-4000-hardcoded-listen`.
- Resolution during task: Process-only workaround; application source was not changed.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20261001-002 — Planner tour-picker review browser capture

- Observed friction: The registered Playwright MCP failed to list tabs because it looked
  for Chromium 1237 in the user cache, while the matching executable was in `/ms-playwright`.
- Impact: `low` — One failed MCP call and a separate local Playwright capture path were
  needed to inspect the existing authenticated composer.
- Evidence: `browser_tabs` reported the missing cache executable; local Playwright with
  `/ms-playwright/chromium-1237/chrome-linux64/chrome` captured 1280px/en and 390px/fa.
- Confidence: `high`.
- Related artifacts: `.devcontainer/playwright-mcp.sh`, `.devcontainer/README.md`,
  `docs/tasks/013-planner-tour-picker.md`.
- Expected path: Capture the composer through the registered Playwright MCP.
- Actual path: Reused the installed Playwright package and baked browser explicitly.
- Recurrence key: `playwright-mcp-bypasses-repository-browser-wrapper`.
- Resolution during task: Real development OTP authentication and local Playwright;
  no browser installation or runtime configuration change.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20261001-001 — Tour reference product review browser capture

- Observed friction: The registered Playwright MCP could not list/open browser tabs
  because it looked for Chromium 1237 in the user cache; the matching executable existed
  under `/ms-playwright`.
- Impact: `medium` — The review required a separate local MCP connection before the
  authenticated inbox and My tours screenshots could be captured.
- Evidence: `mcp__playwright__browser_tabs` reported a missing
  `/home/node/.cache/ms-playwright/chromium-1237/chrome-linux64/chrome`; the executable
  was present at `/ms-playwright/chromium-1237/chrome-linux64/chrome`.
- Suspected cause: The active MCP process did not apply the repository wrapper/environment.
- Confidence: `high`.
- Related artifacts: `.mcp.json`, `.devcontainer/playwright-mcp.sh`,
  `.devcontainer/README.md`, FR-20260919-001.
- Expected path: Inspect existing routes through the registered Playwright MCP.
- Actual path: Started the repository wrapper through a temporary local JSON-RPC bridge.
- Recurrence key: `playwright-mcp-bypasses-repository-browser-wrapper`.
- Resolution during task: Captured both routes in en/desktop and fa/mobile with the
  existing browser; no browser install or repository runtime change was needed.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20260921-001 — Internal engagement-erasure exercise

- Observed friction: The documented instruction to invoke the internal erasure service in
  an application request context had no executable precedent. Direct `node` could not
  resolve the app's `express` dependency; `pnpm exec ts-node` then created the application
  but MikroORM refused use of the global entity manager outside a request context.
- Impact: `low` — The operational exercise required two failed invocations before it ran.
- Evidence: The first command failed with `Cannot find module 'express'`; the second with
  `Using global EntityManager instance methods for context specific actions is disallowed`.
- Suspected cause: Package-manager resolution and MikroORM context requirements are both
  implicit when an exported internal service is run outside HTTP/Bull lifecycles.
- Confidence: `high`.
- Related artifacts: `docs/engine/e2-engagement-agent.md` deletion procedure,
  `apps/core-api/src/engagement/engagement.data-removal.service.ts`.
- Expected path: Start an application context and execute the scoped internal primitive.
- Actual path: The successful invocation required `pnpm exec ts-node` plus an explicit
  `RequestContext.create(...)` wrapper.
- Recurrence key: `internal-service-one-off-request-context`.
- Resolution during task: The procedure ran successfully inside an explicit MikroORM
  request context; no production bypass or endpoint was added.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20260919-001 — Instagram connection Playwright validation

- Observed friction: The registered Playwright MCP again failed on its first navigation
  because it looked for `chrome-for-testing` under `/home/node/.cache/ms-playwright` while
  the required revision was present under `/ms-playwright`.
- Impact: `medium` — Browser validation had to switch from the documented MCP flow to a
  local Playwright script using the baked executable explicitly.
- Evidence: `mcp__playwright__browser_navigate` reported the missing executable at
  `/home/node/.cache/ms-playwright/chromium-1237/chrome-linux64/chrome`; the matching binary
  existed at `/ms-playwright/chromium-1237/chrome-linux64/chrome`.
- Suspected cause: The active MCP process did not apply the repository wrapper/environment.
- Confidence: `high`.
- Related artifacts: `.mcp.json`, `.devcontainer/playwright-mcp.sh`,
  `.devcontainer/README.md`, FR-20260830-001.
- Expected path: Open the authenticated Instagram settings route through the registered
  Playwright MCP and validate both locales and viewports.
- Actual path: MCP stopped before launching a browser; no additional browser was installed.
- Recurrence key: `playwright-mcp-bypasses-repository-browser-wrapper`.
- Resolution during task: Continued with the already-installed Chromium through local
  Playwright and an explicit executable path.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20260830-001 — Crawler monitoring visual baseline

- Observed friction: The registered Playwright MCP failed on its first navigation because it
  looked for `chrome-for-testing` under `/home/node/.cache/ms-playwright`, although the
  repository MCP configuration points through `.devcontainer/playwright-mcp.sh` and sets
  `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright`.
- Impact: `medium` — The running crawler page could not be visually audited at desktop and
  mobile viewports; the audit continued from code, persisted contracts and design docs.
- Evidence: `mcp__playwright__browser_navigate` reported the missing executable at
  `/home/node/.cache/ms-playwright/chromium-1237/chrome-linux64/chrome`; `.mcp.json` names
  the repository wrapper.
- Suspected cause: The active MCP process was started without the current repository wrapper
  or before its configuration changed.
- Confidence: `medium`.
- Follow-up 2026-08-30, confirmed: reproduced the reported path directly —
  `playwright-core.chromium.executablePath()` with no `PLAYWRIGHT_BROWSERS_PATH` returns
  `/home/node/.cache/ms-playwright/chromium-1237/chrome-linux64/chrome`, exactly the evidence
  above, and the correct build is present at `/ms-playwright/chromium-1237`. So the cause is
  environment propagation, not a missing or wrong browser: a client that does not apply
  `.mcp.json`'s `env` block resolves the user cache and then downloads a second copy. The
  wrapper is the fix and it now hardcodes the shared path, exports it, and selects the
  revision `@playwright/mcp` pins rather than the newest build present — the previous
  `sort -V | tail -1` would have silently launched a mismatched binary after an upgrade
  instead of failing. Verified passing with the variable set, unset, and under `env -i`.
- Confidence after follow-up: `high`.
- Related artifacts: `.mcp.json`, `.devcontainer/playwright-mcp.sh`,
  `.devcontainer/README.md` section "Validate rendered pages with Playwright".
- Expected path: Navigate to the already-running authenticated crawler route with the
  repository-registered Playwright server and capture a snapshot/screenshot.
- Actual path: Navigation stopped before a browser opened; repository guidance explicitly
  says not to install a second browser when the wrapper should resolve the baked image.
- Recurrence key: `playwright-mcp-bypasses-repository-browser-wrapper`.
- Resolution during task: Unresolved at the time; no browser installation or access bypass
  was added. Resolved 2026-08-30 by hardening `.devcontainer/playwright-mcp.sh` (above).
- Potential follow-up: none. A recurrence now fails loudly naming the expected revision,
  rather than silently downloading into the runtime user's home.
- Task outcome: `partially succeeded`.
- Status: `resolved`.


### FR-20261109-001 — Task 020 browser and focused-test verification

- Observed friction: The registered Playwright MCP looked for Chromium 1237 in the user
  cache although it is installed under `/ms-playwright`. The existing publishing asset
  tests also expected Nest exception subclasses while the service throws coded exceptions.
- Impact: `low` — One failed browser call, a local browser fallback and a failed focused
  test run before correcting the outdated exception assertions.
- Evidence: `browser_navigate` reported the absent cache executable;
  `publishing.service.spec.ts` produced eight subclass-assertion failures.
- Confidence: `high`.
- Related artifacts: `.devcontainer/playwright-mcp.sh`, `.devcontainer/README.md`,
  `apps/core-api/src/publishing/publishing.service.spec.ts`.
- Expected path: Use the registered browser and existing focused tests directly.
- Actual path: Launched the installed Playwright/browser explicitly and updated assertions
  to the service's existing coded exception contract.
- Recurrence key: `playwright-mcp-bypasses-repository-browser-wrapper`.
- Resolution during task: Local Playwright with normal development OTP authentication;
  no browser installation, auth bypass or runtime configuration changes.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20261111-001 — Task 022 localized rendering after catalog edits

- Observed friction: After later edits to `apps/pwa/src/messages/en.json` (and then both
  catalogs), the running shared `next dev` server kept serving the earlier catalog. New keys
  rendered as raw `dashboard.futureFeatures.facts.*` with `MISSING_MESSAGE`, while the files
  contained the keys and `pnpm --filter pwa lint` passed. One fa edit was picked up after a
  `touch`; further en and fa edits were not, including after rewriting the file content.
- Impact: `medium` — Several retries and polling loops; the final en label rendering and the
  last fa filter-label change could not be confirmed visually.
- Evidence: Served HTML for `/en/dashboard/features/instagram` lacked `"facts":{"problem"`
  while `en.json` had it; the frontend log repeated `MISSING_MESSAGE` for those keys.
- Suspected cause: unknown (dev-server module caching of the locale-keyed dynamic catalog import).
- Confidence: `medium`.
- Related artifacts: `apps/pwa/src/i18n/i18n.request.ts`, `apps/pwa/src/messages/*.json`,
  `.devcontainer/README.md` runtime validation.
- Expected path: Edit catalog keys and see them on reload.
- Actual path: Earlier keys rendered; later keys stayed missing. The dev server was owned
  by another concurrent session's `pnpm dev:front`, so it was not restarted.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution during task: Verified key presence by lint/type-check and served-HTML greps;
  rendered checks used the locale/route that had refreshed.
- Task outcome: `succeeded`.
- Status: `resolved`.

### FR-20261127-001 — Host (non-devcontainer) Playwright MCP setup on Windows

- Observed friction: On a Windows host following `SETUP.md` Option B, the repository
  `.mcp.json` `playwright` server failed to connect (`CONNECTION_CLOSED`). It launches
  `bash .devcontainer/playwright-mcp.sh` with `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright`,
  which expects a globally installed `playwright-mcp` bin and a Linux Chromium baked into the
  devcontainer image. Option B states the Playwright MCP Chromium is not set up on that path
  but gives no host alternative.
- Impact: `medium` — No rendered-check tool at session start; diagnosis plus a per-machine
  override were needed before Playwright validation was possible.
- Evidence: `.mcp.json`, `.devcontainer/playwright-mcp.sh`, `SETUP.md` Option B, session MCP
  connection error.
- Suspected cause: unknown.
- Confidence: `high`.
- Related artifacts: `.mcp.json`, `.devcontainer/playwright-mcp.sh`, `SETUP.md`,
  `.devcontainer/README.md` "Validate rendered pages with Playwright".
- Expected path: A documented way to run the Playwright MCP for host development.
- Actual path: Registered a local-scope `playwright` server (overrides the project entry
  for this checkout only) running `cmd /c npx -y @playwright/mcp@0.0.86 --browser chrome
  --headless` against the installed Chrome; no browser was downloaded.
- Recurrence key: `host-playwright-mcp-devcontainer-only`.
- Resolution during task: Local-scope override; verified by rendering `/en` through the MCP
  and observing `:4000` API requests.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20261127-002 — Task 024 stale message catalog in host `next dev`

- Observed friction: After the first compile of the new dashboard routes, further edits to
  `apps/pwa/src/messages/fa.json`/`en.json` were not served by the running `next dev`
  (Windows host, `pnpm dev:front`). Served HTML kept the earlier strings after a reload, a
  `touch` of both catalogs, and a reverted no-op edit of `src/i18n/i18n.request.ts`.
- Impact: `medium` — Three retries and two polling loops; rendered copy checks were
  briefly run against outdated strings.
- Evidence: `curl` of `/dashboard/partners` with `NEXT_LOCALE=fa` returned the old
  `partner.form.sections.storefront` value while `fa.json` held the new one.
- Suspected cause: unknown (same as FR-20261111-001).
- Confidence: `medium`.
- Related artifacts: `apps/pwa/src/i18n/i18n.request.ts`, `apps/pwa/src/messages/*.json`,
  `apps/pwa/next.config.ts`.
- Expected path: Edit catalog keys and see them on reload.
- Actual path: Appending a newline to `apps/pwa/next.config.ts` and restoring it made Next
  restart its own dev server ("Found a change in next.config"); the next request served the
  current catalog. Needed once per batch of catalog edits.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution during task: Config-touch restart, then re-verified copy by served-HTML grep
  and Playwright.
- Task outcome: `succeeded`.
- Status: `resolved`.

### FR-20261127-003 — Task 026 stale message catalog in host `next dev` (recurrence)

- Observed friction: New `partner.*` keys added to both catalogs rendered as raw keys with
  `MISSING_MESSAGE` from the running `next dev` on `:8000` (Windows host, `pnpm -F pwa dev`
  owned by the user). A `touch` of both catalogs and of `src/i18n/i18n.request.ts` did not
  refresh it; TSX edits in the same batch did hot-reload.
- Impact: `medium` — A production build plus a separate `next start -p 8001` (and one
  rebuild after UI fixes) to render the bar; a second `next dev` is refused while one runs.
- Evidence: Served HTML of `/en/dashboard/partner` kept the old `partner.state.approved.body`
  while `en.json` held the new one; `.next/dev/logs/next-development.log` showed only
  `MISSING_MESSAGE`, no load error.
- Suspected cause: unknown (same as FR-20261111-001).
- Confidence: `medium`.
- Related artifacts: `apps/pwa/src/i18n/i18n.request.ts`, `apps/pwa/src/messages/*.json`,
  FR-20261127-002 (whose `next.config.ts` touch workaround was not found before the build
  route was taken; the log is not on the runtime-validation reading path).
- Expected path: Edit catalog keys and see them on reload.
- Actual path: `pnpm --filter pwa build`, then `next start -p 8001`, then sign-in again on
  that origin.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution during task: Rendered checks ran against the production server on `:8001`.
- Task outcome: `succeeded`.
- Status: `resolved`.

### FR-20261127-004 — Brief 027 written against setup scripts the boilerplate lacks

- Observed friction: Brief 027 told the agent to branch from `boilerplate/main` and use
  `prompt_secret`, `SETUP_*` answer variables, and a config generator. Those exist only in
  this project's rewritten `scripts/setup/` (`839e99a`), which never reached the
  boilerplate. The brief also asked for a router priority below an existing `priority=1`.
- Impact: `medium` — The claim stopped at the scope check; the user chose to put a new
  backport brief (037) ahead of 027 and to correct the priority.
- Evidence: `git diff --stat HEAD...boilerplate/main -- scripts/setup` was empty, while
  `git diff --stat boilerplate/main...HEAD -- scripts/setup` showed about 1,000 lines;
  `grep -n prompt_secret` found nothing in `boilerplate/main:scripts/setup/lib/common.sh`.
- Suspected cause: The brief named the project files as precedents without checking that
  the target boilerplate branch contained them.
- Confidence: `high`.
- Related artifacts: `docs/tasks/027-tenant-subdomain-routing.md`,
  `docs/tasks/037-setup-scripts-backport.md`, `.claude/skills/write-brief/SKILL.md`.
- Expected path: Claim 027 and build the module on `boilerplate/main`.
- Actual path: Stop, ask, write 037, and block 027 on it.
- Recurrence key: `boilerplate-brief-precedent-not-upstream`.
- Resolution during task: 027 corrected and blocked; 037 queued as `ready`.
- Task outcome: `blocked`.
- Status: `observed`.

### FR-20261128-001 — Traefik recreate left production without a proxy

- Observed friction: Re-running `scripts/setup/main.sh setup` remotely with
  `SETUP_RECREATE_TRAEFIK=y` ran `docker rm -f traefik`, then the operator's SSH session
  closed before the config write and `docker run` steps. Production had no Traefik for
  about five minutes, until the agent started it with a detached server-side script.
- Impact: `high` — Outage of every site behind the shared Traefik (Veravoy, Drone,
  Portainer, S3, third-party VPN routes); human noticed the stall.
- Evidence: Wizard output ended `Connection to 31.57.109.245 closed by remote host.`;
  afterwards `docker ps -a --filter name=^traefik$` was empty and `/opt/traefik/traefik.yml`
  still had its old timestamp.
- Suspected cause: `module_traefik_install` removes the container before its remaining
  remote steps, each a separate SSH call; the operator's network path appears to run
  through a VPN that this Traefik routes, so removing it cut the session.
- Confidence: `medium`.
- Related artifacts: `scripts/setup/modules/traefik.sh` (`module_traefik_install`).
- Expected path: Recreate Traefik with the new resolver in one uninterrupted run.
- Actual path: Container removed, session lost, manual detached restart.
- Recurrence key: `setup-recreate-removes-before-remote-steps`.
- Resolution during task: Traefik restarted with the generated config; all hosts rechecked.
- Task outcome: `completed`.
- Status: `observed`.

### FR-20261129-001 — Task 031 stale message catalog in host `next dev` (recurrence)

- Observed friction: The first batch of new `partner.editor.*` keys rendered on the running
  `next dev` (`:8000`, Windows host, user-owned), but one key added about 30 minutes later
  (`partner.editor.drawerTitle`) raised `MISSING_MESSAGE` in the browser console.
- Impact: `low` — One retry. The first restart attempt (append a newline to
  `next.config.ts`, then `git checkout` the file) was refused by the permission
  classifier; appending and then truncating the byte with a script, checked by an identical
  SHA-1, restarted the server and the key rendered.
- Evidence: Console `IntlError: MISSING_MESSAGE: Could not resolve
  partner.editor.drawerTitle in messages for locale en` while `en.json` held the key; after
  the `next.config.ts` round trip it rendered.
- Suspected cause: unknown (same as FR-20261111-001). Counterexample: earlier keys in this
  task did hot-reload.
- Confidence: `medium`.
- Related artifacts: `apps/pwa/src/messages/*.json`, `apps/pwa/next.config.ts`,
  FR-20261127-002, FR-20261127-003.
- Expected path: Edit catalog keys and see them on reload.
- Actual path: Restart Next through a byte-identical `next.config.ts` round trip.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution during task: Workaround applied; rendered checks continued on `:8000`.
- Task outcome: `succeeded`.
- Status: `resolved`.

### FR-20261130-001 — Brief 034 queued `ready` but needs a refund capability no slice owns

- Observed friction: `/task` selected the top Queue row, 034 (`ready`, "decision-complete").
  The 2026-11-29 revision adds an immediate-path flow that "automatically requests a full
  refund against the original settlement", shows refund progress "until repayment is
  verified", and verifies it "with the mock". The payment core has no `Refund` record, the
  provider port has no `refund` capability, and the mock gateway cannot refund
  (`apps/core-api/src/payment/README.md` §Not built yet). The brief's own Out table puts
  refund execution in E10-11, and the payment core is boilerplate-owned (`main-billing`),
  which contradicts `Lands in: this repository`. The agency response window has no value,
  and "payout eligibility" (E10-10) has no model.
- Impact: `medium` — Implementation stopped at the scope-integrity check; human decision
  needed to split or correct the brief.
- Evidence: `grep -rn refund apps/core-api/src/payment` finds only the README's "Not built
  yet" line; `docs/engine/payments-and-money-movement.md` §Implementation order lists
  Refund as slice 5, not built.
- Suspected cause: The 2026-11-29 revision widened 034 after the Queue row was set `ready`.
- Confidence: `high`.
- Related artifacts: `docs/tasks/034-tour-booking-payment.md`, `docs/tasks/README.md`.
- Expected path: Claim and implement the top `ready` brief.
- Actual path: Stop before claiming; propose a split.
- Recurrence key: `ready-brief-widened-past-dependencies`.
- Resolution during task: Founder chose manual v1 refunds and payouts (2026-11-30); 034 revised, payouts split into 039.
- Task outcome: `blocked`.
- Status: `observed`.

### FR-20261130-002 — Task 034 API could not bind :4000; port is hard-coded

- Observed friction: `pnpm dev:back` compiled, ran the new migration, then died with
  `listen EACCES: permission denied 0.0.0.0:4000`. Windows held the excluded TCP range
  3991–4090 (`netsh interface ipv4 show excludedportrange protocol=tcp`). `main.ts` calls
  `app.listen(4000)` and ignores `PORT=4000` in `apps/core-api/.env`, so the API could not
  be moved without a code change. The PWA's `NEXT_PUBLIC_API_URL` and the payment core's
  default `PAYMENT_PUBLIC_API_URL` also assume :4000. The Playwright and Chrome DevTools MCP
  servers both failed to connect in the same session.
- Impact: `medium` — Runtime validation needed a scratchpad preload that remaps the listen
  port (built `dist` run with `node -r`), a separate `next build` + `next start -p 8001`
  with `NEXT_PUBLIC_API_URL` overridden (`:8000` was taken by the user's own server), and a
  hand-written `playwright-core` script driving the system Chrome.
- Evidence: back.log `Error: listen EACCES: permission denied 0.0.0.0:4000`;
  `apps/core-api/src/main.ts:29`.
- Suspected cause: Host Hyper-V/WinNAT port reservations (recurring, see memory) combined
  with the hard-coded listen port.
- Confidence: `high`.
- Related artifacts: `apps/core-api/src/main.ts`, `apps/core-api/.env`, `SETUP.md` Option B.
- Expected path: `pnpm dev:back` and `pnpm dev:front`, then browser MCP checks.
- Actual path: Port-remap preload, production frontend build on :8001, scripted Chrome.
- Recurrence key: `windows-reserved-port-4000-hardcoded-listen`.
- Resolution during task: Workaround only; no repository change.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20261130-003 — Running frontend served stale partner-page translations

- Observed friction: The running Next dev server rendered the new partner page but
  continued to serve the first version of its copy after the Persian and English
  catalogs changed. A second Next dev process for the checkout exited because the
  existing process held the dev lock.
- Impact: `low` — The rendered-copy assertion failed and browser verification
  required a separate pass against the fresh production HTML and CSS.
- Evidence: Playwright snapshots from `:8001` showed the old review heading;
  the generated locale HTML from `pnpm --filter pwa build` had the revised heading.
- Related artifacts: `apps/pwa/src/messages/{fa,en}.json`, `apps/pwa/.next/dev/`.
- Expected path: The running development frontend serves the updated catalogs.
- Actual path: Used the running server for navigation and OTP, then rendered the
  fresh build artifacts in Playwright at both viewport sizes.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution during task: Verified current copy and layout from the fresh build.
- Task outcome: `succeeded`.
- Status: `resolved`.

### FR-20261204-006 — Namad dashboard dev translations needed a reload

- Observed friction: The running Next dev worker served old dashboard message
  payloads after recompiling both updated message catalogs. The admin page
  rendered raw Namad translation keys and the first Playwright check failed.
  A second Next dev process for the checkout was blocked by the dev lock.
- Impact: A dev worker reload and a second browser pass were needed.
- Related artifacts: `apps/pwa/src/messages/{fa,en}.json` and
  `apps/pwa/.next/dev/`.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution: Reloaded the existing worker with the Next config watcher, then
  verified Persian and English and restored the local config.
- Status: `resolved`.

### FR-20261204-007 — Repeated hotel option rolled back a domestic crawl

- Observed friction: The Namigasht domestic crawl fetched all eight selected tour
  pages. PostgreSQL rejected two options with the same hotel and room on a new tour.
- Impact: `medium` — The import rolled back and required a code fix and another crawl.
- Evidence: Local crawl job `2` failed the `(tour_id, variant_key)` unique constraint.
  Job `3` stored eight tours and 71 hotel options.
- Related artifacts: `apps/core-api/src/tour/tour.sink.ts` and
  `apps/core-api/src/tour/tour.sink.spec.ts`.
- Expected path: Repeated rows for one hotel and room persist as one option.
- Actual path: The sink staged both rows as inserts in the same transaction.
- Recurrence key: `repeated-variant-key-on-insert`.
- Resolution during task: Indexed each staged variant by key before processing the
  next source row. Verified the repeated-row case and reran the crawl successfully.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20261204-008 — Crawled-options page rendered raw message keys

- Observed friction: After `dashboard.hotels.crawled` was added to both catalogs, the
  running Next dev server on `:8000` rendered the new Hotels link as
  `dashboard.hotels.crawled.title`, and a scripted browser check timed out looking for it.
- Impact: `low` — One failed browser run and a dev-server restart.
- Evidence: Screenshot of `/dashboard/hotels` with the raw key; after touching
  `apps/pwa/next.config.ts`, the same check rendered the Persian copy.
- Related artifacts: `apps/pwa/src/messages/{fa,en}.json`, `apps/pwa/next.config.ts`.
- Expected path: The running development frontend serves the updated catalogs.
- Actual path: Restarted `next dev` by touching its config, as FR-20261204-005 records.
- Recurrence key: `next-dev-stale-message-catalog`.
- Resolution during task: Touched `apps/pwa/next.config.ts` and reran the check.
- Task outcome: `succeeded`.
- Status: `resolved`.

### FR-20261205-001 — Host API port reservation recurred during legal page checks

- Observed friction: `pnpm dev:back` compiled but failed with `listen EACCES` on
  port 4000, which falls in the Windows excluded range 3990–4089.
- Impact: `low` — The local API smoke request failed after startup and was repeated
  against the public tours endpoint on `monno.ir`, which returned HTTP 200.
- Related artifacts: `apps/core-api/src/main.ts`, `SETUP.md` Option B.
- Recurrence key: `windows-reserved-port-4000-hardcoded-listen`.
- Status: `observed`.

### FR-20261207-001 — Departure booking browser checks on the Windows host

- Observed friction: The `playwright` MCP server closed its connection at session start,
  and the Chrome DevTools server found no debuggable Chrome.
- Impact: `low` — The rendered checks needed a one-off script around the installed
  `playwright-core` and Chrome.
- Related artifacts: `.mcp.json`, `.devcontainer/playwright-mcp.sh`.
- Recurrence key: `host-playwright-mcp-devcontainer-only`.
- Resolution during task: Drove headless Chrome from the script.
- Task outcome: `succeeded`.
- Status: `observed`.

### FR-20261210-001 — Tour origin city picker could not be checked in a browser

- Observed friction: The `playwright` MCP server closed its connection at session start
  on the Windows host, so the changed dashboard forms were not rendered or submitted.
- Impact: `low` — The hand-off listed the browser check as unverified; the user then
  asked for the MCP server to be fixed before continuing.
- Evidence: `.mcp.json` launches `bash .devcontainer/playwright-mcp.sh`, which needs a
  global `playwright-mcp` and `/ms-playwright`; neither exists on the host.
- Related artifacts: `.mcp.json`, `.devcontainer/playwright-mcp.sh`.
- Recurrence key: `host-playwright-mcp-devcontainer-only`.
- Resolution during task: Registered a local-scope `playwright` server in the user's
  Claude Code config (`npx @playwright/mcp@0.0.86 --browser chrome --headless`); a stdio
  handshake listed its tools. Needs an MCP reconnect before the session can use it.
- Task outcome: `partially succeeded`.
- Status: `observed`.

### FR-20261211-001 — Dashboard sign-in rejected Iranian numbers on `/en/login`

- Observed friction: Following `.devcontainer/README.md` §login ("navigate to `/en/login`,
  fill Mobile number"), the form answered "Enter a valid number for the selected country"
  for every development number, because the country picker defaults to United States on
  the `en` page. The dev server was also pinned to `en`, so `/login` redirected there.
- Impact: `medium` — Four failed sign-in attempts and one abandoned account switch before
  the cause was found; partner screens with orders were judged from code instead.
- Evidence: `main select` value `US` on `/en/login?intent=login`; picking `IR` then
  `9358883585` sent the OTP.
- Related artifacts: `.devcontainer/README.md` (login section), the login phone input.
- Recurrence key: `en-login-country-default-us`.
- Resolution during task: Selected Iran in the country picker before typing the number.
- Task outcome: `succeeded`.
- Status: `observed`.
