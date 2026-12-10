# MVP Plan — Tour Discovery and Manual Agency Follow-up

Canonical scope and stable backlog IDs. The founder-approved 2026-10-30 revision
supersedes the earlier Instagram-first launch gate and the 2026-10-01 execution order.
Strategy: `overview.md`. Living implementation status: `../e1-state.md`, `../e2-state.md`.
The task queue alone owns execution order and whether an approved brief is scheduled.

## 1. Scope decision (founder, 2026-10-30)

Launch production without direct Instagram integration. Deliver one connected outcome:
**consented agency website → reliable structured tours → public discovery → a traveler's
request to that agency → employee-led follow-up.** Staff can also enter enquiries from
phone, in-person contact or other manually recorded sources. Ordinary phone/site contact
stays open alongside the request form.

The initial product is useful without Meta access or an Instagram connection. Existing
Instagram code and evidence are retained, while production connection/publishing/messaging
are disabled by an explicit capability policy. Production activation requires both
feature-specific agency demand reviewed by the founder and Meta approval covering the
whole Instagram bundle exposed by the single launch availability flag.
Directory traffic or a count of ordinary leads does not satisfy that demand gate.

This brings discovery and referral forward; it does not approve cross-agency price
matching, ranking, a full CRM or automatic qualification. Existing neutral/free indexing
and service-based revenue principles in `overview.md` still apply.

**Partner tour sales revision (founder, 2026-11-27).** Booking, payment in monno and
agency-set partner commission are approved for the partner sales channel only (E10). The
design is in `../discovery/partner-tour-sales.md`, and the revised commission rule is in
`overview.md` invariant 6. Agencies open specific tours to approved sales partners.
Partners promote them through `{slug}.monno.ir` storefronts. Travelers book and pay in
monno, and the agency runs the tour. Under the 2026-11-29 revision, travelers can pay
before final agency confirmation when the price is final and entered capacity covers the
party. Other bookable orders use the agency quote path. Organic ranking stays
independent of commission.

## 2. Current launch increment

### Crawl quality and operational reliability

E1's HTTP engine, recipe validation/versioning, image mirroring, safe source reconciliation,
agency health monitor and tour change history are built. E1-14/15/16 address the observed
remaining gaps in shared HTTP pipeline correctness, run coordination/recovery and truthful
source/observation freshness. The 2026-11-08 task-017 correction prioritizes the current
registered recipe process for Iranian and foreign sources, with reproducible independent
fixtures; particular pilot-selector fixes and live catalogue acceptance are not its exit
gate. Verify actual source data incrementally when onboarding/using a source. No AI
generator, automatic repair or browser fleet is required for this existing HTTP path.
The durable hardening contract lives in `../engine/e1-extraction-engine.md`.

### Manual lead management and traveler requests

- Employees create manual leads with a required title and optional contact, source,
  notes and staff-named information. No fixed travel questionnaire, required phone on
  manual records, score or qualification definition is imposed.
- Public traveler intake requires a callback phone and explicit sharing consent; name
  and message are optional. It targets one currently public tour and its owning agency,
  without a traveler account. This is E7-9, distinct from platform demo/support inquiries.
- A submitted request enters that agency's pending queue. Staff explicitly accept it into
  exactly one lead or reject it; source request/tour/agency/time are factual provenance.
  Acceptance is not a reply, owner claim, qualified customer, reservation or billable unit.
- A lead is one follow-up matter, not a permanent person identity. No merging by phone or
  cross-channel identity inference. Public acceptance is idempotent; a later independent
  enquiry can be a separate request/matter.
- Staff may explicitly assign work. A recorded external response is staff-reported and
  can claim an unassigned lead under the existing first-responder rule. Opening, accepting
  or editing a record is not responding. No departments or automatic routing are added.
- Notes, responsibility, optional next action/due time, close/reopen and staff-worded
  outcomes remain a manual workflow. Record typed history from the first slice; never
  treat a free-text outcome as proof of booking or payment.
- The first report separates submitted/pending/accepted/rejected requests, manual leads,
  follow-up workload and recorded outcomes. Optional funnel analytics and contact clicks
  are intentions, not requests or sales. Missing evidence stays unavailable.

Design: `../engine/e7-public-site.md` §Traveler requests and
`../engine/e2-engagement-agent.md` §2026-10 agency lead-management learning phase.

### Manual tour reference

