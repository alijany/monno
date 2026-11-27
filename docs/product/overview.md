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
("am I overpaying?" is the question, not "where do I buy?"). The approved first launch
(2026-10-30) connects **reliable tour discovery to employee-led agency follow-up**, without
direct Instagram integration: consented agency websites supply structured tours, travelers
send requests to the owning agency, and staff accept and handle them alongside manually
recorded enquiries. The shared core is the **tour engine**, currently deterministic HTTP
recipes with validation and source evidence. AI generation/repair, broader channels and
cross-agency comparison remain later capabilities. Production usefulness must not depend
on Meta approval; enabling Instagram later requires both concrete agency demand and the
relevant approval.

## 2. Lessons already paid for (don't relearn)

Third pivot of a two-year path. What the previous rounds proved:

- **Agencies don't want tools; they want outcomes.** No marketing skills or staff;
  they want full outsourcing with visible results ("more sales"), not dashboards.
- **Commission models leak.** Untrackable offline transactions → permanent disputes and
  bypasses. Revenue must come from services and qualified leads, never sales commission.
  Partner tour sales (2026-11-27) is the exception, because payment and attribution stay
  in Veravoy; see invariant 6.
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
- **The common infrastructure is fresh structured supply and traceable demand.** The
  first launch delivers traveler requests and manual follow-up; a future AI agent may
  assist only after agency usage and platform approval support that investment.

## 4. Strategy: supply-first flywheel

A consumer index has a chicken-and-egg problem (no fresh supply → worthless traffic; no
traffic → no reason to update). Our loop breaks it:

1. Start with a small consenting agency/source cohort and prove catalogue correctness,
   coverage and refresh/recovery rather than building a general extraction platform.
2. Existing public discovery supplies a single-agency request path. Freshness directly
   affects both traveler trust and the agency's ability to answer; source age/unknowns
   remain visible instead of being silently promoted into current availability.
3. Requests enter the agency's panel and staff explicitly accept them into follow-up
   matters. The panel also supports manual sources, with small optional information
   capture, responsibility, next actions and outcomes. Direct phone/site contact stays open.
4. Observe actual staff use and source-maintenance effort. Separate request/acceptance and
   staff-reported response evidence from clicks, sales or qualification. Public traffic
   does not automatically demonstrate demand for Instagram automation.
5. Learn feature-specific Instagram problems/workload and pilot commitments from active
   agencies. Keep implemented code/evidence; enable the first Instagram bundle only after
   founder review and Meta approval cover all workflows the global availability flag exposes.
   Selective feature rollout needs separate scope. Comparison, AI and broader channels
   each need their own demonstrated need rather than inheriting this launch approval.

The operating promise is a connected discovery/request/follow-up outcome. The current
phase is employee-operated; it does not claim that our team handles agencies' customer
conversations or that a contact click became a sale. Scope, pilot gates, pricing questions
and the deferred qualified-lead meter are owned by `mvp.md`.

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
5. **Human-in-the-loop before automation.** The launch uses manual agency follow-up.
   Direct Instagram is a later gated capability; future AI sends remain operator-approved.
   (The old "full automation first on Telegram" clause is superseded — Telegram is out of
   the MVP entirely, 2026-07-17.)
6. **The index is free and neutral; Veravoy provides sales infrastructure, not tours.**
   Being indexed is never paid, and there is no pay-per-click. Organic ranking never
   depends on payment, sales fees or partner commission. Paying customers win by having
   fresher, more complete data, not by placement. Veravoy does not sell tours of its own.
   In [partner tour sales](../discovery/partner-tour-sales.md), the agency is the
   traveler's contracting party, approved partners earn the commission the agency sets,
   and Veravoy may charge a sales fee on eligible bookings paid through Veravoy.
   (Revised 2026-11-27. The earlier "no commission" rule addressed sales that closed
   offline, where nobody could attribute them.)
7. **The traditional user path stays open.** Direct phone contact is never blocked; we
   are the reference filter, not a forced gateway.
8. **Gate before build.** No heavy development before its validation gate passes
   (extraction accuracy, presales commitment, review approval).

## 6. Glossary

- **Tour engine** — shared core: deterministic recipe ingestion → structured tour store
  and source evidence → freshness/capacity. Core built; launch hardening approved
  (see `docs/e1-state.md`). AI recipe generation/repair is deferred.
- **Traveler request** — a visitor's information request about one tour to its owning
  agency; pending intake is neither a selected lead nor a reservation.
- **Lead** — an agency-selected follow-up matter, created manually or by explicitly
  accepting a traveler request; Instagram conversion is later. One person can produce
  several independent matters.
- **Qualified lead** — definition to be learned with agencies during the 2026-10 phase.
  The former destination/date/pax/budget/phone rule and its billing counter are deferred;
  a recorded lead is not automatically qualified or billable. See `mvp.md` §2.
- **Engagement agent** — the AI service on an agency's Instagram comments/DMs: answers
  from tour data, supports the conversation and hands off when required. Automated
  qualification and its information requirements are future scope informed by lead learning.
- **Post planner** — schedules and publishes tour content from structured data via the
  official API; published posts carry a media→tour mapping that grounds the agent.
- **Directory** — the existing searchable public tour catalogue, now extended with
  single-agency traveler requests. Discovery is distinct from cross-agency price matching.
- **Index** — later cross-agency comparison with price, trust and freshness evidence;
  unknowns stay explicit. This launch does not promise equivalent-tour matching.
- **Concierge** — phase-2 second user path: we qualify the traveler and pass the lead.
- **Fake price** — the market's teaser-price / fake-capacity / hidden-conditions tactic
  family; the behavior the index exists to kill.
- **Managed service** — full outsourcing with a dedicated account manager; internally
  manual at MVP scale.
- **Founding agencies** — the first 3–5 agencies with special terms who validate the MVP.
