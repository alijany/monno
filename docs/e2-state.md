# E2 State — Instagram Suite: Engagement Agent + Post Planner

Living status file for AI agents continuing E2 work. Read this first, then the doc it
points you to for the task at hand. State files are per-epic: E1 (tour engine / website
extraction) is tracked in `docs/e1-state.md`.

E2 in one line: an Instagram-first suite for agencies — the engagement agent turns
comments/DMs into qualified leads (answers from tour-engine data, warms the conversation,
collects trip details, hands off where required), and the post planner schedules and
publishes tour content from the same structured data. Customer Engagement product, not
just a lead forwarder.

**Scope change (founder, 2026-07-17): no Telegram bot in the MVP.** E2-6 (Telegram
automation, was P1) is descoped; in its place the MVP gets post-planning tools and deeper
Instagram integration (proposed backlog items E2-9 planner P0 / E2-10 insights P1 —
pending sign-off into the MVP plan, specced in the engine doc). The conversation model
stays channel-agnostic so Telegram can return post-MVP.

**Read order for a new session:**
1. This file (current status, what's next).
2. `CLAUDE.md` (repo conventions — lint is the verification loop, not build/test).
3. `docs/engine/e2-engagement-agent.md` — the E2 architecture + E2-M0…M6 milestone plan
   this state file tracks, including the Meta-platform ground-truth section (API variant,
   messaging windows/tags, publishing limits, access levels — researched 2026-07-17).
4. `docs/product/mvp-plan-b2b-platform.md` — §E2 (requirements E2-1…E2-8), §E3 (lead
   entity + lifecycle, E2's direct consumer), §8 phase-0 gates, §12 open questions.
5. `docs/discovery/instagram-agent.md` — strategic rationale, risks, and the pricing/
   ownership debates (Persian discovery note with founder annotations).
6. `docs/e1-state.md` — what the tour engine already provides; the agent answers **only**
   from that data.

---

## Where we are

**Design done, build not started.** E1 wrapped for MVP on 2026-07-17 (only its validation
frontend remains — see `docs/e1-state.md`). The E2 design doc
(`docs/engine/e2-engagement-agent.md`) was written 2026-07-17 under the new
Instagram-first scope.

**Next: execute E2-M0 (Meta app audit + connection spike)** — audit the real Meta app
(access level, approved scopes, business-verification status; verify the founder's "API
in hand" claim instead of assuming), OAuth-connect one of our own pages, get live DM +
comment webhook events flowing through a tunnel, send an in-window echo reply, publish
one test image via the API. Gate: MVP-plan §12 spike checklist answered with evidence.

| Milestone | Status | What it is |
|---|---|---|
| E2-M0 | ⏳ next | Meta app audit + connection spike (OAuth, webhooks, test send/publish) |
| E2-M1 | — | Connector + conversation store (loss-free idempotent ingestion) |
| E2-M2 | — | Operator console v1, manual mode + policy kernel (send-path enforcement) |
| E2-M3 | — | Answer engine: HITL drafts, numeric-claim guard, qualification, handoff |
| E2-M4 | — | Lead seam to E3 (attribution chain + E3-5 counter) |
| E2-M5 | — | Post planner v1 (parallel-track; depends only on M0) |
| E2-M6 | — | Insights + planner analytics (P1) |

---

## What already exists to build on (from E1/boilerplate)

- **Tour data to answer from:** `src/tour/` — `TourEntity` + `TourVariantEntity`, read API
  at `/tours` with price ranges, per-variant capacity, explicit-unknown semantics. E2-2's
  "never guess price/capacity" maps directly onto nullable fields being null.
- **LLM plumbing:** `src/ai/ai.service.ts` — `completeStructured<T>()` (JSON-schema
  response format, validate-and-retry) + `AiUsageEntity` cost logging (add a new usage
  `type` for agent drafts, as `validation` did).
- **Channel model:** `src/agency/` — `AgencyChannelEntity` already has
  telegram/instagram/bot channel types with `optIn`+`consentAt`; E2 connectors attach to
  these rather than inventing a new consent model.
- **Queues:** BullMQ patterns from `src/crawler/`/`src/extraction/` (dedicated queue +
  processor per concern) — reuse for message ingestion and draft generation.
- **Operator UI shell:** dashboard layout, role-gated routes
  (`dashboard.constants.route-groups.tsx`), SWR helpers + `DataView` conventions for the
  operator console domain.
- **Not built anywhere yet:** Conversation/Message/Lead entities, usage metering (E3-5,
  the billing counter), any channel connector.

---

## Design constraints already decided (from the MVP plan — don't re-litigate)

- **Answers come only from structured tour data** (E2-2). No price/capacity may be
  guessed; missing data → contact/handoff path, never a number.
- **Phase 1 is human-in-the-loop** (E2-4): AI drafts, operator approves/edits/sends.
  Autonomous Instagram sending (E2-7) is P2 and gated on API-constraint findings.
- **Qualified lead = destination + date range + pax + budget + valid phone** (E2-3).
  Nothing counts as qualified without all five; this definition is also the billing meter.
- **Mandatory handoff triggers** (E2-5): visa, refunds, price negotiation, anger.
- ~~**Telegram is the first full-automation channel** (E2-6)~~ — **superseded 2026-07-17**:
  Telegram is out of the MVP entirely (see scope change above); Instagram is the only MVP
  channel, human-in-the-loop.
- **First testbed is our own pages** (phase-0 plan §8), with the previous human admin as
  baseline. Exit gate: ≥60% of conversations fully AI-handled, zero wrong-price
  incidents, X qualified leads/week.
- **Attribution from day one:** every lead E2 emits must carry a source tag into E3
  (E3-1); the qualified-lead counter (E3-5) runs even while service is free.

---

## Open questions carried in from the plan (§12)

- Instagram official-API constraints spike — the doc-level answers (24h window + Human
  Agent tag, one private reply per comment in 7 days, no cold outreach, rate limits,
  Standard-vs-Advanced access) are now researched and recorded in the engine doc §2;
  what remains is the **live verification, which is E2-M0**: audit our actual Meta app's
  access level/scopes (the founder's "API in hand" claim), and test whether comment
  webhooks work under Standard Access on role-holding accounts. Advanced Access (App
  Review + Business Verification, the Iran-risk item) gates third-party agency
  onboarding, not phase 0.
- Operator capacity (concurrent conversations per operator) — informs console UX, not a
  blocker.
- Free-quota threshold + overage pricing — business, post-phase-0 data.

---

## Updating this file

Same convention as `docs/e1-state.md`: keep this current as work lands — status, what's
next, and any gotcha that would cost a fresh agent time to rediscover. Terse; design
belongs in the (future) engine doc, backlog in the MVP plan. Once a milestone's gate is
closed and verified, collapse its evidence log down to decisions + file pointers + gotchas.