E2-11 first supplies read-only agency tour/option facts inside manual lead detail, with
scoped detail reads, honest price/currency/basis/capacity and retained unfinished work.
The later Instagram inbox entry reuses that reference. The former inbox-first dependency
is superseded. Viewing does not prepare a reply or save a lead-to-tour selection; a
traveler request's factual source-tour relation is separate from temporary reference use.

### Production availability and Instagram demand

E4-12 makes the production default explicit: Instagram OAuth, subscription repair,
publishing, inbound/outbound processing and workers follow one server-owned disabled
capability; UI/onboarding/marketing reflect it. Existing data is preserved, and stale
scheduled posts cannot publish automatically on later activation. Static agency profile
links and manually recorded source labels do not constitute direct integration.

E4-13 records distinct agency interest per feature, the concrete problem/workload and
pilot commitment with an internal follow-up state. Passive clicks, expressed interest,
contacted intent and pilot commitment stay distinct. The founder reviews this evidence;
there is no automatic demand-count unlock. Meta review is a separate later activation
track and never an entry/exit gate for this launch. No unofficial integration or auth
bypass is introduced. The first availability switch covers the entire Instagram bundle;
evidence/approval must cover every workflow it exposes. Selective per-feature production
rollout is a separate future scope decision. Detailed behavior is in the E4 engine contract.

## 3. Epics

Status legend: ✅ built · 🔨 active · 🅿 parked (§5).

### E1 — Tour engine (core built; launch hardening approved)

Structured tour store + website extraction via hand-written, validated recipes, including
the validation frontend. All detail lives in `docs/e1-state.md` and
`docs/engine/e1-extraction-engine.md`. Parked post-MVP: E1-2/E1-5 (Telegram inputs), E1-7
(IG ingestion), E1-8 (dedup — fingerprints are stored from day one so it stays possible),
M4 recipe generation, M5 auto-repair, and M6 browser engine. **E1-13** is an approved
observability slice with the agency health/run monitor and changes-only tour timeline
already built. Current launch hardening adds the bounded items below; it does not revive
system resource dashboards, AI recipe generation or automatic repair.

| # | Requirement | Priority | Gate / acceptance |
|---|---|---|---|
| E1-14 | Existing HTTP crawl-pipeline correctness for Iranian and foreign sources | P0 | Independent reference fixtures prove/fix shared fetch, redirects, supported normalization, traversal health and provider/sink workflow; no named-pilot repair or live-site prerequisite |
| E1-15 | Per-target scheduled-run safety and restart/queue recovery | P0 | No overlapping effective run or permanent stranded pending/running state; retain existing page-fetch retries |
| E1-16 | Observation freshness and overdue handling | P0 | Show truthful source/tour observation age, flag missed refreshes and stop presenting stale availability as verified; source staleness is not removal |

### E2 — Instagram suite (implemented core; production activation deferred)

Two pillars, one connector; architecture and milestones in
`docs/engine/e2-engagement-agent.md`, live status in `docs/e2-state.md`.

| # | Requirement | Priority | Gate / acceptance |
|---|---|---|---|
| E2-1 | Monitor comments + DMs of connected account; loss-free idempotent ingestion | Later activation | No inbound message lost; unified operator queue |
| E2-2 | Tour-grounded automated replies and numeric-claim guard | Deferred during learning | When resumed, missing price/capacity must never become an invented number; E2-11 supplies read-only facts to staff now |
| E2-3 | Qualification flow informed by agency use | Deferred during learning | Definition and required data must be agreed after the §2 pilot; the former five-field rule is not enforced in this phase |
| E2-4 | HITL console: AI draft → operator approve/edit/send | Deferred during learning | Staff compose manually; AI drafts and their approval UX require a later scope decision |
| E2-5 | Automatic handoff detection (visa, refunds, negotiation, anger) | Deferred during learning | Staff handle the conversation; future automation must stop and hand off these cases |
| E2-11 | Read-only agency tour reference | P0 for lead detail; inbox later | Lead detail supplies the first complete reference without Instagram; inbox reuses it later. Explicit unknowns; no prepared replies or saved selections |
| E2-9 | ✅ **v1 built 2026-08-07** — Free-form post planner and media→tour mapping. Optional single-tour compose approved, not built | Later activation | Existing live publish proof complete. Next: choose one own tour, reuse a valid photo or upload, keep caption manual and show the saved association; engine §8.1a |
| E2-10 | Publishing insights + leads-per-post | P1 | Real metrics for ≥10 published posts |
| E2-6 | ~~Telegram automation~~ | 🅿 | Descoped 2026-07-17; conversation model stays channel-agnostic |
| E2-7 | Autonomous Instagram sending | 🅿 | Post-MVP, gated on HITL stability |
| E2-8 | Per-agency tone presets | 🅿 | Only if phase-0 edit-rate data argues for it |

