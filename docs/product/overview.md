# Product Overview — Veravoy

Canonical strategy document (English rewrite 2026-07-31; the annotated Persian originals
live in `docs/archive/`). Scope and backlog live in `docs/product/mvp.md`; this file is
the *why* that should survive every scope change.

**Company context:** the legal entity and operation are in **Canada**; the market served
is the **Iranian tour market** (Persian content, Iranian agencies, mostly-Toman prices).
Domain: `veravoy.com`. Assets in hand: our own Instagram travel pages (200k+ followers —
testbed and traffic channel), a network of agencies we've sold ads/leads to before, and a
previously validated manual ads-and-leads operation.

## 1. The project in one paragraph

Long-term, we are building the **neutral price reference for tours** — the site an
Iranian traveler checks before buying, the way Torob is checked before buying goods
("am I overpaying?" is the question, not "where do I buy?"). Short-term we start from the
supply side: **AI services that capture and manage demand for travel agencies**, sold
B2B. The shared technical core of everything is the **tour engine** — a system that
extracts an agency's tours from its existing channels (website today; Instagram,
Telegram later), structures them with LLMs, and keeps price/capacity fresh. B2B services
earn revenue from day one and, as a side effect, build the structured, fresh supply the
future consumer index needs.

## 2. Lessons already paid for (don't relearn)

Third pivot of a two-year path. What the previous rounds proved:

- **Agencies don't want tools; they want outcomes.** No marketing skills or staff;
  they want full outsourcing with visible results ("more sales"), not dashboards.
- **Commission models leak.** Untrackable offline transactions → permanent disputes and
  bypasses. Revenue must come from services and qualified leads, never sales commission.
- **Big scope burns the team.** Every prior failure traces to it. Ship behind small
  validation gates; minimal P0.
- **The recurring free signal: unanswered comments/DMs.** Three separate times, unmanaged
  inbound demand appeared as the pain (a full-time human admin converting comments to
  leads; a flawed Telegram bot that got real use). This is the spearhead's origin.

## 3. Problem and opportunity

- **Traveler side:** opaque market; "fake price" tactics (low teaser price to force a
  phone call, fake capacity, hidden conditions) are the norm. Users spend hours across
  dozens of pages to calibrate a fair price.
- **Agency side:** supply is offline and unstructured (freeform posts); high inbound
  volume goes unanswered; no attribution, no digital capability.
- **Both are solved by the same infrastructure:** structured fresh tour data + an AI
  agent that answers, warms, and qualifies demand. This opportunity is specific to
  offline-supply markets — there is no international incumbent to copy or compete with.

## 4. Strategy: supply-first flywheel

A consumer index has a chicken-and-egg problem (no fresh supply → worthless traffic; no
traffic → no reason to update). Our loop breaks it:

1. B2B services ship first and earn independently.
2. The services only work with **fresh structured data** — a stale price or "we have
   seats" on a full tour burns the *agency's own* lead. Keeping data fresh flips from a
   favor into self-interest. **This is the load-bearing loop of the whole strategy.**
3. When a few agencies in one destination have fresh supply, the B2C index launches as a
   second product and inherits it.
4. Trust signals the index needs (response rate, conversion, price-mismatch reports) are
   produced automatically because conversations flow through our system.

Product formula: **low-tech for the agency** (no process change), **high-touch in
operations** (team + AI), **a behavior on the B2C side** (reference, not marketplace).

**Current learning phase (2026-10-01):** agency employees operate the lead workspace.
The immediate test is how they select and handle leads and which data they use, before
qualification is standardized or automated. Instagram is the first connected source;
other sources are recorded manually. Scope and the deferred qualified-lead meter are
owned by `mvp.md` §2. The long-term managed-service strategy does not imply that our team
handles these agencies' conversations in this phase.

## 5. Invariants (assume fixed unless explicitly revisited)

1. **Trust underlies everything.** Any feature that risks user or agency trust is
   rejected regardless of short-term revenue.
2. **One schema, one engine.** Personalization only at template/content level; no
   structural customization per agency (the services-company trap).
3. **Data only with opt-in.** No covert scraping — legal safety, and the agency's
   incentive to keep data fresh depends on participation.
4. **The agent never guesses.** Replies come only from structured tour data; anything
   outside it (visa, refunds, negotiation, anger) hands off to a human. A wrong price or
   capacity claim is the product's most serious failure.
5. **Human-in-the-loop before automation.** MVP Instagram sending is operator-approved.
   (The old "full automation first on Telegram" clause is superseded — Telegram is out of
   the MVP entirely, 2026-07-17.)
6. **The index is free and neutral; revenue is from services.** No commission, no
   pay-per-click. Being indexed is never paid — paying customers win by having fresher,
   more complete data, not by placement.
7. **The traditional user path stays open.** Direct phone contact is never blocked; we
   are the reference filter, not a forced gateway.
8. **Gate before build.** No heavy development before its validation gate passes
   (extraction accuracy, presales commitment, review approval).

## 6. Glossary

- **Tour engine** — shared core: ingestion → LLM extraction → structured tour store →
  freshness/capacity. Built (see `docs/e1-state.md`).
- **Lead** — an agency-selected matter worth following up, created manually or from a
  conversation; one person/conversation may produce more than one independent matter.
- **Qualified lead** — definition to be learned with agencies during the 2026-10 phase.
  The former destination/date/pax/budget/phone rule and its billing counter are deferred;
  a recorded lead is not automatically qualified or billable. See `mvp.md` §2.
- **Engagement agent** — the AI service on an agency's Instagram comments/DMs: answers
  from tour data, supports the conversation and hands off when required. Automated
  qualification and its information requirements are future scope informed by lead learning.
- **Post planner** — schedules and publishes tour content from structured data via the
  official API; published posts carry a media→tour mapping that grounds the agent.
- **Index** — the phase-2 B2C face: tour price comparison with three indicators (price,
  agency trust, freshness) and explicit "unknown" labels for missing data.
- **Concierge** — phase-2 second user path: we qualify the traveler and pass the lead.
- **Fake price** — the market's teaser-price / fake-capacity / hidden-conditions tactic
  family; the behavior the index exists to kill.
- **Managed service** — full outsourcing with a dedicated account manager; internally
  manual at MVP scale.
- **Founding agencies** — the first 3–5 agencies with special terms who validate the MVP.
