# Task — Keep scheduled crawls single, bounded and recoverable

**Written:** 2026-10-30 · **Product backlog:** E1-15 (`docs/product/mvp.md`)
**Depends on:** existing crawler jobs/schedules, PostgreSQL and Bull; no Instagram work
**Source:** Founder-approved launch revision, 2026-10-30: operate the first crawler cohort
reliably before expanding sources or launching connected Instagram features.

## 0. Working set

**Read:** backend app guide; engine §4 / Launch reliability contracts; current scheduling,
job and sink contracts. Read the PWA guide/design language for changed operator copy.
**Do not read:** browser-fleet scaling, AI repair, Instagram or new queue/provider proposals.

**Files and precedents.**

```text
apps/core-api/src/crawler/jobs/crawl-job.service.ts            common enqueue/cancel entry
apps/core-api/src/crawler/jobs/crawl-job.processor.ts          worker lifecycle and failure path
apps/core-api/src/crawler/jobs/crawl-job.entity.ts             durable run evidence
apps/core-api/src/crawler/jobs/crawl-job.service.spec.ts       existing service-test setup
apps/core-api/src/crawler/scheduling/crawl-schedule.service.ts bootstrap/cron/run-now
apps/core-api/src/crawler/scheduling/crawl-schedule.entity.ts  schedule and last-enqueue facts
apps/core-api/src/crawler/crawler.module.ts                   existing Bull queue limiter
apps/core-api/src/crawler/providers/cheerio/cheerio-fetch.helper.ts existing bounded page retries
apps/core-api/src/extraction/executor/recipe-crawler.provider.ts existing fetch client and limits
apps/core-api/src/tour/tour.sink.ts                           one persistence boundary and per-job history
apps/core-api/src/tour/tour.sink.spec.ts                      safe reconciliation regressions
apps/core-api/src/publishing/publishing.dispatcher.ts         precedent for durable conditional claiming/reaping
apps/pwa/src/app/[locale]/dashboard/crawler/                  current run/schedule status and actions
```

**Task-specific invariants.**

- All enqueue paths share the same target claim; changing one cron caller is insufficient.
- Existing per-page timeout/retry/backoff remains the transport policy. This task does
  not add blind whole-crawl retries after a possibly committed sink.
- Repeated delivery of one job cannot count as two complete source misses, retire extra
  inventory or duplicate change events. An interrupted outcome stays explicit.

## 1. Outcome

An operator can rely on one effective crawl per source, including after an API restart or
Redis outage. Runs reach a truthful terminal state or a bounded recovery action instead
of remaining pending/running indefinitely or silently overlapping the same target.

## 2. Evidence and reason

Each API process registers enabled cron jobs at bootstrap. `runScheduled` enqueues directly;
`enqueue` creates a database row before queue dispatch, without an active-target/due-slot
claim or stable queue-job identity. A worker can also start before the caller writes
`QUEUED`. The processor records a terminal failure then returns, so whole-job Bull retry
cannot be inferred from its success. HTTP fetch retry/backoff already exists and is not
a missing feature. These are code findings, not a reproduced production outage.

## 3. Decided behavior

- Add a PostgreSQL-backed atomic per-target claim covering pending, queued and running
  work. Cron, setup and manual run-now use it. A concurrent request while a live claim
  exists returns that existing run rather than creating a second effective attempt.
  Worker ownership must be fenced so a lost/expired worker cannot later commit a sink.
- Persist a schedule occurrence identity from schedule ID plus its intended UTC due
  instant; database uniqueness prevents two processes from claiming one occurrence.
  Bootstrap reconciles enabled schedules and admits at most the newest missed occurrence,
  never a burst replay of every missed interval. Editing/pausing a schedule invalidates
  obsolete future claims; it does not cancel a run already effectively executing.
- Give each durable job a stable Bull ID derived from that database job ID. Queue
  delivery is idempotent. Conditional state transitions cannot downgrade RUNNING or a
  terminal state to QUEUED when the enqueue response arrives late.
- Reconcile database/queue state on bootstrap and every minute. For an undispatched
  pending/queued job with no matching waiting/active queue entry, retry dispatch of the
  same durable ID at most three times in total, with at least 60 seconds between attempts.
  Exhaustion records a typed dispatch failure and releases its target claim. If the queue
  cannot be inspected, report transport uncertainty and do not infer a running worker died.