The approved E2-9 extension adds optional tour selection to New post; free-form composing
remains first-class. It includes independent storage of the chosen tour photo, not image
conversion/cropping, generated captions, multiple tours or lead-attribution changes.
Contract: `../engine/e2-engagement-agent.md` §8.1a Optional tour-linked compose. The task
queue parks it outside the current launch; the E2-11 reference remains viewing-only.

### E3 — Agency lead management and learning 🔨

| # | Requirement | Priority | Gate / acceptance |
|---|---|---|---|
| E3-1 | Staff-created manual leads; Instagram conversion later | P0 | One follow-up matter per record, with factual source evidence and optional information |
| E3-2 | Agency workspace with optional information and handling history | P0 | Fully usable without Instagram; public requests enter through E3-7, other sources are manual |
| E3-3 | Follow-up and agency-recorded outcomes | P0 | Minimal open/closed lifecycle, optional next action and outcome; no prescribed sales funnel |
| E3-5 | Qualified-lead counter per agency (the billing meter) | Deferred during learning | Requires the learned and agreed E2-3 definition; ordinary lead counts are not qualified or billable counts |
| E3-6 | First-responder responsibility and explicit reassignment | P0 | Known confirmed human response assigns once; later replies do not steal ownership; unknown authorship stays explicit |
| E3-7 | Agency intake of traveler requests and explicit acceptance into leads | P0 | One request for one agency/tour; concurrent/retried accepts create at most one lead. Acceptance is not response, ownership, qualification or billing |
| E3-4 | Dispute mechanism with operator arbitration | 🅿 | Revisit before charging for qualified leads |

### E4 — Agency panel (minimal) 🔨

| # | Requirement | Priority |
|---|---|---|
| E4-1 | ✅ Agency signup/login, profile, persisted Instagram connection (OAuth), dashboard shell | P0 |
| E4-8 | ✅ Website channel in onboarding: optional site URL + explicit crawl consent, recorded as the agency's `website` channel (done 2026-08-06) | P0 |
| E4-9 | ✅ Admin agency review & activation: pending queue, Tier-0 evidence + note, activate/suspend with a recorded reason (done 2026-08-06) | P0 |
| E4-4 | ✅ **"تورهای من" done 2026-08-10; operations UX expanded 2026-08-15** — agency-scoped `/tours/me`: searchable active/attention/capacity/closed views; crawled + hand-entered tours in one list; capacity flip at tour and hotel-option level on both kinds; manual entry/edit/duplicate incl. unified hotel options, flight fields, review and photos (E1-6). **The channel decides who owns a tour's content; capacity is always the agency's. Crawled content is corrected on the agency website, never overwritten here.** | P0 |
| E4-5 | Agency handling metrics and platform learning report, with shared definitions and evidence coverage | P0 |
| E4-10 | ✅ Website review and first-crawl provisioning | P0 |
| E4-11 | Existing agency shell/onboarding UX | P0; adapted under E4-12 |
| E4-12 | ✅ Default-off production Instagram availability across API, jobs and UI; historical schedule quarantine | P0 |
| E4-13 | Agency-specific feature-demand and pilot-commitment evidence | P0 for learning; never an automatic activation |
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
mirrored into our object store. Tour-linked publishing remains a later optional increment.
Implementation detail and deferrals belong in `engine/e4-agency-shell.md` §2.7.

### E7 — Public site & review prerequisites 🔨

Architecture and decisions of record: `docs/engine/e7-public-site.md`.

monno.ir has two separate faces: `/` is the B2C searchable tour directory
and `/for-agencies` is the B2B pitch plus panel login. `/about` explains the directory to
travelers without delaying search. Destination/departure filtering is in scope; missing
tour facts stay explicit, while comparison and ranking remain in the parked E8 index.
Public display also requires an active agency and the recorded website/channel consent
contract.

**Organic search is in scope from 2026-08-20 (founder).** Google is the only target
engine. Existing discoverability stays part of public-site quality; broad SEO expansion
does not precede source-quality and request-handling proof, and it does not license speculative destination,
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
| E7-9 | Traveler information request on one public tour, delivered to its owning agency | P0 |
| E7-3/4 | Site-order landing, index placeholder shell | 🅿 — E7-1's listing supersedes the placeholder-shell idea |

### E10 — Partner tour sales 🔨

Approved 2026-11-27 (§1). Requirements, references and money flow:
`../discovery/partner-tour-sales.md`. The task queue owns execution order; the brief
numbers below are hand-off references, not priorities.

