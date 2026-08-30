# Task — Health-gate the Drone deploy and retire the offline path

**Written:** 2026-08-30 · **Product backlog:** none (ops/infra)
**Depends on:** nothing
**Source:** Agent deployment-readiness audits + founder review, 2026-08-30 session. Founder
scoped deployment to **Drone only** (push to `prd`); the offline/air-gapped path and any
agent-run deploy CLI are dropped. Resource ownership is **host-shared**.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog.

## 0. Working set

**Read:** `.drone.yml`, `docker-compose.yml`, `apps/core-api/Dockerfile`,
`apps/pwa/Dockerfile`, `README.md` (the "CI/CD (Drone)" section, ~lines 54–68),
`scripts/deploy-offline.sh` (being deleted), the nearest core-api controller for module
wiring, and `apps/core-api/src/libs/orm/orm.service.migration.ts` for the production
migration/rollback boundary. **Do not read:** `scripts/setup/**` (separate brief),
product/engine docs.

**Files and precedents.**

```text
.drone.yml:51-67        `build and deploy` step: `docker compose up -d` then `docker image prune -f` — no --wait, no health gate
docker-compose.yml:60-64 db healthcheck — the shape to copy for api and pwa
docker-compose.yml:79    pwa already gets NEXT_PUBLIC_SMS_ENABLED via compose — nothing to fix in the Drone path
apps/core-api/Dockerfile confirm what the runtime layer contains (node is present; curl/wget maybe not) for the healthcheck test
apps/pwa/Dockerfile      Next.js standalone `runner` — same check; note the runtime PORT env
docker-compose.yml:99    Traefik currently routes PWA traffic to :4000; health and routing must share the same resolved port
orm.service.migration.ts API startup applies forward migrations; reverting code does not reverse database state
README.md:58-66          "CI/CD (Drone)" — says `docker compose up -d --no-build`, which no longer matches .drone.yml
scripts/deploy-offline.sh  Offline SCP/-image-bundle deploy — DELETE; only self-referenced + one stale task doc
```

**Task-specific invariants.**

- Deployment happens only on the Drone runner, which has the repo checked out. Every
  compose-referenced repo file (`docker/xray/config.template.json`, etc.) is already on
  disk there — there is no file-shipping problem to solve.
- Redis / RustFS / Traefik are host-shared, created by `scripts/setup/`, and are **not**
  touched by the app deploy. `docker compose up` only manages this project's services.
- `.drone.yml` volume host paths cannot use the `project_name` secret (see the comment at
  the bottom of the file) — do not introduce a change that needs interpolation there.
- The API currently has no health/ping route.
- Root `.env` supplies `PORT` to the PWA container while Traefik's PWA service port is
  hardcoded. A healthcheck must not go green on a port Traefik does not route to.

## 1. Outcome

A push to `prd` that produces a broken container (bad migration, missing env, crash loop)
makes the Drone build **fail** instead of going green: `docker compose up` waits for `api`
and `pwa` to report healthy and the step exits non-zero if they do not, with the failing
service's logs in the build output. A new `GET /api/v1/health` readiness route is what the
gate checks. `scripts/deploy-offline.sh` and its stale references are removed, and the
README's Drone section matches what the pipeline actually does.

## 2. Evidence and reason

- `.drone.yml`'s deploy step is `docker compose up -d` followed by `docker image prune -f`.
  `up -d` returns as soon as containers are *created*; a container that then crash-loops
  never fails the build. The only healthcheck in `docker-compose.yml` is on `db`.
- `README.md` says the pipeline "Runs `docker compose up -d --no-build` to deploy" — the
  file builds a base image and runs `docker compose up -d` (compose builds `api`/`pwa`).
  The doc describes an older pipeline.
- `scripts/deploy-offline.sh` implements an air-gapped SCP deploy that the founder has
  ruled out of scope. It is referenced only by itself and one stale line in
  `docs/tasks/2026-08-21-localized-domain-routing.md`.

## 3. Decided behavior

**Add an API readiness endpoint.** Add `GET /api/v1/health` to core-api (unauthenticated,
outside any guard), following the nearest existing controller for module wiring: returns
`200` `{"status":"ok"}` when the process is up **and** a `SELECT 1` against Postgres
succeeds; `503` otherwise. This is a readiness probe — the deploy gate needs the DB
dependency verified, not just liveness.

**Healthchecks for `api` and `pwa`** in `docker-compose.yml`, modelled on `db`'s
(`interval`/`timeout`/`retries` similar; add a `start_period` generous enough for Nest boot
+ first migration, ~40s):

- `api`: check `http://127.0.0.1:4000/api/v1/health`. Prefer a `node -e` one-liner
  (`fetch(...).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))`) over adding
  `curl` to the image; confirm against `apps/core-api/Dockerfile`.
- `pwa`: use a Node one-liner that reads `process.env.PORT || '4000'` inside the container
  and checks `/`. Do not embed an unescaped `${PORT...}` in Compose YAML, where Compose
  would interpolate it on the host before the healthcheck runs.

