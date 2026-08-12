# Docs — start here

Entry point for any agent or human joining the project. The product: an Instagram-first
B2B suite for Iranian travel agencies on top of a structured tour engine — see
`product/overview.md` for the strategy, `product/mvp.md` for current scope.

## Current focus (dev)

**Phase 0a — minimum reviewable product** (`product/mvp.md` §2/§4). Three build threads,
all P0, in this order (founder sequencing, 2026-08-04):

1. **E7 public pages** — privacy policy, data-deletion callback, terms, and the public
   landings: **B2C `/` = traveler page + tour listing** (tour read API), **B2B
   `/for-agencies` = agency pitch + panel login** — separate pages (2026-08-04,
   `engine/e7-public-site.md` §1). ✅ **Done** — remaining before review: real tour
   data, real contact addresses, legal review of the drafted documents.
2. **E4-1 agency shell** — signup/login, profile, Instagram connect (OAuth). This is
   the planner's infrastructure: the planner is a screen inside a logged-in agency
   dashboard with a connected account — build the front door before the room.
   ✅ **First slice done 2026-08-04** (`engine/e4-agency-shell.md`): agency ownership and
   `/agencies/me`, a persisted encrypted Instagram connection, and the dashboard home.
   ✅ **E4-8 website channel done 2026-08-06** (`engine/e4-agency-shell.md` §2.4): signup
   asks for an optional site URL with crawl consent as its own act, `/dashboard/website`
   manages it afterwards, and `PUT /agencies/me` can no longer change consent as a side
   effect. No new columns — it reuses `AgencyChannelEntity`, so E1 linkage is a `PATCH`.
   ✅ **E4-9 admin review & activation done 2026-08-06** (`engine/e4-agency-shell.md`
   §2.5): a pending queue at
   `/dashboard/agencies` showing each agency's website + Instagram + licence readiness,
   and activate/suspend that **requires** a reason and records who decided and when.
   Tier-0 is recorded as evidence against the website channel and is never a gate — an
   agency with no site activates normally. **Founding-agency onboarding is unblocked.**
   ✅ **E1 seam closed 2026-08-06** (§2.4): the crawler's "add target" wizard attaches a
   target to a self-registered agency's existing website channel — reading their consent,
   never creating it — and the agency sees last-crawl time and tour count on their own
   website page. Deferred: Tier-1 scorecard, agency-facing Tier-0 feedback.
   ✅ **E4-4 «تورهای من» done 2026-08-09** (`engine/e4-agency-shell.md` §2.7): an
   agency-scoped `/tours/me` and one screen where an agency sees what the crawler read
   from their site, marks a tour «پر شد», and enters tours that aren't on their site at
   all (E1-6). Crawled rows stay read-only apart from capacity — the crawl owns them. It
   also fixed a live bug: the sink overwrote `capacityStatus` on every run, so the flip
   would have been silently reverted. **The planner's tour picker is unblocked by this.**
   Photos on hand-entered tours followed the same day (up to six, own endpoints, our own
   object store) — with one thing for the deployment track to confirm: `S3_DOMAIN` must be
   publicly reachable, since a visitor's browser is what loads them.
   ✅ **Model corrected 2026-08-10**: there are **two owners**, not two kinds of tour. The
   channel decides who owns a tour's *content* (fields, hotel options, photos); **capacity
   is always the agency's**, at tour and hotel-option level. Shipped with it: the per-option
   flip and its sink guard, hotel options in the agency form, and merge-by-`variantKey` so
   editing options no longer wipes their ids and capacity.
   ⏭ **Next here:** `tasks/tour-image-mirroring.md` — crawled photos into our own storage,
   re-fetched only when address or hash changes. It blocks the planner's tour picker.
   Deferred within E4-1: token refresh job, deauthorize/data-deletion callbacks, team
   members, E4-5.
