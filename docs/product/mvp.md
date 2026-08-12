# MVP Plan — Instagram-First Agency Suite

Canonical scope and backlog (rewritten 2026-07-31; supersedes the archived
`docs/archive/mvp-plan-b2b-platform.md`). Backlog IDs (`E1-x`, `E2-x`, …) are stable
across the rewrite — state files and engine docs reference them. Strategy and invariants:
`docs/product/overview.md`. Living status: `docs/e1-state.md`, `docs/e2-state.md`.

## 1. Scope decision (founder, 2026-07-31): spearhead only

The MVP builds **one product**: an **Instagram suite for travel agencies** — a post
planner plus a human-in-the-loop engagement agent that turns comments/DMs into qualified
leads — powered by the tour engine (already built). Everything not on that critical path
is parked (§5): the page-ads business keeps running manually off-platform, billing is a
software usage counter plus manual invoices, and the B2C index stays a phase-2
architecture constraint only.

Rationale: the binding constraints are Meta's publish gate (an unpublished app receives
**no inbound webhooks**, discovered 2026-07-30) and team capacity — not missing features.
The fastest path to revenue *and* to unblocking all inbound work is the same artifact: a
**minimum reviewable product** that passes Meta App Review.

## 2. Critical path (the plan in one list)

1. **Business Verification — start now, runs in parallel.** Canadian entity, standard
   path. App Dashboard → Settings → Basic → Verification → Business portfolio →
   Security Center with company documents.
2. **Minimum reviewable product:**
   - ✅ **E2-M5 post planner v1** with real UI (connect account → compose → schedule →
     publish → permalink), built shaped as the review screencast — **built 2026-08-07**
     (`engine/e2-engagement-agent.md` §8.1). Open: one real publish end to end, which is
     a deployment step, not a build one.
   - ✅ **E7 public pages** on veravoy.com: privacy policy, data-deletion
     instructions/callback, terms, product landing, minimal agency dashboard shell
     (done 2026-08-04).
3. **Stage-1 App Review** (content-publish + basic scopes) → **app published** →
   production webhooks start flowing to our own accounts.
4. **E2-M1…M4** (connector/store, operator console + policy kernel, answer engine, lead
   seam) — scaffolded against fixtures before publish, verified live after.
5. **Stage-2 App Review**: messaging + comments permissions + **Human Agent** feature,
   with real captured flows as evidence.
6. **Phase-0 gates on our own pages**, then onboard 3–5 founding agencies.

## 3. Epics

Status legend: ✅ built · 🔨 active · 🅿 parked (§5).

### E1 — Tour engine ✅ (done for MVP)

Structured tour store + website extraction via hand-written, validated recipes. All
detail in `docs/e1-state.md` and `docs/engine/e1-extraction-engine.md`. Remaining item:
the **validation frontend** (surface `recipe.validation` in the dashboard). Parked
post-MVP: E1-2/E1-5 (Telegram inputs), E1-7 (IG ingestion), E1-8 (dedup — fingerprints
are stored from day one so it stays possible), M4 recipe generation, M5 auto-repair,
M6 browser engine.

### E2 — Instagram suite 🔨 (the MVP product)

Two pillars, one connector; architecture and milestones in
`docs/engine/e2-engagement-agent.md`, live status in `docs/e2-state.md`.