Keep public routing and the healthcheck on the same value: change the PWA Traefik service
label to `loadbalancer.server.port=${PORT:-4000}`. The value is resolved by Compose from the
same root environment supplied to the container. A different configured `PORT` must either
make both internal health and Traefik routing use that port or fail configuration; it must
never produce a healthy-but-unreachable PWA.

**Gate the Drone deploy.** In `.drone.yml`'s `build and deploy` step, replace
`docker compose up -d` with `docker compose up -d --wait --wait-timeout 180`. On failure
(non-zero exit) run `docker compose ps` and `docker compose logs --tail=80` for the
unhealthy services before the step exits non-zero, so the build log shows why. Keep the
existing `docker image prune -f` only on success.

**Delete the offline path.** Remove `scripts/deploy-offline.sh`. Remove the stale
`scripts/deploy-offline.sh` reference line from
`docs/tasks/2026-08-21-localized-domain-routing.md` (its "production PWA image build
arguments" note — repoint to `docker-compose.yml`'s `pwa.build.args` / `.drone.yml`, which
is where those args now live).

**Document the real path.** Rewrite the `README.md` "CI/CD (Drone)" section to match the
current pipeline (build base → `docker compose up -d --wait` → prune) and state the deploy
trigger (push to `prd`) and the health gate. Describe reverting a commit on `prd` as a
**code rollback** that lets Drone redeploy the prior code; explicitly state that startup
migrations are forward database changes and are not undone by Git revert, so a migration
incident requires its reviewed down/recovery procedure and backup policy. Do not promise
an atomic application/database rollback this pipeline does not provide.

Add a short `scripts/AGENTS.md` noting: provisioning is `scripts/setup/` (host-shared, run
rarely by a human operator or an explicitly authorized agent); application deploy is
Drone-only on `prd`; there is no local/offline deploy script.

## 4. Scope

**In:**

- core-api: new `GET /api/v1/health` readiness route (controller + module wiring).
- `docker-compose.yml`: `healthcheck` for `api` and `pwa`.
- `apps/core-api/Dockerfile` / `apps/pwa/Dockerfile`: only if the healthcheck test needs a
  tool added (prefer not to).
- `.drone.yml`: `--wait` + failure diagnostics on the deploy step.
- Delete `scripts/deploy-offline.sh`; scrub its reference in
  `docs/tasks/2026-08-21-localized-domain-routing.md`.
- `README.md` "CI/CD (Drone)" rewrite; new `scripts/AGENTS.md`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| `scripts/setup/**` safety (eval, pre-confirm mutation, secrets, executable) | `2026-08-30-deploy-provision-safety-hardening.md` |
| Immutable image tags / release dirs / a Drone rollback step | Not added here; Git revert redeploys code only and database recovery remains migration-specific |
| Any agent-run deploy CLI, config file, `validate`/`status` verbs | Dropped in founder review — deploy is Drone-only; an agent deploys by landing code on `prd` |
| Telegram notification steps in `.drone.yml` | Already present but commented; enabling them is a secrets/ops task |
| `.drone.yml` `docker-cache` / DinD volume tuning | Unrelated to the health gate |

## 5. Decisions and blockers

None — this brief is decision-complete. `GET /api/v1/health` is specified above (readiness,
checks Postgres, `200`/`503`); the healthcheck test mechanism (Node one-liner vs curl) is
an implementation detail.

## 6. Verification bar

- Local stand-in for the runner: `docker compose up -d --wait --wait-timeout 180` on a
  healthy tree brings the stack up and `docker compose ps` shows `healthy` for `api` and
  `pwa`.
- Break the API deliberately (e.g. point `DB_HOST` at a bad value in a scratch `.env` —
  never the real one) and repeat: `docker compose up --wait` exits non-zero within the
  timeout, and the command that follows prints the `api` logs tail. Simulate the `.drone.yml`
  step (run its `commands:` locally) and confirm the step would fail.
- `GET /api/v1/health` returns `200` `{"status":"ok"}` with Postgres up, `503` with
  Postgres stopped. Reachable without auth.
- With `PORT` set to a non-4000 scratch value, the PWA listens and becomes healthy on that
  value and `docker compose config`/container labels show Traefik routing to the same port.
  The healthcheck command reads `process.env.PORT`; no host-side accidental interpolation
  appears in its rendered command.
- `rg -n "deploy-offline" .` returns nothing outside git history; `scripts/deploy-offline.sh`
  is gone; `docs/tasks/2026-08-21-localized-domain-routing.md` no longer points at it.
- `README.md` describes `--wait`, the `prd` trigger, code rollback by revert, and the
  database-migration caveat; `.drone.yml` still parses (`drone lint` if available, else a
  YAML parse).
- `docker compose -f docker-compose.yml config --quiet` passes with the new healthchecks.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `README.md` "CI/CD (Drone)"; new `scripts/AGENTS.md`; `apps/core-api/AGENTS.md` if it enumerates routes (add `GET /api/v1/health`) |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
