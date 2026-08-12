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
Instagram integration (E2-9 planner P0 / E2-10 insights P1 — **signed into the MVP plan
2026-07-31**, specced in the engine doc). The conversation model stays channel-agnostic
so Telegram can return post-MVP.

**Read order for a new session:**
1. This file (current status, what's next).
2. `AGENTS.md` (repo conventions — lint is the verification loop, not build/test).
3. `docs/engine/e2-engagement-agent.md` — the E2 architecture + E2-M0…M6 milestone plan
   this state file tracks, including the Meta-platform ground-truth section (API variant,
   messaging windows/tags, publishing limits, access levels — researched 2026-07-17).
4. `docs/product/mvp.md` — E2/E3/E4/E7 backlog tables, critical path, phases and gates,
   open questions. (`docs/product/overview.md` for strategy/invariants.)
5. `docs/e1-state.md` — what the tour engine already provides; the agent answers **only**
   from that data.

---

## Where we are

**E2-M0 spike is done; outbound works, inbound is hard-blocked on publishing the Meta app.**
E1 wrapped for MVP on 2026-07-17 (only its validation frontend remains — see
`docs/e1-state.md`). Everything E2 built so far is spike-level: nothing persists, no
entities, no queues — those are M1.

### 🚧 The headline: unpublished apps receive no production webhooks

Meta's dashboard (Webhooks → Instagram) states it outright:

> Apps will only be able to receive test webhooks sent from the dashboard while the app is
> unpublished. No production data, **including from app admins, developers or testers**,
> will be delivered unless the app has been published.

That closes the "real DMs never arrived" investigation — the cause is the app being
unpublished, and **holding a tester/admin role does not exempt you**. Consequences, in
descending order of importance:

1. **It moves the business-verification / App Review gate earlier in the plan.** The
   engine doc and the old plan both assumed phase 0 could run on our own pages under
   Standard Access "without App Review", with verification as a later gate before
   third-party agency onboarding. That is **false for anything webhook-driven**: no
   publish ⇒ no inbound messages or comments ⇒ no engagement agent at all, even on our
   own accounts. Publishing therefore blocks the *start* of phase 0, not just agency
   onboarding. **Actioned 2026-07-31:** the MVP plan was rewritten around exactly this
   (`docs/product/mvp.md` — staged review is its §2 critical path), and the engine doc's
   access-level section now matches. **The Iran-side risk is retired:** founder confirmed
   (2026-07-31) the operation and legal entity are in **Canada**, so Business
   Verification is the standard path (Canadian company documents); residual risk is only
   review timelines/rejection.
2. **Outbound is unaffected.** Content publishing worked fine on the unpublished app for a
   role-holding account (evidence below). The gate is asymmetric: **publish-out works,
   receive-in does not.** So the post planner (M5) is genuinely unblocked and is the right
   thing to build next.
3. **Dashboard "Test" payloads are not evidence of anything but endpoint wiring.** They are
   injected internally and bypass the gate. Recognise them by their fixtures:
   `sender.id: "12334"`, `recipient.id: "23245"`, `mid: "random_mid"`, `text: "random_text"`.

**Decision (founder, 2026-07-30):** don't spend more spike time on messaging; the full DM
test happens after App Review. The in-window echo reply moves out of M0 into M1/M2, where
the connector and send service exist anyway.

**Decision (founder, 2026-07-31): staged App Review via a "minimum reviewable product".**
Meta rejects any submission reviewers cannot actually test, so the way through the publish
gate is to build the smallest product they *can* test and submit in two stages:

- **Stage 1 — outbound (demonstrable today):** submit the content-publish permission with
  a screencast of the full journey (agency connects account → compose/schedule → publish →
  permalink). Passing this publishes the app, which turns on production webhooks.
- **Stage 2 — inbound:** once webhooks flow to our own accounts, capture real DM/comment
  handling in the M1/M2 console and submit `instagram_business_manage_messages`,
  `instagram_business_manage_comments`, and the **Human Agent** feature (needs its own
  review approval; M2 depends on it).

Business Verification starts **immediately in parallel** — it's the long pole, and stage 2
(Advanced Access) requires it. Known gap feeding this plan: **no landing page, no
agency-ready dashboard, and no privacy-policy / data-deletion / terms pages exist yet** —
all are hard review prerequisites (E7-5/E7-1/E7-2 in `docs/product/mvp.md`, P0).

**Already ruled out — do not re-investigate:** account webhook subscription is active
(`GET /me/subscribed_apps` → `subscribed_fields: ["messages","comments"]`, app
`18073231982470563`); token valid with all five scopes, `account_type=BUSINESS`; the
"Connected tools → Allow access to messages" toggle **does not exist** under Instagram Login
(it belongs to the Facebook-Page variant); there is **no App Mode Development/Live toggle**
in this dashboard; and the Instagram App ID does not resolve on `graph.facebook.com`
(separate ID space), so app-node and `/{app-id}/subscriptions` reads return empty.

### What's built (all in `apps/core-api/src/instagram/`, lint clean)

| File | What | Verified |
|---|---|---|
| `instagram.controller.ts` | Webhook `GET` verify challenge + `POST` receive. **Rewritten at M5.1:** signature-verified (fails closed), `comments` changes parsed and enqueued onto `instagram-comment`; everything else still log-only until M1 | GET ✅, signed replay ✅ (403 on tamper), real events ✖ (blocked above) |
| `instagram.messaging.service.ts` | Private-reply transport (`POST /me/messages` with `recipient.comment_id`) + the two policy rules checkable without a database: the 7-day comment window and the automation disclosure | reaches Meta ✅, accepted ✖ (stage-2 permission) |
| `instagram.oauth.controller.ts` | Business login: `GET .../oauth/connect` → authorize screen (five scopes from engine doc §2); `GET .../oauth/callback` → code → short-lived → long-lived token + `/me` identity | ✅ end-to-end |
| `instagram.publish.service.ts` | Two-step publish: `POST /me/media` container → poll `status_code` to `FINISHED` (2s × 15) → `POST /me/media_publish`; permalink read-back; `content_publishing_limit` | ✅ end-to-end |
| ~~`instagram.publish.controller.ts` + `dtos/publish-image.dto.ts`~~ | **Deleted at M5 (2026-08-07).** The spike route published from a config token with no audit trail and nothing to undo it. Publishing is now only reachable through the planner | — |

`instagram.publish.service.ts` now takes the token as a **parameter** (M5) and has no
controller of its own. The webhook receiver stopped being the M0 log tap at M5.1: it now
authenticates every delivery, because a payload can make us send a DM.

**Evidence:** OAuth connected `edisnow20` (`igUserId=17841444116876098`, app-scoped
`id=28319154404364131`, `account_type=BUSINESS`), ~60-day token stored as
`INSTAGRAM_TEST_ACCOUNT_TOKEN` in `apps/core-api/.env`. Publish produced
`containerId=18073249277470563`, `igMediaId=18347156146221465`, live at
`https://www.instagram.com/p/DbaTxB_IP4T/`, reading back `media_type=IMAGE` and listed in
`/me/media`; source was a public 1080×1080 JPEG.

**Infra:** public HTTPS receiver at `api.veravoy.com` (domain bought, behind Cloudflare) via
a **Cloudflare Tunnel** as a compose service (`.devcontainer/docker-compose.yml` →
`cloudflared`, `network_mode: service:app`, `TUNNEL_TOKEN` in root `.env`).

### Next steps, in order

1. **Start Business Verification now** (founder — needs the Canadian company documents).
   App Dashboard → Settings → Basic → Verification → connect/create the Business
   portfolio, then complete it in Business Manager's Security Center: legal name, address,
   phone/domain confirmation, plus one official document (incorporation certificate,
   business registration/licence, tax document, bank statement, or utility bill) matching
   the legal name + address. Days-to-weeks; long pole for stage 2, so it runs in parallel
   with everything below.
2. **Build the minimum reviewable product** — in this order (founder sequencing,
   2026-08-04: shell and pages are the planner's infrastructure, and the pages are the
   cheapest critical-path item):
   1. **Public review-prerequisite pages** on veravoy.com (E7-5/E7-1): privacy policy,
      data-deletion instructions/callback, terms, and the public landing — B2C face is
      a read-only tour listing, B2B face is the agency pitch + login (`product/mvp.md`
      §E7, 2026-08-04). Reviewers must be able to see what the product is, and Meta's
      app settings want these URLs.
      **✅ Done 2026-08-04.** B2C listing (public read API with whitelist projection +
      visibility rules, `/tours`, `/tours/[id]`), the rebuilt landing carrying both
      faces, new nav/footer/logo, and the compliance pages `/privacy`, `/terms`,
      `/data-deletion`. Spec, design decisions and the pre-review checklist (legal
      documents are **unreviewed drafts**; contact addresses are **placeholders**):
      `docs/engine/e7-public-site.md`.
   2. **E4-1 agency shell**: signup/login, profile, Instagram connect (OAuth) — the
      logged-in dashboard the planner lives inside.
      ✅ **First slice done 2026-08-04** — the journey *log in → dashboard that states
      your status → connect Instagram for real → connection persisted, named, healthy*.
      Ships agency ownership + `/agencies/me`, a persisted
      `InstagramAccountEntity` with an AES-GCM-encrypted token (the thing M5 needs), and
      the dashboard home/checklist that replaced an empty `<div />`. Design decisions,
      what was deferred and in what order: `docs/engine/e4-agency-shell.md`.
      ✅ **E4-8 website channel done 2026-08-06** (`e4-agency-shell.md` §2.4) — the seam to
      E1 is half closed. Signup captures an optional site URL, crawl consent is its own
      act (and its own endpoint, so an identity edit can't change it), and the address is
      normalized + contained before storage. Persisted as the agency's `website`
      `AgencyChannelEntity` — **no new columns, no migration** — so attaching a crawl
      target is `PATCH /agencies/channels/:id {crawlTargetId}`, verified working.
      ✅ **E4-9 admin review & activation done 2026-08-06** (§11) — the seam is closed.
      `/dashboard/agencies` is a pending-first queue with each agency's website,
      Instagram and licence readiness on the row; activate/suspend goes through
      `PATCH /agencies/:id/status`, which **requires** a reason and records
      `statusChangedBy`/`At`. Tier-0 evidence lands on the website channel as JSON and is
      never a gate — an agency with no site activates normally (§9.2's decoupling).
      **Founding-agency onboarding is unblocked**, and with it the "real tours before
      launch" gate in `engine/e7-public-site.md` §2.
      ✅ **E1 seam closed 2026-08-06** (§2.4) — the crawler's "add target" wizard can
      attach a target to a self-registered agency's existing website channel. It **reads**
      their consent and never creates it: no consent ⇒ listed but not selectable, because
      only the agency can grant it. The agency then sees last-crawl time and tour count on
      `/dashboard/website`, stated separately from "linked" so the panel never claims a
      read that hasn't happened.
      ✅ **E4-4 «تورهای من» done 2026-08-09** (§2.7) — `/tours/me`, agency-scoped: crawled
      and hand-entered tours in one list, the «پر شد» flip on both, manual entry/edit
      (E1-6). Crawled rows are read-only apart from capacity, because the sink re-derives
      them. **Gotcha it fixed:** the sink overwrote `capacityStatus` on every crawl and
      `mahbantour.recipe.json` extracts it — an agency's flip was being silently reverted.
      A tour whose `capacityConfirmedAt` is set is now never re-written by extraction.
      **This unblocks the planner's tour picker** (M5 deferred item 1 below).
      ✅ **Ownership model corrected 2026-08-10** (§2.7): not "crawled tours are read-only
      with a capacity exception" but **two owners** — the channel decides who owns a tour's
      *content*, and capacity is the agency's on every tour of theirs, at tour and
      hotel-option level. Shipped with it: per-option flip (+ its sink guard and
      `Migration20260810041721`), hotel options in the agency form, and `syncVariants`
      merging by `variantKey` instead of rebuilding — which also fixed the admin editor
      silently resetting every option's capacity on save.
      ✅ **Photos on hand-entered tours, same day**: `POST`/`DELETE /tours/me/:id/images`,
      up to six per tour in our own object store under `tours/agency-{id}/`. Crawled rows
      are refused (every recipe extracts `images`, so an upload would be reverted).
      **Gotcha for deployment:** the stored URL comes from `S3_DOMAIN`, which is
      `http://localhost/minio` in dev and unreachable from inside the container — the
      visitor's browser loads these, so it must be a real public base in production.
      Still open in E4-1: token refresh job, deauthorize/data-deletion callbacks, team
      members, E4-5.
   3. **M5 post planner v1** with a real UI, built *shaped as the stage-1 review
      screencast*. Free-form posts are first-class; tour-linking is optional and is what
      carries the media→tour mapping (engine doc §8 product note, 2026-08-04).
      ✅ **First slice done 2026-08-07** — compose an image + caption, pick a slot on a
      Jalali calendar, and the post publishes itself at that time on the agency's own
      connected account, with the permalink read back into the panel. Backend
      `apps/core-api/src/publishing/`, panel `apps/pwa/src/app/dashboard/planner/`.
      Design decisions, deferrals and their order: **engine doc §8.1**. The headline
      ones: the **schedule lives in Postgres**, not as Bull delayed jobs (a post planned
      three weeks out must survive a Redis flush); the `scheduled → publishing`
      transition is an **atomic conditional UPDATE**, so two replicas can never both
      publish a post this API cannot delete; and **nothing past `media_publish` is ever
      retried automatically** — an interrupted attempt becomes a loud `interrupted`
      failure telling the agency to check Instagram first. The M0 spike publish route is
      **deleted**; publishing now happens only through the planner on the agency's stored
      token, which closes E4-1's "publish path on the stored token" item.
      Deferred: tour picker + compose-from-tour (**no longer blocked** — E4-4 shipped
      `GET /tours/me` on 2026-08-09; this is now the next pickup here), AI caption
      drafting (needs M3's numeric guard), carousel/reel/story,
      `sharp` transcode, week view, media backfill, insights.
      ⚠️ **Not yet done: a real publish.** No post has been published through this
      pipeline to a live account (founder ruling 2026-08-07: S3 URLs and Meta access are
      production concerns, and no test against `edisnow20` was to be run). The stage-1
      screencast still needs that run.
   4. **M5.1 comment → DM auto-reply** ✅ **done 2026-08-07** (founder ask, same day) —
      arm a planned post with a keyword ("اطلاعات") and the DM that answers it; after
      publish, anyone commenting that word gets a private reply, **exactly once**, and
      the panel reports how many were answered. Design record: **engine doc §8.2**.
      The headline decisions: the webhook receiver now **verifies
      `X-Hub-Signature-256` and fails closed** (unsigned, our public URL was a "DM anyone
      from any connected account" API — this needed `rawBody: true` in `main.ts`); a
      **unique index on `igCommentId`, written before the send**, is what enforces Meta's
      one-private-reply-per-comment rule against 36h of guaranteed retry duplicates;
      matching is **normalised and forgiving** because Persian ی/ي, ک/ك and the kashida
      make exact matching a bug; the **automation disclosure is appended by the send
      path**, not stored where an edit could remove it; and the rule stays **editable
      after publish** while caption and slot lock.
      **This is the stage-2 use case**, and it is *armed, not demonstrated* — see the
      note below.
3. ⚠️ **The auto-reply cannot be proven until the app is published, and that is expected.**
   Comment webhooks do not flow to an unpublished app, and
   `instagram_business_manage_messages` / `instagram_business_manage_comments` are
   **stage-2** permissions. So M5.1 is built and armed but has never answered a real
   comment. What *was* verified locally on 2026-08-07, by replaying signed payloads
   against the running API: bad signature → 403; unknown media, non-matching text, and
   the agency's own comment → nothing; a match on `سلام، اطلاعـات؟` against the keyword
   `اطلاعات` → claimed and sent to Meta (refused only by the dev token being invalid);
   replay of the same comment → skipped as already answered. Everything but Meta's
   acceptance is proven. **The stage-2 screencast is the first real run** — and this
   feature is what makes stage 2 submittable, since Meta will not approve messaging or
   comments permissions without a use case reviewers can test.
4. 👉 **Next (dev): scaffold M1 against fixtures** — the webhook payload shape is known, so
   `Conversation`/`Message` entities and idempotent ingestion can be built and tested by
   replaying captured/Test payloads, ready to switch on the moment the app is published.
   Keep the callback URL registered **and** the account subscription active
   (`subscribed_apps`) — a registered-but-unsubscribed webhook is a known review rejection.
5. **Record the stage-1 screencast** — needs one real publish through the planner on an
   account we accept permanent posts on, from an environment whose asset URLs Meta can
   fetch. That run is the only part of the M5 gate still open, and it is deployment-shaped
   rather than build-shaped (founder, 2026-08-07).
6. **Submit stage 1** (content publish + basic scopes, screencast from step 5) → app
   published → production webhooks start flowing to our own accounts.
7. **Post-publish:** verify real inbound (the deferred **in-window echo reply**, and
   whether **`comments` webhooks** work at our access level), then **run M5.1 for real**
   — comment the keyword on a live post and confirm the DM lands. That run is both the
   proof the auto-reply works and the **stage-2 screencast**: messaging + comments
   permissions and the **Human Agent** feature, submitted on the auto-reply use case.

### Gotchas that will cost you time

- **The cache silently falls back to memory, not Redis.** `CacheModule.registerAsync`
  passes a cache-manager v5 shape (`store`/`uri`) to a v7/Keyv install that wants
  `stores: [...]` — verified 2026-08-04: no OTP or OAuth-state key ever reaches Redis. Fine
  on one API container (today's compose), but **OTP login and the Instagram connect flow
  break under multiple replicas**, and nothing warns you. Fixing it touches every cache
  user — OTP and the OAuth `state` in `docs/engine/e4-agency-shell.md` §2.2 among them.
- **`@Roles()` at class level did nothing until 2026-08-04.** `RolesGuard` read handler
  metadata only, so nine admin-only controllers were open to any authenticated user. Fixed
  with `getAllAndOverride([handler, class])` — if you add a guard, verify it with a
  non-admin token, not by reading the decorator.
- **Instagram IDs overflow JS numbers.** They exceed `Number.MAX_SAFE_INTEGER`
  (9007199254740991) and `/oauth/access_token` returns `user_id` **unquoted**, so
  `JSON.parse` (axios' default) silently rounds it — real `28319154404364131` arrived as
  `...132`, and the wrong value briefly lived in this doc. The OAuth controller therefore
  ignores that field and takes identity from `GET /me?...`, which returns IDs as **strings**.
  M1 must keep every platform ID (`igUserId`, `platformMessageId`, `igMediaId`, comment IDs)
  a `string` end-to-end — never a number, never a numeric column — or webhook-retry
  idempotency keys will collide on rounded values.
- **Two different App ID/Secret pairs.** Instagram Login uses the **Instagram** App
  ID/Secret from the Instagram → "API setup with Instagram login" page, *not* the Facebook
  App ID/Secret in Settings → Basic. Using the latter fails `/oauth/authorize` with
  `Invalid platform app`. Correct value is in `.env` (`1014957861309444`).
- **`content_publishing_limit` lags.** `quota_usage` still read `0` after a confirmed
  publish, so it is **not** a usable real-time guard for the 100-posts/24h cap. M5 counts
  our own `published` rows in the trailing 24h and treats the endpoint as advisory.
- **The planner's schedule is in Postgres, not in Bull.** If you go looking for delayed
  jobs you will not find any: `PublishingDispatcher` ticks every minute and claims due
  `ScheduledPostEntity` rows. Change `scheduledAt` and the schedule changes — there is no
  job to chase. Enqueue failures release the claim rather than stranding the row.
- **The webhook endpoint now rejects anything unsigned — including your curl.** Since
  M5.1 it verifies `X-Hub-Signature-256` (HMAC-SHA256 of the **raw body** with
  `INSTAGRAM_APP_SECRET`) and fails closed on a missing header, a missing secret, or a
  missing raw body. To replay a payload by hand you must sign it; `main.ts` passes
  `rawBody: true` for exactly this, so **don't remove that option** — a re-serialised
  parsed body hashes differently and every delivery would 403. If Meta's dashboard "Test"
  button ever stops working, check the signature first: this is the change that would
  have broken it.
- **One comment gets one DM, and the database is what guarantees it.** The unique index on
  `comment_auto_reply_entity.ig_comment_id` is written *before* the send, so the insert is
  the claim. Don't "optimise" it into a check-then-send: Meta retries deliveries for 36h,
  so duplicates are guaranteed, and a DM cannot be unsent. A `failed` row deliberately
  keeps its claim rather than freeing the comment to be tried again.
- **Don't make the auto-reply keyword match exact.** Persian ی/ي and ک/ك are distinct
  codepoints from different keyboards, the kashida is invisible, and digits exist in three
  scripts — `normalizeForMatch()` in `comment-auto-reply.service.ts` folds all of it and
  the match is *contains*. Tightening this would silently break triggers that look
  identical on screen.
- **Never add automatic retries to `publish-post`.** Jobs run with `attempts: 1` on
  purpose. Past `media_publish` we cannot know whether a post exists, and this API variant
  has no delete endpoint, so a retry is how you get two permanent posts. Interrupted
  claims are reaped into a `failed`/`interrupted` state for a human to resolve.
- **`nativeUpdate` skips MikroORM hooks.** The claim sets `updated_at` explicitly for
  that reason — if you add columns with `onUpdate`, they will not fire on the claim path.
- **`TZDate.toISOString()` is not UTC.** `@date-fns/tz` renders the *zone-local* wall
  clock with an offset — `2026-07-18T00:00:00.000+03:30`, not `…T20:30:00.000Z`. Put that
  in a query string and the `+` decodes to a space, so the API receives
  `…000 03:30` and `@IsISO8601()` rejects it (`بازهٔ زمانی معتبر نیست` — hit for real on
  2026-08-07). Two invisible traps stacked. The planner has `utcIso()` in
  `planner.types.ts`; **never call `.toISOString()` on anything from the Tehran helpers**,
  and build query strings with `URLSearchParams`.
- **The shared `Calendar` molecule mis-lays-out months that begin on a Saturday.** Its
  offset is `-(getDay() + 1)` with no `% 7`, so such a month starts a week early and the
  top row is wasted. Cosmetic for a date picker, wrong for a planner grid — the planner's
  own `monthGrid()` uses `-((getDay() + 1) % 7)`. Fix the molecule only with the screens
  that use it in view.
- **This variant cannot delete media.** No delete endpoint exists under Instagram Login
  (`instagram_manage_contents` is Facebook-Page-only), so test posts must be removed by hand
  from the IG app — the test post above is still live on `edisnow20` unless deleted. Think
  before publishing to any account that matters.
- The `cloudflared` image has **no shell** (`/bin/sh` doesn't exist) — don't wrap its command
  in `entrypoint: ['/bin/sh', '-c', ...]`. It reads `TUNNEL_TOKEN` natively, so
  `env_file: [../.env]` plus that exact var name is enough; no `--token` flag.
- Running `docker compose up` against `.devcontainer/docker-compose.yml` **without**
  `-p web-boilerplate_devcontainer` creates a second throwaway project (Compose defaults the
  project name to the containing directory, `.devcontainer` → `devcontainer`) instead of
  touching the real one — wastes a Postgres+app pair. Always pass that `-p`, confirm via
  `docker inspect <container> --format '{{index .Config.Labels "com.docker.compose.project"}}'`,
  and add `--no-recreate` when only adding a service, since Compose otherwise recreates
  unrelated running containers on any config change.
- Root `.env` is auto-copied from `.env.example` by devcontainer's `postCreateCommand`
  (previously only `apps/core-api/.env` and `apps/pwa/.env.local` were).
- **"Publishing" mechanics under the Instagram-Login dashboard are unconfirmed.** Meta's
  docs don't say whether one approved permission is enough to flip this app variant to
  published (there is no Dev/Live toggle here). Confirm in the dashboard when preparing
  the stage-1 submission and record the answer in this file.

Gate: the MVP plan's Instagram-API spike questions answered with evidence — **partially met.** OAuth, scopes,
publishing and limits are answered; the messaging/comments half is answered only in the
negative ("nothing inbound until published") and needs a real test post-publish.

| Milestone | Status | What it is |
|---|---|---|
| E2-M0 | ✅ done (outbound) / ⛔ inbound blocked | Meta app audit + connection spike — OAuth ✅, webhook verify ✅, publish ✅; real-DM + comments checks deferred until the app is published (founder, 2026-07-30) |
| E2-M1 | ⛔ blocked on publish | Connector + conversation store (loss-free idempotent ingestion) — entities/ingestion can be scaffolded against fixtures, but cannot be verified until webhooks flow |
| E2-M2 | ⛔ blocked on publish | Operator console v1, manual mode + policy kernel (send-path enforcement); Human Agent feature also needs review approval |
| E2-M3 | ⛔ blocked on publish | Answer engine: HITL drafts, numeric-claim guard, qualification, handoff |
| E2-M4 | — | Lead seam to E3 (attribution chain + E3-5 counter) |
| E2-M5 | ✅ first slice done 2026-08-07 | Post planner v1 — compose → schedule → automatic publish → permalink, on the agency's stored token. Design record: engine doc §8.1. Remaining before the stage-1 screencast: one real publish end to end |
| E2-M5.1 | ✅ built 2026-08-07 / ⛔ unproven until publish | Comment → DM auto-reply: arm a post with a keyword, anyone commenting it gets one private reply. Signed webhook + unique-comment claim + forgiving Persian matching. Design record: engine doc §8.2. **This is the use case stage 2 is submitted on**; it cannot run until the app is published |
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
- **First testbed is our own pages** (phase 0b in `docs/product/mvp.md`), with the previous human admin as
  baseline. Exit gate: ≥60% of conversations fully AI-handled, zero wrong-price
  incidents, X qualified leads/week. ⚠️ **Prerequisite discovered 2026-07-30:** this cannot
  begin until the Meta app is published — own-account testing gets no inbound webhooks
  either. See "Where we are".
- **Attribution from day one:** every lead E2 emits must carry a source tag into E3
  (E3-1); the qualified-lead counter (E3-5) runs even while service is free.

---

## Open questions carried in from the plan

- Instagram official-API constraints spike — doc-level answers (24h window + Human Agent
  tag, one private reply per comment in 7 days, no cold outreach, rate limits,
  Standard-vs-Advanced access) are recorded in the engine doc §2. **Partly answered by
  E2-M0 (2026-07-30):** OAuth/scopes/publishing/limits verified live (see "Where we are");
  the app *does* hold working content-publish and messaging scopes, so the founder's "API in
  hand" claim holds for outbound.
  - ~~"Advanced Access gates third-party agency onboarding, not phase 0"~~ — **disproven.**
    An unpublished app receives **no** production webhooks, explicitly including for admins,
    developers and testers. Publishing therefore gates phase 0 itself, and with it
    Business Verification (Canada entity, standard path). Both `docs/product/mvp.md`
    (rewritten 2026-07-31) and the engine doc's access-level section now reflect this.
  - Whether `comments` webhooks work at our access level is still **untested** — it can only
    be answered after publishing, and inherits that deferral.
- Operator capacity (concurrent conversations per operator) — informs console UX, not a
  blocker.
- Free-quota threshold + overage pricing — business, post-phase-0 data.

---

## Updating this file

Same convention as `docs/e1-state.md`: keep this current as work lands — status, what's
next, and any gotcha that would cost a fresh agent time to rediscover. Terse; design
belongs in the engine doc, backlog in the MVP plan. Once a milestone's gate is
closed and verified, collapse its evidence log down to decisions + file pointers + gotchas.