| # | Requirement | Priority | Gate / acceptance |
|---|---|---|---|
| E2-1 | Monitor comments + DMs of connected account; loss-free idempotent ingestion | P0 | No inbound message lost; unified operator queue |
| E2-2 | Replies only from structured tour data; numeric-claim guard in code | P0 | Missing price/capacity ⇒ contact/handoff path, never a number |
| E2-3 | Qualification flow: destination, dates, pax, budget, phone | P0 | Lead counts as qualified only with all five |
| E2-4 | HITL console: AI draft → operator approve/edit/send | P0 | ≤30s per message for the operator; no unapproved sends in MVP |
| E2-5 | Mandatory handoff triggers (visa, refunds, negotiation, anger) | P0 | Auto-detect, stop, notify operator |
| E2-9 | ✅ **v1 built 2026-08-07** — Post planner: Jalali calendar, scheduled publish of free-form posts, media→tour mapping recorded (tour picker deferred) | P0 | A planned post publishes on schedule ⏳ *code done, one real publish still to run*; tier-1 comment resolution needs M1 |
| E2-10 | Publishing insights + leads-per-post | P1 | Real metrics for ≥10 published posts |
| E2-6 | ~~Telegram automation~~ | 🅿 | Descoped 2026-07-17; conversation model stays channel-agnostic |
| E2-7 | Autonomous Instagram sending | 🅿 | Post-MVP, gated on HITL stability |
| E2-8 | Per-agency tone presets | 🅿 | Only if phase-0 edit-rate data argues for it |

### E3 — Leads (minimal seam) 🔨

| # | Requirement | Priority | Gate / acceptance |
|---|---|---|---|
| E3-1 | Lead entity with full source chain (message→conversation→media→tour→agency) | P0 | Attribution from day one |
| E3-2 | Lead delivery: visible in panel + notification | P0 | ≤5 min after qualification |
| E3-3 | Lead statuses: sent / answered / converted / burned / disputed | P0 | Agency can update status; response rate computable |
| E3-5 | Qualified-lead counter per agency (the billing meter) | P0 | Counts even while service is free |
| E3-4 | Dispute mechanism with operator arbitration | 🅿 | Needed before paid billing, not before phase 0 |

### E4 — Agency panel (minimal) 🔨

| # | Requirement | Priority |
|---|---|---|
| E4-1 | Agency signup/login, profile, Instagram connect (OAuth) | P0 |
| E4-8 | ✅ Website channel in onboarding: optional site URL + explicit crawl consent, recorded as the agency's `website` channel (done 2026-08-06) | P0 |
| E4-9 | ✅ Admin agency review & activation: pending queue, Tier-0 evidence + note, activate/suspend with a recorded reason (done 2026-08-06) | P0 |
| E4-4 | ✅ **"تورهای من" done 2026-08-10** — agency-scoped `/tours/me`: crawled + hand-entered tours in one list; capacity flip at tour and hotel-option level on both kinds; manual entry/edit incl. hotel options and photos (E1-6). **The channel decides who owns a tour's content; capacity is always the agency's** | P0 |
| E4-5 | Simple report: leads received, source, status | P0 |
| E4-2/3/6/7 | Service catalog, managed-service form, cross-sells, wallet | 🅿 — services are sold manually at MVP scale |

**E4-8/E4-9 close the seam between E4 and E1** (added 2026-08-05, specced in
`docs/engine/e4-agency-shell.md` §2.4/§2.5). E4-1 never asks for a website, and activation —
the gate on public listing — exists only as an admin REST call, so a self-registered
agency cannot reach the crawler at all. A website stays **optional**: the Instagram half
of the product works without one, and the fallback for an agency with no crawlable site
is manual tour entry (E1-6), **not** building them a site — E9/E7-3 stay parked (§5).
E4-9 gates onboarding real founding agencies; neither item blocks E2-M5. **The full chain
Agency → website channel → CrawlTarget now connects end to end** (2026-08-06): the crawler
dashboard attaches a target to a self-registered agency's channel, reading the consent the
agency granted rather than manufacturing it.