| # | Requirement | Priority | Briefs |
|---|---|---|---|
| E10-1 | Discover the partner program from the public site or a shared link, apply with channels, audience and storefront slug, and get admin approval | P0 | 024, 036 |
| E10-2 | Agency opens an IRT-priced listed tour to partners with a commission and the standard cancellation policy | P0 | 025 |
| E10-3 | Approved partner browses open offers with potential earnings and curates a selection | P0 | 026 |
| E10-4 | Partner storefront at `{slug}.monno.ir`: selected tours, filters, monno disclosures, canonical to monno tour pages, monno action only | P0 | 028 (built; reachable once the `*` DNS record exists — `SETUP.md` §Tenant subdomains) |
| E10-5 | Signed hand-off from storefront to monno with first-party partner attribution | P0 | 029 |
| E10-6 | Storefront templates, theme presets and visual editor over a closed block set | P1 | 030, 031 |
| E10-7 | Booking request, agency quote or final booking confirmation, traveler orders page, bookable marking in discovery | P0 | 033 |
| E10-8 | Payment in monno: payment core, checkout disclosures, receipt, first real gateway | P0 | 032 (boilerplate), 034, 035 |
| E10-9 | Partner commission states (pending, payable, paid, adjusted) and attributed-order view | P0 before paid launch | [`pending`/`payable` and the attributed-order view built](../engine/partner-sales.md#partner-commission); `paid`/`adjusted` and partner payouts remain |
| E10-10 | Agency proceeds, refund reserve and payouts per §Money flow | P0 before paid launch | [Manual payout recording built](../engine/partner-sales.md#bookings); computed proceeds, refund reserve and payout schedule remain |
| E10-11 | Cancellations, penalties and refunds under the standard policy | P0 before paid launch | none yet |
| E10-12 | Editable departure capacity, seat holds and payment before final agency confirmation | P0 | 033, 034 |
| E10-13 | Partner custom domains | 🅿 | none |

## 4. Phases and gates

| Phase | Content | Exit gate |
|---|---|---|
| **Launch preparation — now** | E1-14/15/16, manual leads/follow-up/reference, E7-9 intake, E4-12 availability and basic reporting | Every launch source has consent and verified coverage; repeated/restarted runs recover; stale data is honest; a real test request reaches only its agency and can be accepted/followed up without Instagram; disabled Instagram cannot send or block setup |
| **Limited production pilot** | Initial target: 3–5 agencies, 1–2 destinations, 2–4 weeks; current channels bring initial traffic | Review actual request quality, agency usage/handling and source maintenance effort with examples; choose the next increment from recorded evidence |
| **Instagram activation — later** | Feature-specific demand evidence, explicit founder decision, applicable Meta approval and authorized live proof | The entire bundle exposed by the single flag has been reviewed/approved before deliberate enabling with safe schedule handling; no traffic/lead-count proxy or implied selective rollout |
| **Partner sales (E10) — approved 2026-11-27** | E10-1…E10-12 build in parallel with the launch track. Real paid bookings need E10-9…11 and the gates opposite. | Partner program terms, traveler purchase terms and agency terms (commission, monno fee, payout window, refund funding) are agreed. A real gateway and merchant account are verified (035). Refunds and payouts are operable. No real paid booking before all of these. |
| **Expansion — later** | More sources/destinations, service pricing, or a separately approved comparison/AI increment | Demonstrated pilot need and sustainable operating effort; no automatic promotion of parked scope |

Pilot size/duration is a starting experiment, not a statistical guarantee. No launch date,
qualified-lead quota or automatic conversion target is asserted. Presales and paid pilot
commitments may be learned in parallel; they do not require a qualified-lead billing meter.

## 5. Parked scope

Direct Instagram production activation and related feature work stay outside this launch:
connected lead capture, inbox tour reference, planner tour picker, generated replies,
Insights and Human Agent. Their implemented core/evidence and unfinished briefs remain.

Also parked: AI recipe generation/repair and browser expansion without a demonstrated
source need; Telegram/other connectors; cross-agency dedup/comparison/ranking (E8);
booking/payments/commission outside the E10 partner channel and partner
custom domains (E10-12/13); full CRM; agency site builder/widget (E9; partner storefronts
are E10); ads digitization (E5);
wallet/catalog/cross-sell surfaces; billing beyond later service measurement/manual
invoicing (E6); lead disputes (E3-4); mobile app. Public tour discovery already exists and
is not itself the parked E8 comparison engine.

## 6. Success metrics

- **Supply:** agreed pilot catalogue coverage, extraction correctness (including units,
  options and destinations), last successful observations, overdue runs, recovery and
  setup/maintenance effort per agency. A completed job is not automatically fresh data.
- **Traveler acquisition:** search/detail/contact/form activity where observed; durable
  submitted requests by agency/tour and their acceptance/rejection. Clicks are intentions;
  an unverified callback phone or acceptance is not a qualified lead or a sale.
- **Agency use:** repeat use, manual capture, pending/unassigned/overdue workload,
  staff-recorded responses, completed follow-up and recorded outcomes. Separate current
  workload from period activity and show observation coverage. No invented response
  latency, employee ranking or sales conversion from free-text outcomes.
- **Instagram demand:** distinct active agencies requesting a named feature, concrete
  recurring workload/problem, follow-up and explicit pilot commitment. Compare against
  eligible agency coverage, not total website clicks. Activation remains a founder decision.
- **Deferred measures:** qualified-lead billing, automated handling/edit rates, detailed
  field-adoption research and complete response-latency cohorts need later scope/evidence.
  Preserve non-content history now; never backfill fictional evidence from current state.

## 7. Risks

| Risk | Response |
|---|---|
| Incorrect or stale prices/capacity destroy discovery trust | Curated source validation, honest unknown/age states, recovery and visible agency confirmation paths |
| A directory and a manual CRM become two disconnected products | Native traveler request → scoped agency intake → explicit lead → follow-up is one launch journey |
| Staff must duplicate all existing work before seeing value | Deliver product-generated enquiries into the panel; keep manual entry small and optional |
| Spam or misrouted requests consume agency effort | Explicit single-agency routing, validation/rate limits, idempotency and reject/restore workflow |
| Interest clicks are mistaken for demand for Instagram | Distinct feature/agency evidence and pilot commitment; no automatic activation |
| Old schedules publish when Instagram is later enabled | Default-off server gating plus deliberate activation cutoff and manual review of historical plans |
| Broad comparison/AI work delays learning | Preserve parked scope and require a demonstrated pilot need before expanding |

## 8. Open questions

| Question | Owner | Blocks current implementation? |
|---|---|---|
| Exact first agencies/destinations and live source authorization | Founder/operations | Blocks real pilot/source proof, not isolated development |
| What demand evidence is sufficient to activate each Instagram capability | Founder, using E4-13 evidence | Blocks later activation, not the no-Instagram launch |
| Real contact mailboxes, production auth delivery and test access | Founder/operations | Required for real external use; no reviewer/auth workaround |
| What agencies consider qualified and what service they will pay for | Product + pilot agencies | Later qualification/pricing, not manual capture or request intake |
| Whether actual sources justify AI recipe tooling/browser expansion | Operations, from pilot setup/failure evidence | No; use working compatible HTTP sources first |
| First payment gateway, merchant account and callback domain (E10-8) | Founder | Blocks brief 035 and real paid bookings; not the mock-backed build |
| Attribution window, which orders a claim covers, multi-partner rule (E10-5) | Founder | Blocks brief 029 and therefore 033–034 |
| Partner program terms, traveler purchase terms, agency terms (monno fee, payout window, refund funding) | Founder/legal | Blocks approving real partners and real paid bookings, not the build |

## 9. Data entities and boundaries

Built supply: `Agency`, `AgencyChannel` (consent), `CrawlTarget`, `ExtractionRecipe`,
`SiteSample`, `Tour`, `TourVariant`, `TourChange`, `AiUsage`.
Built platform acquisition: `AgencyInquiry` for agency demo/contact/support to our team.

Approved launch additions, not yet built: `Lead` and typed activity/next-action history;
a distinct agency-owned traveler tour request with opaque receipt/replay identity and
an optional accepted-lead relation; structured agency feature-demand evidence.

Approved partner-sales additions (E10), not yet built: `Partner`, `PartnerOffer`,
`PartnerSelection`, `PartnerAttribution`, `StorefrontPage`, `TourOrder` and its
transitions, and the payment core's `Payable`, `PaymentAttempt`, `PaymentSettlement`,
`ProviderEvent` and `PaymentEffect` (from the reworked boilerplate `main-billing`).

Retained Instagram core: `InstagramAccount`, `ScheduledPost`, `PublishedMedia`,
`Conversation`, `Message` and comment records. Future `AgentDraft`, qualified-lead usage
metering, `AdOrder`, `ServicePlan`, `Invoice` and disputes remain with their deferred scope.
