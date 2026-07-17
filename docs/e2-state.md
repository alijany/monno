# E2 State — Smart Engagement Agent (Instagram/Telegram)

Living status file for AI agents continuing E2 work. Read this first, then the doc it
points you to for the task at hand. State files are per-epic: E1 (tour engine / website
extraction) is tracked in `docs/e1-state.md`.

E2 in one line: turn an agency's comments/DMs into qualified leads — the agent answers
from tour-engine data, warms the conversation, collects trip details, and hands off to a
human where required. It is a Customer Engagement product, not just a lead forwarder.

**Read order for a new session:**
1. This file (current status, what's next).
2. `CLAUDE.md` (repo conventions — lint is the verification loop, not build/test).
3. `docs/product/mvp-plan-b2b-platform.md` — §E2 (requirements E2-1…E2-8), §E3 (lead
   entity + lifecycle, E2's direct consumer), §8 phase-0 gates, §12 open questions.
4. `docs/discovery/instagram-agent.md` — strategic rationale, risks, and the pricing/
   ownership debates (Persian discovery note with founder annotations).
5. `docs/e1-state.md` — what the tour engine already provides; the agent answers **only**
   from that data.

---

## Where we are

**Not started.** E1 wrapped for MVP on 2026-07-17 (M4/M5/M6 descoped; only the validation
frontend remains there — see `docs/e1-state.md`).

There is no E2 design doc yet. **First milestone: write `docs/engine/e2-engagement-agent.md`**
(the equivalent of `docs/engine/e1-extraction-engine.md`) — architecture + milestone plan
covering: channel connectors (Telegram first, Instagram via official API), conversation/
message model, the answer engine (structured-data-only), the qualification flow, handoff
rules, the operator (human-in-the-loop) console, and the seam to E3's Lead entity.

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
- **Telegram is the first full-automation channel** (E2-6) — official, open API.
- **First testbed is our own pages** (phase-0 plan §8), with the previous human admin as
  baseline. Exit gate: ≥60% of conversations fully AI-handled, zero wrong-price
  incidents, X qualified leads/week.
- **Attribution from day one:** every lead E2 emits must carry a source tag into E3
  (E3-1); the qualified-lead counter (E3-5) runs even while service is free.

---

## Open questions carried in from the plan (§12)

- Instagram official-API constraints spike (business account requirements, messaging
  permissions/app review, 24-hour window + Human Agent tag, private-reply limits, no cold
  outreach, rate limits) — **blocker for E2-7 only**, not for phase-0/operator-console
  work. Founder note in the discovery doc claims official API access is in hand and ban
  risk is low — verify during the spike rather than assuming.
- Operator capacity (concurrent conversations per operator) — informs console UX, not a
  blocker.
- Free-quota threshold + overage pricing — business, post-phase-0 data.

---

## Updating this file

Same convention as `docs/e1-state.md`: keep this current as work lands — status, what's
next, and any gotcha that would cost a fresh agent time to rediscover. Terse; design
belongs in the (future) engine doc, backlog in the MVP plan. Once a milestone's gate is
closed and verified, collapse its evidence log down to decisions + file pointers + gotchas.