**E4-4 landed 2026-08-09** (`e4-agency-shell.md` §2.7), closing the last loop the agency
could see but not open: the website card reported a tour count and nothing else. One
agency-scoped door (`/tours/me`) plus one screen — the store, sink, manual entry (E1-6) and
capacity flip already existed from E1. Two consequences beyond the screen. **A crawl no
longer reverts an agency's capacity confirmation** — `tour.sink.ts` overwrote
`capacityStatus` on every run and `mahbantour.recipe.json` extracts it, so E4-4's own gate
would have failed silently; a confirmed capacity now belongs to the agency permanently.
And **the planner's tour picker is unblocked** — it was deferred for exactly this endpoint
(`e2-engagement-agent.md` §8.1, deferred item 1). **E1-6 is delivered by the same slice.**
**Photos followed the same day**: a hand-entered tour can carry up to six of them, uploaded
to our own storage on their own endpoints, so a manual tour now looks the same as a crawled
one in the public listing. One deployment consequence to check before launch — `S3_DOMAIN`
must be a publicly reachable base, since the visitor's browser is what loads them.

**The model was corrected on 2026-08-10** (founder) and the code and docs now follow it:
there are not two kinds of tour with an exception, there are **two owners**. A tour's
channel decides who owns its *content* — fields, hotel options, photos; **capacity is the
agency's on every tour of theirs**, at tour and at hotel-option level. That closed two live
defects (a crawl reverted an agency's per-option «پر شد»; editing hotel options deleted and
recreated them, wiping ids and capacity) and let the agency form take hotel options.
Remaining from the same conversation and written up as its own brief:
`docs/tasks/tour-image-mirroring.md` — crawled photos must live in our storage too,
re-fetched only when their address or hash changes. It blocks the planner's tour picker.

**E4-8 landed 2026-08-06** (`e4-agency-shell.md` §2.4) — built before E4-9 because E4-9's
review queue has nothing in it until E4-8 fills it. Crawl consent is a separate act from
supplying a URL, and lives behind its own endpoint so an identity edit can't change it.
**E4-9 landed the same day** (§11): a pending-first review queue, and activation that
cannot happen without a recorded reason. Tier-0 evidence is stored against the website
channel and never gates activation — an agency with no website activates normally, which
is what keeps §9.2's decoupling real. **Founding-agency onboarding is unblocked.** The one
piece of the E4↔E1 seam still open is attaching a crawl target from the crawler dashboard,
which the API already supports.

### E7 — Public site & review prerequisites 🔨

Architecture and decisions of record: `docs/engine/e7-public-site.md`.

veravoy.com is **one site with two faces** (definition refined 2026-08-04). The **B2C
face is a read-only tour listing**: live tours from the tour engine's read API
(Persian/Toman; explicit-unknown semantics honored — a missing price renders as
"contact agency", never a guess), each tour linking to the owning agency's
contact/Instagram. It makes the landing a real product with real content instead of a
brochure, and demonstrates on the public side the exact value the B2B side sells
("your tours, listed and current, sending demand to you"). No search, compare, or
ranking — that is E8 and stays parked; this listing is only its seed. The **B2B face
is the agency pitch**: what the suite does (planner + engagement agent + leads), why
it's safe (official API only), demo-request CTA, and panel login. **The two faces live
on separate pages** (`/` and `/for-agencies`, founder 2026-08-04) — one page selling to
both audiences weakened each. Constraint: public
display of an agency's tours must be covered by that agency's recorded opt-in —
trivially true for phase-0 own pages; recheck consent wording at agency onboarding.

| # | Requirement | Priority |
|---|---|---|
| E7-5 | Privacy policy, data-deletion instructions/callback, terms on veravoy.com — hard App Review prerequisites, none exist today | P0 |
| E7-1 | Public landing: B2C read-only tour listing (from tour read API) + product pitch; doubles as the app's public face for review | P0 |
| E7-2 | Agency landing `/for-agencies` → panel login (own page since 2026-08-04, not a section of `/`) | P0 |
| E7-3/4 | Site-order landing, index placeholder shell | 🅿 — E7-1's listing supersedes the placeholder-shell idea |

## 4. Phases and gates