- Renew running ownership every 30 seconds with a two-minute lease. An abandoned lease
  may be finalized as interrupted only after fencing that generation against further
  sink writes. Stop/abort that worker's further page activity when ownership is lost.
  Every run also has a finite two-hour execution deadline for the initial launch profile;
  deadline expiry records timed-out/interrupted evidence and fences further commits.
  Long sources must be profiled/adjusted explicitly before enabling them; do not silently
  remove the bound or let a renewal keep a hung job alive forever.
- A lease loss/deadline, an operator cancel and a processing exception cannot be reported
  as a successful complete crawl. Surface bounded reason/action copy in the existing
  run UI. A canceled queued job never starts; a canceled running job cannot later write a
  successful result. Keep already committed inventory intact and do not fake a rollback.
- Once a provider or sink has begun, recovery does not automatically run the entire
  crawl again. A restart reconciles existing durable evidence and marks genuinely
  interrupted work failed; an operator may explicitly run a new job. Make sink application
  and its durable completion receipt atomic/idempotent so a crash after sink commit but
  before queue acknowledgement cannot replay absence transitions for the same job.
- Keep domain consent/suspension checks at enqueue and execution. A blocked target does
  not become runnable through repair. Keep the queue/provider/storage choices and the
  global queue limiter; add only lifecycle fields/indexes needed for claims and recovery.

## 4. Scope

**In:**

- Durable target/occurrence claiming, stable queue delivery, fenced worker lifecycle,
  bounded dispatch/restart reconciliation and truthful existing operator states.
- Additive job/schedule persistence and targeted lifecycle/sink tests where necessary.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Automatic whole-crawl repair/retry loops | Interrupted sink outcomes require explicit evidence and operator control |
| New broker, distributed crawler fleet or resource dashboard | Existing PostgreSQL/Bull stack supports the launch cohort |
| AI repair, browser crawling or new site providers | This is run safety for existing HTTP recipes |
| Freshness/overdue alerts and public data-age policy | Task 019 owns those user-facing consequences |
| Changing source-removal rules | Complete-traversal and two-distinct-miss safety remain authoritative |

## 5. Decisions and blockers

None — this brief is decision-complete. Production rollout must use the additive schema
and compatible workers together; stop old workers before relying on the new ownership
fence. Record existing in-flight work as legacy/unknown until reconciled, not as a new
successful run. This task can proceed independently of task 017's shared HTTP pipeline
correctness work; it owns scheduled execution/recovery, not per-page parsing semantics.

## 6. Verification bar

- Two callers/processes for one target/cron occurrence produce one durable effective run;
  different targets remain independently runnable. Repeated run-now returns the in-flight
  identity and a completed occurrence cannot be claimed again.
- Simulate queue-add failure before/after acknowledgement, a fast worker and late enqueue
  response. Stable delivery never creates a second run, downgrades its state or strands
  an unbounded pending claim. Three dispatch failures reach the documented terminal state.
- Restart API/worker at pending, queued, pre-sink and post-sink/pre-ack boundaries. Queue
  uncertainty is not mistaken for worker death; stale ownership cannot write. Completed
  sink evidence is recovered without a second absence transition or change-history row.
- With a controlled clock, missed cron slots coalesce to at most one newest occurrence;
  30-second renewal, two-minute lease loss and two-hour deadline follow the contract.
  Cancel/timeout/interruption never becomes a healthy complete run or deletes inventory.
- Existing transport tests still demonstrate page-level transient retries and limits.
  Permanent source/recipe failures do not become an automatic whole-job retry storm.
- Operator run status/reason/recovery remains understandable at 390px/fa and 1280px/en;
  test corresponding API state independently using local fixtures and controlled failures,
  without running customer/production sources merely to exercise crash handling.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Claim, occurrence, lease or reconciliation contract differs | Engine §Launch reliability contracts; crawler lifecycle/scaling guide sections actually affected |
| Run-safety implementation or migration gate changes | `docs/e1-state.md` Next E1 work |
| E1-15 scope or launch gate changes | `docs/product/mvp.md` E1-15 |
