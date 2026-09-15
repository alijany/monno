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

Rationale: build a minimum useful agency product with demonstrable Meta API use.
Current live blockers are recorded in `docs/e2-state.md`; the earlier publication-only
explanation is superseded by the 2026-09-05 subscription evidence.

## 2. Critical path (approved revision, 2026-09-07)

The next increment prepares **four permissions**: `instagram_business_basic`,
`instagram_business_content_publish`, `instagram_business_manage_comments`, and
`instagram_business_manage_messages`. It adds a useful manual operating surface before
AI drafts and lead qualification. It is approved work, not a completed milestone.

1. Use the resolved connector evidence and decisions from the engine’s 2026-09-15
   findings: subscription read-back and DM/echo/comment webhook behavior are live-proven;
   unverifiable pre-launch connections reconnect instead of receiving compatibility
   handling. Operational deletion handling and comment-review wording remain later review
   gates. Documented comment update is hide/unhide; text editing is not part of the
   approved first surface.
2. Make connection capability health truthful and per-account comment/message webhook
   subscriptions recoverable. Align OAuth to the four-permission target.
3. Prove the existing scheduled photo publication from a reachable deployment; prepare
   basic/publishing evidence independently of the later inbox work.
4. Add agency comment management for planner-published posts: list, public reply,
   confirmed deletion, and visible results for existing keyword private replies.
   Comment editing is not approved without a confirmed supported API contract.
5. Add text DM ingestion/history and manual response with the standard response-window
   guard. Use one Inbox product surface with Comments and Direct messages. Preserve
   source relationships for later tour assistance and leads.
6. Prepare real per-permission reviewer journeys and evidence. Founder-owned deployment,
   reviewer access, Business Verification and submission run alongside the product work.
7. Continue AI drafts/qualification/handoff and attribution (remaining M2/M3/M4), then
   validate phase-0 outcomes. Insights (E2-10) and Human Agent are separate later review
   increments, not prerequisites for the manual inbox's standard-window replies.

The detailed UX/API decisions live in `engine/e2-engagement-agent.md` §2026-09 review
increment; `tasks/README.md` alone owns execution order and dependencies. Existing public
privacy, terms and deletion pages must be checked against actual new data handling;
their presence is not proof that a deletion callback or workflow is implemented.

## 3. Epics

Status legend: ✅ built · 🔨 active · 🅿 parked (§5).

### E1 — Tour engine ✅ (MVP core done; observability hardening queued)

Structured tour store + website extraction via hand-written, validated recipes, including
the validation frontend. All detail lives in `docs/e1-state.md` and
`docs/engine/e1-extraction-engine.md`. Parked post-MVP: E1-2/E1-5 (Telegram inputs), E1-7
(IG ingestion), E1-8 (dedup — fingerprints are stored from day one so it stays possible),
M4 recipe generation, M5 auto-repair, and M6 browser engine. **E1-13** is an approved
operational hardening slice for the first agency cohort: an agency-first crawl health/run
monitor followed by a changes-only per-tour crawl timeline. It does not revive system
resource monitoring or M5 auto-repair; the task queue owns its execution order.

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
| E4-1 | ✅ Agency signup/login, profile, persisted Instagram connection (OAuth), dashboard shell | P0 |
| E4-8 | ✅ Website channel in onboarding: optional site URL + explicit crawl consent, recorded as the agency's `website` channel (done 2026-08-06) | P0 |
| E4-9 | ✅ Admin agency review & activation: pending queue, Tier-0 evidence + note, activate/suspend with a recorded reason (done 2026-08-06) | P0 |
| E4-4 | ✅ **"تورهای من" done 2026-08-10; operations UX expanded 2026-08-15** — agency-scoped `/tours/me`: searchable active/attention/capacity/closed views; crawled + hand-entered tours in one list; capacity flip at tour and hotel-option level on both kinds; manual entry/edit/duplicate incl. unified hotel options, flight fields, review and photos (E1-6). **The channel decides who owns a tour's content; capacity is always the agency's. Crawled content is corrected on the agency website, never overwritten here.** | P0 |
| E4-5 | Simple report: leads received, source, status | P0 |
| E4-2/3/6/7 | Service catalog, managed-service form, cross-sells, wallet | 🅿 — services are sold manually at MVP scale |

The E4↔E1 seam is complete, and since 2026-08-17 it is a single action: an operator who
has just approved an agency's address supplies the extraction recipe in the same review,
and one "Set up crawling" creates the target, the channel link, the active recipe, and an
enabled six-hour schedule. Consent stays the agency's own act, approval stays a separate
decision from activating the agency, and the crawler screen is where configured crawls are
operated rather than a second onboarding route. A website remains optional; manual tour
entry is the fallback, not a site-builder project.

The durable ownership rule is: the channel owns tour content (fields, hotel options,
photos), while the agency owns capacity at tour and option level. Crawled photos are
mirrored into our object store, so the planner tour picker is unblocked end to end.
Implementation detail and deferrals belong in `engine/e4-agency-shell.md` §2.7.

### E7 — Public site & review prerequisites 🔨

Architecture and decisions of record: `docs/engine/e7-public-site.md`.

veravoy.com has two separate faces: `/` is the B2C searchable, read-only tour directory
and `/for-agencies` is the B2B pitch plus panel login. `/about` explains the directory to
travelers without delaying search. Destination/departure filtering is in scope; missing
tour facts stay explicit, while comparison and ranking remain in the parked E8 index.
Public display also requires an active agency and the recorded website/channel consent
contract.

**Organic search is in scope from 2026-08-20 (founder).** Google is the only target
engine. This does not move SEO onto the phase-0a publish critical path; it is public-site
quality work that runs alongside it, and it does not license speculative destination,
date, or agency landing pages (those stay with the parked E8 index). Procedure and a
deterministic current-state inventory: the `/seo` skill and
`node .claude/skills/seo/scripts/inspect-seo.mjs`.

| # | Requirement | Priority |
|---|---|---|
| E7-5 | ✅ Privacy policy, data-deletion instructions/callback, and terms; contact replacement remains operational | P0 |
| E7-1 | ✅ Searchable B2C directory at `/`, traveler `/about`, and read-only tour detail from the public API | P0 |
| E7-2 | ✅ Agency landing `/for-agencies` → panel login | P0 |
| E7-6 | ✅ Agency demo/contact form and the panel's support request → one persisted admin inquiry queue with reversible follow-up states | P0 |
| E7-7 | Search-facing correctness. ✅ `robots.ts`, live `sitemap.ts`, tour-detail metadata, `noindex, nofollow` on `/login` and `/dashboard/**`, self-canonical + reciprocal `fa`/`en` alternates on every indexable route. Remaining: JSON-LD limited to verifiable facts | P1 |
| E7-8 | ✅ Initial-HTML discoverability for `/tours/[id]`: server-rendered detail page, true localized 404 for removed/departed tours, single content-locale canonical | P1 |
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
Public acquisition: `AgencyInquiry` ✅ (demo/contact request + admin follow-up state).
New for E2/E3: `InstagramAccount` ✅ (encrypted token), `ScheduledPost` ✅,
`PublishedMedia` ✅ (all three built), `Conversation`, `Message`, `AgentDraft`, `Lead`
(+ usage-meter rows).
Parked with their epics: `AdOrder`, `Page`, `ServicePlan`, `Invoice`, `DisputeCase`.