| Phase | Content | Exit gate |
|---|---|---|
| **0a — publish gate (now)** | Business Verification; minimum reviewable product (E2-M5 + E7 pages + E4 shell); stage-1 submission | **App published**; planner publishing on schedule on our own pages |
| **0b — agent validation** | E2-M1…M4 live on our own pages (baseline: the previous human admin); stage-2 submission | ≥60% of conversations fully AI-handled (draft approved unedited); **zero** wrong-price incidents; qualified leads/week counted; Human Agent approved |
| **1 — founding agencies** | Onboard 3–5 agencies on the suite; meter running; manual invoicing | ≥80% monthly renewal; enough meter data to set final pricing |
| **2 — parked** | Everything in §5 | — |

Presales conversations with known agencies run in parallel from phase 0a — the gate for
starting paid onboarding is ≥2 paid commitments or formal pilots.

## 5. Parked (post-MVP — the explicit non-goals)

Ads digitization (E5 — the ads business continues manually and keeps earning; its leads
can be tagged into E3 by hand), billing beyond the meter (E6 — plans, invoices,
notifications), lead disputes (E3-4), Telegram anything (E1-2/E1-5/E2-6), dedup (E1-8),
B2C index (E8 — schema decisions already protect it), site builder/widget (E9),
site-order landing (E7-3), online booking/payments, sales commission, full CRM, mobile
app. Requests outside this list go to the parking lot, not the sprint.

## 6. Success metrics

- **Phase 0b:** share of conversations handled without human edits (target ≥60%,
  stretch 80%); zero wrong-price incidents; median first-response ≤5 min; qualified
  leads/week (record the human-admin baseline for comparison).
- **Phase 1:** ≥10 qualified leads per agency per week; agency responds to leads ≤2h;
  ≥80% monthly renewal; dispute rate ≤10% (once disputes exist).

## 7. Risks

| Risk | Severity | Response |
|---|---|---|
| Meta publish gate: review rejection or slow Business Verification stalls all inbound work | High | Staged review (§2); BV started immediately; planner + public pages are useful product regardless |
| Agency account risk (restriction/ban) | High | Official API only; policy kernel enforces window/tag/rate rules in code; transparency with agencies |
| Agent states wrong info in the agency's name | High | E2-2 numeric-claim guard in code, mandatory handoffs, full conversation logs |
| Lead-ownership disputes ("they were my followers anyway") | Medium | Written qualified-lead definition agreed **before** first contract; billing meter transparent from day one |
| Services-company trap / scope creep | Medium | Invariants 2 & 8; §5 parking lot |

## 8. Open questions (live only)

| Question | Owner | Blocker? |
|---|---|---|
| Publish mechanics under the Instagram-Login dashboard (does one approved permission flip the app to published?) | Tech — confirm at stage-1 submission | For stage-1 timing |
| Do `comments` webhooks deliver at our access level once published? | Tech — testable only post-publish | For E2-M1 comment surface |
| Can Meta's media fetcher reach our self-hosted RustFS, or do publish assets need external storage? | **Deployment** — reassigned 2026-08-07 (founder): S3 URLs and Meta access are production-environment concerns. M5 ships the path plus a typed `media_unreachable` failure; swapping to a reachable bucket is configuration | For the stage-1 screencast |
| Written qualified-lead definition agreed with agencies | Business — presales meetings | For paid billing |
| Free-quota threshold + overage pricing | Product — after phase-0b meter data | No |
| Operator capacity (concurrent conversations per operator) | Ops — observable in phase 0b | No |

## 9. Data entities (MVP build surface)

Existing from E1: `Agency`, `AgencyChannel` (opt-in/consent), `CrawlTarget`,
`ExtractionRecipe`, `SiteSample`, `Tour`, `TourVariant`, `AiUsage`.
New for E2/E3: `InstagramAccount` ✅ (encrypted token), `ScheduledPost` ✅,
`PublishedMedia` ✅ (all three built), `Conversation`, `Message`, `AgentDraft`, `Lead`
(+ usage-meter rows).
Parked with their epics: `AdOrder`, `Page`, `ServicePlan`, `Invoice`, `DisputeCase`.