3. **E2-M5 post planner v1** — calendar → compose → schedule → publish → permalink.
   ✅ **First slice done 2026-08-07** (`engine/e2-engagement-agent.md` §8.1): compose an
   image + caption, pick a slot on a Jalali calendar in Tehran time, and the post
   publishes itself on the agency's own connected account with the permalink read back
   into the panel. The schedule lives in Postgres rather than as Bull delayed jobs, and
   the claim on a due post is an atomic conditional UPDATE — this API variant **cannot
   delete media**, so publishing exactly once is a correctness requirement, not an
   optimisation. The unaudited M0 spike publish route is deleted.
   Deferred: tour picker + compose-from-tour (needs an agency-scoped tour endpoint),
   AI caption drafting (needs M3's numeric guard), carousel/reel/story, insights.
   ⏳ **Still open:** one real publish end to end — a deployment step (asset URLs Meta
   can fetch, an account we accept permanent posts on), not a build one.

Together these form the screencast submitted for Meta's stage-1 App Review, which
publishes the app and unblocks all inbound work — E2-M1…M4 are hard-blocked until then
(see `e2-state.md`, "Where we are").

**Founder-owned, non-dev tracks.** These run in parallel and are **not** engineering
tasks — don't pick them up as dev work, don't block dev work on them, and don't change
product code to work around them:

- **Business Verification** — Canadian company documents through Meta Business Manager.
- **Reviewer test credentials / SMS delivery** — panel auth is SMS-OTP, so getting a
  working login to Meta's reviewer is an operational question, not a feature. In
  particular: **do not build an auth bypass for it.**
- **Deployment, hosting and provider migrations** generally.

Engine docs describe product requirements and implementation. If a task appears to need
one of the above, note it and keep building the product around it.

## Read order for a new session

1. **The state file for the epic you're working on** — `e1-state.md` (tour engine,
   wrapped for MVP) or `e2-state.md` (Instagram suite, active). These are always
   current: status, next step, gotchas. Read them before anything else.
2. **`/AGENTS.md`** — repo conventions. Key one: `pnpm --filter <app> lint` is the
   verification loop (tests are unstable; no need to run build).
3. **`product/mvp.md`** — what's in scope, the backlog IDs (E1-x, E2-x…), phases and
   gates. If a task isn't on its critical path, question it.
4. **The engine doc for your task** (see map below) — architecture and design decisions
   of record. Don't re-derive or re-litigate what's written there.

## Doc map — which file owns what

| Path | Owns | Language |
|---|---|---|
| `product/overview.md` | Vision, strategy, invariants, glossary | EN |
| `product/mvp.md` | **Scope + backlog** (single source of truth), phases, risks, open questions | EN |
| `e1-state.md` / `e2-state.md` | Living status per epic: what's done, what's next, gotchas | EN |
| `engine/e1-extraction-engine.md` | Website-extraction architecture (recipe DSL, executor, validation) | EN |
| `engine/e2-engagement-agent.md` | Instagram suite architecture (connector, policy kernel, planner incl. §8.1 post-planner build record, console) + Meta platform ground truth | EN |
| `engine/e4-agency-shell.md` | Agency panel shell: agency ownership, Instagram connection (OAuth + token storage), dashboard front door, App Review login path | EN |
| `engine/e7-public-site.md` | Public site architecture: the two landings (`/`, `/for-agencies`), B2C tour listing + public read API, compliance pages | EN |
| `engine/tour-variants-and-pricing.md` | Tour/variant (SKU) data-model design record | EN |
| `tasks/` | Hand-off briefs for agreed-but-unstarted work: what, why, the decided design, and a prompt to run it | EN |
| `crawler/` | Generic crawler infrastructure that ships with the boilerplate (E1 builds on it) | EN |
| `discovery/agency-site-standards.md` | Acceptance bar for agency websites entering extraction | EN |
| `discovery/agency-web-presence-opportunity.md` | Parked product observation (agency web presence) | EN |
| `archive/` | Superseded Persian originals + discovery/history notes. **Provenance only — never plan work from these.** | FA |

## Conventions for maintaining these docs

- **State files are updated as work lands** — flip milestones, move "next" forward,
  append gotchas that would cost a fresh agent time. Terse. Once a milestone's gate is
  closed, collapse its evidence log to decisions + file pointers + gotchas.
- **Each fact has one home**: status → state file; design → engine doc; scope/backlog →
  `product/mvp.md`; strategy → `product/overview.md`. Cross-reference instead of
  duplicating.
- **Backlog IDs are stable.** Never renumber E1-x/E2-x items; descope by marking parked
  (🅿) in `product/mvp.md`.
- **Canonical docs are English.** Persian appears only in `archive/` and in
  product/UI strings.
- **Superseding a doc**: move it to `archive/` with a banner naming its successor
  (`git mv`, keep the filename), and fix all references — `grep -r` the old path.
