# Task — Make overdue sources and stale tour facts explicit

**Written:** 2026-10-30 · **Product backlog:** E1-16 (`docs/product/mvp.md`)
**Depends on:** 018 run/occurrence evidence; existing agency crawl monitor and public tours
**Source:** Founder-approved launch revision, 2026-10-30: a public catalogue must expose
data freshness and let operators recover overdue sources without Instagram dependency.

## 0. Working set

**Read:** both app guides; design language shared/dashboard/public contracts; engine
§Launch reliability contracts; `docs/engine/notifications.md` event/audience/channel rules.
**Do not read:** Instagram review, AI repair, billing, browser-fleet plans or archive.

**Files and precedents.**

```text
apps/core-api/src/agency/agency.crawl-monitor.service.ts       current agency/run read model
apps/core-api/src/agency/dtos/agency-crawl-monitor.dto.ts      crawlHealthOf / schedule and timestamps
apps/core-api/src/agency/agency.crawl-monitor.service.spec.ts  current verdict/volume tests
apps/core-api/src/crawler/scheduling/crawl-schedule.service.ts effective cron/timezone and occurrences
apps/core-api/src/tour/tour.entity.ts                         sourceSeenAt / capacityConfirmedAt
apps/core-api/src/tour/tour.sink.ts                           genuine per-tour observations
apps/core-api/src/tour/dtos/my-tour.dto.ts                    agency projection
apps/core-api/src/tour/dtos/public-tour.dto.ts                public projection
apps/core-api/src/tour/tour.public.service.ts                 public list/detail assembly
apps/core-api/src/tour/tour.visibility.ts                     removal/departure visibility contract
apps/core-api/src/notification/services/notification.service.ts sendEvent in-app records
apps/core-api/src/notification/services/user-resolver.service.ts accepted platform-admin audience
apps/pwa/src/app/[locale]/dashboard/crawler/                  monitor row/run detail
apps/pwa/src/app/[locale]/tours/tours.component.card.tsx       traveler card capacity presentation
apps/pwa/src/app/[locale]/tours/tours.component.detail.tsx     traveler details and recorded facts
apps/pwa/src/app/[locale]/dashboard/notifications/notifications.presentation.tsx typed localized event presentation
```

**Task-specific invariants.**

- `sourceSeenAt` means this particular tour was observed; `updated_at`, schedule enqueue
  time and another tour's successful read cannot substitute for that evidence.
- Overdue source coverage, stale tour data, source removal and capacity are different
  facts. Freshness evaluation never changes `sourceStatus` or agency-confirmed capacity.
- Crawl repair is operator-owned. Notify platform admins in-app; do not add agency
  crawl alerts, SMS/email escalation or a new external monitoring provider.

## 1. Outcome

Operators see sources that have missed their expected refreshes and can open the existing
run/schedule diagnosis. Travelers and agency staff can see when a crawled tour was last
observed and when facts need reconfirmation, rather than reading an old success as current
availability.

## 2. Evidence and reason

The monitor's `crawlHealthOf` derives a structural verdict from the latest run and has no
age threshold. Public eligibility excludes confirmed removal and past departure but not
old observations. Public/agency projections do not consistently expose per-tour source
observation time. Therefore an old clean run or an undated tour can remain apparently
current indefinitely. These are code findings, not new live outage measurements.

## 3. Decided behavior

- Implement the approved two-missed-occurrence contract in the engine. Calculate due
  instants with the source's recorded cron and timezone, including irregular schedules
  and DST; do not multiply an assumed six-hour global interval. A refresh is overdue at
  the second expected occurrence after its evidence anchor if no newer qualifying evidence
  exists. The deadline is persisted/frozen against the schedule effective at observation;
  later schedule edits alone cannot make old data fresh.
- For source coverage use the most recent completed run with explicit complete traversal;
  field warnings remain separate. For one tour use its own `sourceSeenAt`, including a
  genuine observation in an otherwise incomplete run. One fresh tour does not prove full
  source coverage, and an incomplete source does not erase a tour's actual observation.
- A source with no qualifying evidence uses its enrollment/enable instant only to measure
  expected first refreshes; label it never verified, never as successfully observed.
  Existing rows without frozen deadlines derive an initial deadline from their real stored
  evidence and current known schedule, recording policy start without inventing a new read.
  Missing schedule/evidence yields unknown freshness. Paused schedules remain explicitly
  paused and do not reset an existing deadline; unknown/paused is not proof of freshness.
- Extend the monitor with separate freshness/overdue facts, last complete refresh and
  the expected deadline. Keep structural health, current run and schedule state visible;
  overdue belongs in Needs attention even if the last structural verdict was healthy.
  Use the existing source detail/run path for recovery, including never-run and stalled
  cases. Display actual timestamps and keep nulls distinct from zero/fresh.
- Add source-observation/freshness projection to agency and public tour reads consistently.
  Use one domain derivation for list/detail. A crawled tour past its frozen deadline or
  with unknown freshness stays otherwise eligible but carries a persistent "Confirm with
  agency" warning beside price/capacity and its actual last-observed time when available.
  Suppress affirmative current-available summaries/badges, including option-level claims,
  on such rows. Recorded agency capacity and its confirmation time remain inspectable as
  historical declared facts; do not overwrite or reinterpret their persisted state.
- Manual tours have no crawler freshness assertion: label agency-entered facts and their
  real edit/confirmation timestamps separately. Do not invent a sourceSeenAt or apply
  another source's cron. Existing departed/removed/agency-inactive visibility rules remain;
  staleness alone never becomes a confirmed-removal state or a fabricated localized 404.
- Evaluate enabled configured sources on bootstrap and every minute. On entering overdue,
  create one typed in-app event per accepted platform admin and source-overdue episode,
  linking to the existing agency crawler detail. Persist a transition/recipient claim so
  retries, restarts and multiple evaluators cannot spam. Remain overdue without repeated
  alerts until a qualifying complete refresh closes the source episode. A subsequent
  overdue episode may alert again. No recovery-success notification or off-platform send.
- The notification failure path must not fail a crawl, mark data fresh or duplicate data
  writes. Use the existing typed event/recipient resolver and localized notification map;
  show current overdue state in the monitor even if notification delivery fails. Keep the
  episode/claim record bounded and non-content; no per-tour/per-observation log is added.

## 4. Scope

**In:**

- Frozen schedule-derived deadlines, source versus per-tour freshness, overdue operator
  attention, truthful agency/public presentation and deduplicated in-app admin alerts.
- Only additive projection/persistence needed to retain real evidence and episode claims.

**Out:**

| Deferred | Why it stays out |
|---|---|
| AI drift detection, repair or automatic recipe replacement | Operators recover sources with existing tools |
| Auto-removal/hiding based only on age | Age does not prove a source removed a tour |
| Capacity edits or inventory locking | Agency declarations remain separately owned facts |
| Agency email/SMS crawl alerts, provider monitoring stack | Existing admin in-app mechanism is sufficient for the launch cohort |
| Per-observation histories or broad analytics/retention projects | Existing run and changes-only evidence remains authoritative |
| New public enquiry flow or broad card/detail redesign | Those are separate product outcomes; add only freshness context |

## 5. Decisions and blockers

The product policy is decision-complete. Task 018 must supply reliable occurrence and
terminal-run evidence first. Its schedule/runtime recovery metadata is the common seam;
do not compute freshness from transient queue state or start a second scheduler model.

## 6. Verification bar

- Controlled-clock tests cover before/at/after the second expected occurrence, a nonuniform
  cron, timezone/DST boundaries, schedule edits, pause, no schedule and never-verified data.
  Editing a cron or restarting the API cannot rejuvenate an old observation.
- A partial run refreshes only the tours it genuinely sees; source-wide coverage remains
  overdue. A complete refresh ends the source episode while unobserved tours retain their
  own evidence and existing removal/grace behavior.
- Old healthy sources enter monitor Needs attention with explicit age/deadline; running,
  failed, paused and freshness states do not contradict or replace one another.
- Public list/detail and agency reads agree on actual source time. At 390px/fa and
  1280px/en, stale/unknown crawled facts have persistent reconfirmation copy and no current
  availability assertion; manual facts and capacity-confirmation times remain truthful.
- Stale-only records remain eligible under existing visibility rules; incomplete/overdue
  sources cannot advance source-removal counters. No fake observation or 404 is emitted.
- Concurrent evaluators/restart/retries emit one SYSTEM event per admin/episode. Only a
  later complete refresh closes it; a new overdue episode may emit once again. Agency
  recipients, SMS/email delivery and repeated alerts while still overdue remain absent.
- Verify scoped monitor/tour APIs separately; foreign agency data and source diagnostics
  do not leak through public projections or notification metadata. Use local fixtures and
  controlled clocks, not production outage or mass-crawl experiments.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Evidence anchors, deadlines or stale display differ | Engine §Launch reliability contracts; public-site freshness contract |
| Operator alert audience/event differs | `docs/engine/notifications.md` operator-owned crawl events |
| Freshness implementation or remaining gate changes | `docs/e1-state.md` Next E1 work |
| E1-16 scope or public launch gate changes | `docs/product/mvp.md` E1-16 |
