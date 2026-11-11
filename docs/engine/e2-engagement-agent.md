# E2 Agency Follow-up & Retained Instagram Suite — Architecture

**Current launch boundary (approved 2026-10-30):** production launches with manual
agency lead handling and traveler requests, without direct Instagram. The current
learning/reference sections and `../product/mvp.md` supersede the older Instagram-first
milestone order and scope note below. Lead detail supplies the first tour reference;
the inbox is a later consumer. Instagram implementation and historical proof are retained,
while activation requires feature-specific demand, founder approval and relevant Meta
approval under the implemented E4 availability contract. Manual lead work remains approved scope.

Scope: backlog items E2-1…E2-5 (P0 engagement agent), the E3 seam (E3-1 lead source tag,
E3-5 qualified-lead counter), and E2-9 (post planner / scheduled publishing, P0) and
E2-10 (publishing insights, P1), which implement the founder scope change of 2026-07-17.
Companion to `docs/product/mvp.md` (backlog) and `docs/e2-state.md` (living status).

**Current lead contract:** §2026-10 agency lead-management learning phase supersedes
the earlier five-field qualification → lead → billing sequence for the next increment.
The agent/qualification proposals below remain future design, not current implementation.
**Current assistance contract:** §2026-10 manual tour reference supplies read-only facts
first in manual lead detail and later in the Instagram inbox. It supersedes the proposed AI draft/automatic
handoff work for this increment; E2-2/4/5 remain later scope.

> **Product note — scope change 2026-07-17 (founder decision).** The MVP ships **no
> Telegram bot**. E2-6 (Telegram full automation, was P1) is descoped from the MVP
> entirely; in its place the MVP gets *more post-planning tools and deeper Instagram
> integration for agencies*. The conversation/message model stays channel-agnostic (same
> principle as E1's channel-agnostic tour sink), so a Telegram connector can return
> post-MVP without a remodel. E2-9/E2-10 were signed into the MVP-plan backlog on
> 2026-07-31 (`docs/product/mvp.md` §3); this doc remains their spec of record.

---

## 1. Product shape: two pillars, one loop

E2 is an **Instagram suite for agencies** with two pillars on one shared connector:

- **Pillar A — Engagement agent** (E2-1…E2-5, the revenue core): comments/DMs →
  AI-drafted, operator-approved replies → qualification → Lead into E3. Answers come
  *only* from tour-engine data.
- **Pillar B — Post planner** (E2-9/E2-10, the scope-change addition): plan a content
  calendar from structured tour data, auto-publish on schedule via the official API,
  track post performance.

The pillars are not independent features — B feeds A deterministically: a post published
through the planner carries a stored **media→tour mapping**, so a comment under it is a
question about a *known* tour, answered from that exact record with zero guessing. This is
the same flywheel the discovery doc describes (bot needs fresh structured data → agency
keeps data fresh), extended one step earlier: the *content itself* originates from the
structured data, so price/date in the caption are correct by construction, and engagement
on it is pre-contextualized.

## 2. Platform ground truth (Meta docs, researched 2026-07-17)

Facts below are from developers.facebook.com and constrain every design choice; the M0
spike re-verifies them live against our actual Meta app. Each ⇒ is the design consequence.

**API variant — decision: Instagram API with Instagram Login** (a.k.a. Business Login;
host `graph.instagram.com`). It covers messaging, comment moderation, content publishing,
mentions, and (since 2025-03) account/media insights, and **does not require a Facebook
Page** — only an IG professional (Business/Creator) account. The Facebook-Login variant
adds only things we don't need in MVP (ads, hashtag search, story insights, tagging).
⇒ Agency onboarding = one OAuth screen on their IG account; no Facebook asset dance.

**Requested scopes:** the approved next review increment targets
`instagram_business_basic`, `instagram_business_content_publish`,
`instagram_business_manage_comments`, and `instagram_business_manage_messages`.
OAuth requests exactly these four scopes and accepts either the documented single
`data[0]` record or the live-verified top-level token record, both with explicit
permissions; it never copies requested scopes into grant evidence. See §2026-09 review
increment for scope, evidence and implementation boundaries.
Tokens are Instagram User tokens; current code stores the long-lived exchange result,
while automatic refresh remains deferred (do not describe it as implemented).

**Access and live evidence:** app-level approval, account token grants and webhook field
subscriptions are independent. Do not infer Advanced Access from an OAuth success. The
2026-09-05 account observations and external blockers live in `docs/e2-state.md`; they
supersede earlier statements that all inbound work is blocked on publishing the app.
Basic/publishing can be prepared first; four-permission submission readiness requires
real comments and direct-message journeys. Human Agent is a later increment.

**Messaging rules (the policy kernel encodes exactly these):**
- Conversations are **user-initiated only** — no cold DMs, ever.
- **24-hour window** from each user message; inside it any reply is fine.
- **`human_agent` tag** extends replies to **7 days**, allowed only for actual human
  responses (needs approval during App Review). ⇒ operator-sent messages may carry it;
  AI-drafted auto-sends may not.
- **Private reply to a comment: exactly one DM, within 7 days** of the comment; a
  follow-up exists only if the user answers (which opens a 24h window). Live comments:
  only during the broadcast.
- **Automation disclosure is required** at conversation start and on human↔bot
  transitions. ⇒ first automated reply in a conversation injects a disclosure line.
- Rate limits: messaging ~2 calls/s per account; private replies to posts/reels 750/h;
  general Graph "Business Use Case" budget 4800 × impressions / 24h.
- DMs inactive >30 days in the Requests folder stop being returned by the API. ⇒ ingest
  via webhooks in real time; deep backfill is not possible — don't promise it.
- The user-saved Permissions Reference asks for login, sending a message, native
  Instagram receipt and a cURL demonstration; it does not explicitly require a custom
  inbox. Our manual inbox is an approved product decision that provides a clear
  messaging use case, not a claim about that reference's mandatory UI.

**Webhooks:** fields `messages`, `comments` (mentions arrive inside `comments`),
`messaging_seen`, reactions, postbacks, etc. Endpoint = public HTTPS, GET verification +
POST events signed SHA-256 with the app secret. The app must be **Live** in the dashboard
for events to flow. Batches up to 1000 updates; Meta retries failures for 36h.
⇒ idempotent ingestion keyed on platform IDs (retries guarantee duplicates), raw-body
signature verification, and a public tunnel for devcontainer development.

**Subscription is two layers, and the app owns the second one.** A Live app with a
verified callback still receives nothing until each connected account is subscribed
individually with `POST /<IG_ID>/subscribed_apps?subscribed_fields=...`, readable back
with `GET /<IG_ID>/subscribed_apps`. Fields are per account, so an account can carry
`messages` and not `comments` — which is exactly the state found on `veravoy_com` on
2026-09-05, and the real reason comment events never arrived.

This failure mode is silent by construction: Meta does not deliver, does not error, and
does not retry, so no log line in our stack distinguishes "not subscribed" from "nobody
commented". Two consequences bind the design:

- **Connect must subscribe.** The OAuth callback is the only moment we hold a fresh token
  and know the account is new, so subscribing belongs there rather than in an operator
  step someone can forget. An account connected without it is silently inert.
- **Subscription state is diagnostic data.** Before investigating a missing-events report,
  read `subscribed_apps` back for that account; treat a field's absence as the first
  hypothesis, not a last resort.

**Content publishing:** two-step — create a media container (`POST /<IG_ID>/media`, media
fetched by Meta from a **publicly reachable URL**), poll container status, then
`POST /<IG_ID>/media_publish`. Images JPEG-only; carousels ≤10 items; reels and stories
supported. **100 API-published posts per account per rolling 24h** (carousel = 1);
`GET /<IG_ID>/content_publishing_limit` reports usage. **The API has no native
scheduling** — scheduling is the app's job.
⇒ The planner's scheduler (BullMQ delayed jobs) *is* the product gap we fill; we
transcode uploads to JPEG (sharp) and host them at a URL Meta's fetcher can reach —
which our self-hosted RustFS may not be; M5 verifies and, if blocked, publish assets go
to reachable storage.

**Insights:** account + media metrics (views, reach, interactions, follower trends) under
`instagram_business_manage_insights`; story insights are *not* available on this variant.

## 3. The core design problem

Two hard invariants, both with an E1 precedent:

1. **The agent speaks in the agency's name.** One wrong price is a customer-vs-agency
   dispute we caused. E1's answer was "explicit unknown, never guessed" at the data
   layer; E2's answer is the same rule at the *reply* layer, enforced by code, not
   prompt: a numeric-claim guard (§6) rejects any draft containing a number that does
   not appear in the grounding tour data.
2. **The platform can end the product.** Policy violations throttle or kill messaging
   for the *agency's* account — their most valuable asset. E1's answer was opt-in
   enforced in the sink (`TourSink` refuses non-consented ingest); E2's answer is a
   single **send service** that every outbound message must pass through, which encodes
   the window/tag/private-reply/disclosure rules as hard checks (§5). No other code path
   may call the send endpoint.

Everything else — drafts, qualification, planning — is ordinary product machinery around
those two enforcement points.

## 4. Data model (new modules)

Follows the repo's module-per-feature convention; entities extend `src/libs/orm/` bases.

**`src/instagram/` — connector (the only code that talks to Meta):**
- `InstagramAccountEntity` — link to the agency's `AgencyChannelEntity` (type
  `instagram`, reusing its `optIn`/`consentAt` as the consent record), `igUserId`
  (unique), `username`, encrypted long-lived token, `tokenExpiresAt`, granted scopes,
  status (`connected`/`expired`/`revoked`). OAuth controller (connect URL, callback,
  exchange), repeatable refresh job, deauthorize webhook handling.
- Webhook controller — verification GET, signed POST → enqueue raw events
  (`instagram-ingest` queue) and ack fast; processor fans out to conversation ingestion.
- `InstagramSendService` — **the policy kernel.** Single send path for DMs, comment
  replies, private replies. Enforces: 24h window (else requires `human_agent`, operator-
  originated, ≤7d); private-reply-once per comment within 7d; disclosure injection on
  first automated reply; per-account rate cap; full audit log of every attempt (sent and
  refused). Typed error taxonomy like `crawl-health.types.ts` — policy refusals are
  first-class outcomes, not exceptions.
- Graph client wrapper — token refresh, error classes, BUC rate-limit awareness.

**`src/conversation/` — channel-agnostic conversation store:**
- `ConversationEntity` — channel + igAccount, `surface` (`dm` | `comment`), participant
  (IG-scoped ID + username), status (`open`/`awaiting_user`/`handoff`/`closed`), policy
  state (`lastUserMessageAt`, `disclosureSentAt`), `qualification` JSON (the five E2-3
  fields, each value + source-message ref), `handoffReason`, assigned operator, resolved
  tour context (+ resolver tier, §7). Comment-surface conversations anchor to an
  `igMediaId`; a private reply cross-links the spawned DM conversation.
- `MessageEntity` — conversation, direction, kind (`dm`/`comment`/`private_reply`/
  `system`), **`platformMessageId` unique** (idempotency against webhook retries), text,
  attachments, comment refs (commentId/parent/mediaId), `privateReplyUsed` bookkeeping,
  `sentVia` (`operator`/`auto`).
- `AgentDraftEntity` — conversation + triggering message, proposed reply, grounding
  (tour/variant ids used), detected intents + extracted trip fields, handoff flag,
  status (`proposed`/`approved`/`edited`/`discarded`), operator latency (the E2-4 ≤30s
  metric and the phase-0 approve-without-edit metric both read from here).

**`src/publishing/` — planner:**
- `ScheduledPostEntity` — agency + igAccount, linked tour(s) (nullable — free-form
  posts carry none), media type
  (`image`/`carousel`/`reel`/`story`), assets (S3 keys + derived public JPEG URLs),
  caption, `scheduledAt` (stored UTC, composed in Tehran time), status
  (`draft`/`scheduled`/`publishing`/`published`/`failed`), `igContainerId`, `igMediaId`,
  error detail.
- `PublishedMediaEntity` — `igMediaId` (unique) → tour link, source
  (`planner`/`backfill`/`manual`), insights snapshot JSON + `snapshotAt`. The context
  resolver's tier-1 lookup table; backfill imports the account's existing media so old
  posts can be hand-mapped.

**`src/lead/` (not implemented):** the current record, ownership, history and source
contracts are in §2026-10 agency lead-management learning phase. The former requirement
to create a lead only after five-field qualification, with a billing-meter row, is deferred.

## 5. Ingestion & send pipelines

```
webhook POST ──ack──▶ instagram-ingest queue ──▶ upsert Conversation+Message (idempotent)
                                                    │
                                     needs reply?   ▼
                          agent-draft queue ──▶ context resolve → ground → draft → post-checks
                                                    │
                                                    ▼
                             operator console (approve / edit / discard)
                                                    │
                                                    ▼
                          instagram-send queue ──▶ InstagramSendService (policy kernel) ──▶ Meta
```

Queues follow the crawler's dedicated-queue-per-concern pattern: `instagram-ingest`,
`agent-draft`, `instagram-send`, `publish-post`, `ig-token-refresh` (repeatable),
`ig-insights` (M6). Ingestion is loss-free by construction: ack-fast + durable queue +
idempotent upsert + Meta's own 36h retry = E2-1's "no message lost".

## 6. The answer engine (`src/agent/`)

- **Grounding:** the resolver's tour context (§7) plus the agency's active tours filtered
  by destination/date from the read API. The prompt receives **only structured fields**
  (never raw site text), with nulls presented as "نامشخص".
- **Draft:** one `completeStructured<AgentDraft>()` call — `{ intent, reply, askFor?,
  tripFields?, handoff? }`. Usage logged to `AiUsageEntity` as a new type `agent_draft`,
  refId `conversation:<id>` (same pattern as `validation`).
- **Deterministic post-checks (code, not prompt):**
  1. *Numeric-claim guard (E2-2):* every number/date token in the reply must match a
     value present in the grounding data (post-transform, same normalization library
     idea as E1); a null price/capacity in the data ⇒ the reply must contain no number —
     violations are discarded and redrafted with the violation fed back, or flagged
     handoff. This is the "zero wrong-price" gate made mechanical.
  2. *Handoff triggers (E2-5):* mandatory lexicon (visa, refund/استرداد, negotiation/
     تخفیف, anger) OR the LLM's own handoff intent ⇒ conversation status `handoff`,
     operator notified (notification module), no draft auto-proposed.
  3. *Dispatch check:* draft marked undeliverable-as-automated if the 24h window already
     lapsed (operator can still send with `human_agent` within 7d).
- **Future qualification proposal (E2-3; deferred, not the learning-phase contract):** extracted `tripFields` merge into
  `conversation.qualification` (destination, date range, pax, budget, phone — phone
  regex-validated). All five present ⇒ emit qualified-lead event → `src/lead/` (M4).
  The draft engine's `askFor` nudges the *next* missing field so the flow advances one
  question at a time instead of interrogating.
- **MVP is strictly HITL (E2-4):** every draft goes to the console; autonomous sending
  stays behind a per-surface flag that remains off until E2-7 is unparked post-MVP.

## 7. Context resolver (which tour is this about?)

Three tiers, in order, recorded on the conversation:

1. **Deterministic** — comment's `igMediaId` (or DM story/post referral) hits
   `PublishedMediaEntity` → the planner-published tour. Zero ambiguity; this is why
   Pillar B materially improves Pillar A.
2. **Operator link** — operator pins a tour to the conversation in the console; sticky
   for its remainder.
3. **LLM match** — caption/message text matched against the agency's active tours,
   confidence-thresholded, badged "guessed" in the console and never sufficient on its
   own for a price statement (the numeric guard still applies).

## 8. Post planner (Pillar B)

> **Product note (founder, 2026-08-04):** the planner is a general publishing desk, not
> a tour-post generator. **Free-form posts are first-class** — the agency composes any
> content (brand, promo, announcements) with no tour attached. Tour-linking is the
> *optional* accelerator: it supplies tour photography and stores the media→tour mapping
> that gives Pillar A its tier-1 context. The first tour-linked slice (§8.1a, approved
> 2026-10-01) keeps captions human-authored. Future AI caption drafting is limited to
> tour-linked composes and requires grounding plus the numeric guard; it is not a
> prerequisite for choosing a tour. Un-linked posts retain the later tiers 2/3 path.

- **Compose:** free-form (caption + media, human-authored), optionally linked to one
  agency tour. The approved extension chooses one valid gallery image or an upload,
  keeps the caption manual and stores an independent publishing asset (§8.1a).
  Generated captions and image transcoding remain separate deferred increments.
- **Schedule:** calendar UI; a `publish-post` job per post (see §8.1 — the schedule
  itself lives in Postgres, not in the queue).
- **Publish:** at fire time — quota check → create container → poll
  `status_code` → `media_publish` → store `igMediaId`, create `PublishedMediaEntity`
  with the tour link. Failures → status `failed` + operator notification with the typed
  error; no silent retries past the scheduled slot without operator consent.
- **Feedback (M6/E2-10):** insights snapshots per published media (views, reach,
  interactions) + leads-per-post via the attribution chain — "which tour content
  produces leads" becomes a report, closing the planner→agent→lead loop.

### 8.1 v1 as built (E2-M5, landed 2026-08-07)

Slice shipped: **a free-form single-image post that publishes itself on schedule.**
Compose (image + caption) → pick a slot on a Jalali calendar → the post goes out at
that time on the agency's own connected account → the permalink comes back into the
panel. Backend `apps/core-api/src/publishing/`, panel
`apps/pwa/src/app/[locale]/dashboard/planner/`.

**Decisions of record — don't re-litigate:**

1. **Postgres is the schedule; the queue only executes.** The obvious build is one Bull
   delayed job per post, and it was rejected: a post planned three weeks out would live
   in Redis for three weeks, and any flush, eviction or migration drops it *silently* —
   the worst failure a scheduling product can have. `ScheduledPostEntity.scheduledAt` is
   the truth; `PublishingDispatcher` ticks every minute (`@Cron`, the pattern
   `CrawlScheduleService` already uses), claims what is due, and hands it to the
   `publish-post` queue. Minute granularity is right for a content calendar, and a
   restart costs at most one tick. It also removes any dependence on Redis holding
   long-lived state — relevant given the cache-layer gotcha in `docs/e2-state.md`.
2. **The claim is an atomic conditional UPDATE, and it is the safety property.**
   `scheduled → publishing` is `nativeUpdate` guarded on `status = 'scheduled'`; a worker
   acts only on a row where it saw exactly one row affected. Two API replicas can tick in
   the same second and only one wins. This carries real weight because **this API variant
   has no delete-media endpoint** — a double publish is permanent, public, and removable
   only by hand in the Instagram app.
3. **Nothing past `media_publish` is ever retried automatically.** Bull jobs run with
   `attempts: 1`. A worker that dies mid-attempt leaves a claim behind; the dispatcher
   reaps claims older than 10 minutes into `failed` with reason `interrupted` and copy
   telling the agency to *check Instagram before re-arming*, because the outcome is
   genuinely unknown. An honest "unknown" beats a confident wrong answer in either
   direction. Re-arming is always a human act (`POST /publishing/posts/:id/retry`).
3a. **A transport failure that never reached Meta is returned to its slot, not burned.**
   The one exception to decision 3, and only because it is provably not a retry of an
   attempt Meta saw: an `OutboundTransportError` with phase `connect` releases the claim
   back to `scheduled` (`PublishingService.releaseClaim`, guarded on `status = PUBLISHING`
   exactly as `claim()` is) and the minutely dispatcher tries again. `attemptCount` keeps
   counting, no notification fires, and after `PUBLISH_MAX_TRANSPORT_ATTEMPTS` (5) the post
   fails with `proxy_unavailable` so the panel blames the server rather than the agency's
   content. Phase `inflight` takes decision 3's route unchanged: `interrupted`, check
   Instagram first. The auto-reply worker follows the same split — a `connect` failure
   means no DM exists, an `inflight` one is never retried because a DM cannot be unsent.

4. **A post is bound to the account it was composed against.** `ScheduledPostEntity.account`
   is set at schedule time, not resolved at fire time. If the agency connects a *different*
   Instagram account, the post fails loudly rather than publishing to an account its
   author never chose. Reconnecting the *same* account replaces the token on the same row,
   so the ordinary case is unaffected.
5. **The quota guard counts our own rows.** `content_publishing_limit` lags (it read `0`
   right after a confirmed publish), so the real guard is `published` rows for that
   account in the trailing 24h against the 100 cap; Meta's number is display-only.
6. **The M0 spike publish route is deleted.** `InstagramPublishService` now takes a token
   as a parameter and has no controller; the only way to publish is through the planner,
   which owns scheduling, the once-only claim and the audit trail. An unaudited publish
   route posting from a config token is a permanent post on a real account with nothing
   to undo it. It also closes E4-1's "publish path on the stored token" item.
7. **Failures are typed, and the panel answers "what do I do now".** `PublishFailureReason`
   (`no_connection`, `token_invalid`, `quota_exceeded`, `media_unreachable`,
   `container_failed`, `publish_rejected`, `interrupted`, `proxy_unavailable`,
   `unknown`) each map to one
   sentence and one action; Meta's raw response is stored verbatim — **token-scrubbed** —
   and shown as collapsible technical detail, never in place of an answer. The agency
   owner is also notified.
8. **`PublishedMediaEntity` is written on every successful publish, tour or not.** It is
   the resolver's tier-1 table (§7). Free-form posts write a row with a null tour, because
   the resolver still needs to know the media is ours and whose account it is on. The
   nullable `tour` FK exists on both entities **from day one**, so adding the tour picker
   is additive and needs no backfill.
9. **Times are composed and rendered in the viewer's own zone, and stored UTC**
   (changed 2026-08-17; previously pinned to `Asia/Tehran`). The zone comes from
   `useViewerTimeZone()` and is threaded through every helper in `planner.types.ts` as an
   explicit `tz` argument — it is deliberately *not* a module constant, because the
   server cannot know it and a module-level read would desync the server HTML from the
   hydration pass. The hook uses `useSyncExternalStore` so hydration matches the server
   snapshot (`BUSINESS_TIME_ZONE`) and swaps to the real zone afterwards.
   `composeInstant()` remains the single conversion point, so only the interpretation of
   a picked hour and the display of a stored one are zone-dependent; nothing but UTC is
   persisted and no backfill was needed. The calendar is Jalali (`date-fns-jalali` +
   `@date-fns/tz`, both already dependencies) because that is the month agencies plan in.

   The superseded rationale is worth recording: a fixed Tehran zone meant an agency
   composing from a laptop set elsewhere still scheduled "۹ شب به وقت تهران". Under
   viewer-local time an agency whose device zone is wrong will now schedule against that
   wrong zone, and the compose UI no longer names the zone it is scheduling in.
10. **The calendar is the date picker, and it is asked once.** Composing starts by
    clicking the day you want; the modal then shows that slot as a single line with a
    Change control and reveals the calendar only on request (2026-08-16). Two rules
    follow from the same reasoning. Compose always opens on a slot that is still in the
    future — `nextComposeSlot` in `planner.types.ts` defaults to 20:00 in the viewer's
    zone and rolls to the next day once that hour has passed, because a default in the
    past produced a dead action. And the primary action stays live: pressing it names the one blocking
    reason in the footer beside the button and focuses the control that fixes it, since
    a disabled button explains nothing and its explanation was a screen away on a phone.
11. **A failed post's image can be replaced; nothing else about it can.**
    `POST /publishing/posts/:id/asset` (2026-08-16) accepts a new file only on a post
    that is `failed` **and** `media_unreachable` — the one outcome where the caption, the
    slot and the auto-reply are all still right, the file is the only wrong part, and no
    worker can still be reading the old URL. The swap stores the new object first, points
    the row at it, then discards the old one; a failed write discards the object it just
    stored rather than leaking it. Replacement never clears the failure, moves the slot or
    enqueues anything, so re-arming stays the explicit human act decision 3 requires. The
    panel offers it inside the failure card, ahead of the publishing actions, and offers
    "publish now" — confirmed, naming the account — beside "choose a new time", because a
    failure whose remedy is reconnecting or waiting out the cap must not present immediate
    retry as the only way out.

12. **One month, two views, and the URL owns which one** (2026-08-16). A day cell holds
    three chips; the fourth post of a busy day was counted and then unreachable — it could
    not be opened, moved or deleted anywhere in the product. The planner therefore renders
    the same month either as the calendar or as a list, both fed by the one board SWR key
    and both opening the one post modal, so a mutation refreshes whichever view is on
    screen and neither becomes a second source of truth. `view`, `status` and `day` live in
    the query string and nowhere else: an explicit `?view=` survives a refresh and a paste,
    and without one the screen picks list below `lg` and calendar above it, because a 50px
    day cell cannot carry a caption. The overflow count is the bridge — pressing it opens
    the list scoped to that day (`?view=list&day=YYYY-MM-DD`), and clearing the scope
    returns the whole month. The month itself stays component state: it is where the reader
    is standing, not what they asked for.

13. **The accepted image is Meta's stated feed contract, checked when the file is
    picked** (2026-08-16). Verified against the IG User `/media` reference and the
    Content Publishing guide: **plain JPEG** (MPO and JPS excluded), **8 MB**, aspect
    ratio **4:5 … 1.91:1**. Width and colour space are *not* rejection criteria — the
    same reference says Meta scales widths outside 320–1440 and converts to sRGB, so
    refusing them would refuse images Instagram would have published. PNG was accepted
    before this and is not any more: nothing in this product transcodes, so what an
    agency picks is the file Meta fetches, and a "valid" PNG only bought a
    `media_unreachable` failure hours or days later with nobody watching. Both sides
    enforce it — `planner.image.ts` in the picker, `PublishAssetService.store` at the
    API boundary — and both read the **encoded** dimensions from the JPEG frame header
    rather than a decoded size, so EXIF orientation cannot make the browser and the API
    disagree about the same bytes. The server reads them with a dependency-free header
    walk (`publish-image.reader.ts`) that fails closed on anything it cannot parse;
    `sharp` stays out of the API for two 16-bit integers. Assets that pass locally and
    are still refused by Meta remain the typed `media_unreachable` failure — validation
    narrows that path, it does not replace it.

**Deferred, in suggested order:**

1. **Tour picker + compose-from-tour** — approved 2026-10-01, not implemented; contract
   in §8.1a and execution order in `../tasks/README.md`. Agency-scoped reads, mirrored
   photos, the FK, mapping row and ownership check exist. The picker and safe reuse of
   gallery bytes in an independent publishing asset remain to build.
2. **AI caption drafting on tour-linked composes** — depends on the numeric-claim guard
   (E2-2/M3). Shipping grounded captions without it would put an unverified price in the
   agency's own voice, which is exactly what §3's first invariant forbids.
3. **Carousel / reel / story** — different container shapes and poll semantics.
4. **`sharp` transcode** — v1 accepts plain JPEG within Meta's stated bounds (decision 13)
   and validates instead of converting, so no native dependency was added. Add it when
   agencies are shown to have images worth converting rather than re-exporting.
5. **Week view, drag-to-reschedule** — polish on a proven surface.
6. **Backfill of existing account media** — useful once hand-mapping old posts to tours
   matters, i.e. alongside item 1.
7. **Insights snapshots / leads-per-post** — E2-M6 / E2-10 (P1); `insights` + `insightsAt`
   columns are already on `PublishedMediaEntity`.
8. **Token refresh job** — already-deferred E4-1 item. v1 degrades loudly instead of
   pretending to cover it: the compose modal warns when a slot falls past
   `tokenExpiresAt`, and a dead token at fire time is a `token_invalid` failure, never a
   retry loop.

### 8.1a Optional tour-linked compose (approved 2026-10-01)

E2-9's next slice is one optional tour, one valid image and a manual caption. Founder
follow-up answers exclude generated text and image conversion/cropping, and schedule it
after the current work. The queue owns order and prerequisites; this is an approved
contract, not implemented behavior. The 2026-10-30 revision defers this slice to later
Instagram activation after feature-demand evidence, Meta approval and an explicit
production availability decision. Reuse the scoped tour read contract from the preceding
lead reference; extract only actually reused query/types without changing viewing into a
saved selection. This slice cannot gate the no-Instagram production launch.

**Employee flow.** New post retains the existing free-form path. A quiet "Related tour
(optional)" section opens a reversible search subview within the composer. Search the
agency's paginated inventory by the existing title/destination/origin/hotel query, active
and nearest-departure first, with an explicit closed-tour view. Identity, date, capacity
and a thumbnail/no-photo state are enough to choose; price and hotel-option selection
are not part of this flow. Unknown, filled, source-missing and departed states remain
visible. A known departure day before the selected publishing day produces a warning,
not a ban on retrospective posts.

Choosing a tour returns to its summary and gallery; no image or text is chosen for the
employee. They explicitly choose a gallery photo or upload one. Gallery selection runs
a read-only publishing preflight; failure leaves the previous image intact. No usable
gallery does not prevent linking with an upload. Replacing the image with an upload
retains the tour. Change/remove retains text, schedule, keyword settings and uploads;
if the current image came from the old tour's gallery, confirm before clearing that image
and applying the change. Cancel retains everything. Retained text is never rewritten;
changing tours prompts the employee to review it.

Search/back/close preserves unfinished work, parent scroll and focus. Search is a
temporary composer view, not another stacked selection modal. The mobile commit footer
remains reachable. Tour-only work also counts as dirty; a fresh compose resets selection.
Async responses cannot apply an earlier tour/image after the user changes context.

**Media and persistence.** Creation accepts exactly one image source: an upload, optionally
with `tourId`, or `tourId` plus `tourImageUrl`. Preflight and creation check the owned tour,
exact current gallery membership and generated agency storage key, then read bounded bytes
from the configured object store. They never fetch arbitrary request URLs or external
source photos. Apply the existing plain-JPEG publish contract (§8.1 decision 13), not
the looser gallery-upload contract. Preflight creates no stored object, post or job;
creation rechecks and stores a separate publishing asset, cleaning it up on failure.
Deleting/replacing a tour image after a successful save cannot alter the saved post;
discarding a post cannot delete its tour's image. No new entity or attribution backfill
is required.

The existing nullable tour relation survives create/reload and publish-success mapping.
Saved post detail shows its related tour through the scoped read API, with an unavailable
state if that record can no longer be read. It still shows the saved image/text and
ordinary post actions. Tour associations are editable only before initial save in this
slice; changing saved mappings and importing older media remain separate work.

**Meaning and boundaries.** The relation records the post's subject. It does not establish
every subsequent conversation/lead's interest, acquisition source, qualification or sale.
Choosing a tour never creates a lead, enables keyword automation or prepares response
text. Multiple tours, option selection, AI, conversion/cropping and additional media
formats remain deferred. Live publishing/review gates are unchanged; local verification
uses isolated fixtures and mocked outbound transport.

### 8.2 Comment → DM auto-reply (E2-M5.1, landed 2026-08-07)

> **Founder ask, 2026-08-07:** on a planned post, set a fixed word — "اطلاعات", "info" —
> that a commenter can leave, and have the tour information go to them as a DM. This is
> the first surface where the two pillars actually touch: Pillar B publishes the post,
> Pillar A answers what lands under it.

**Slice shipped:** compose a post → arm it with a keyword and the DM that answers it →
after publish, anyone commenting that word is privately replied to, exactly once → the
panel reports how many people were answered, and the rule stays editable while the post
is live.

Backend: `apps/core-api/src/publishing/comment-auto-reply.{entity,service,processor}.ts`,
plus `src/instagram/instagram.messaging.service.ts` and a rebuilt webhook receiver.
Panel: `planner.component.auto-reply-fields.tsx`, used by both planner modals.

**What already existed, and what this had to build.** The planner (§8.1) already had
compose → schedule → publish → `igMediaId`, and `PublishedMediaEntity` already answered
"what is this media about?". Missing was everything inbound: the webhook receiver was M0's
log-only surface with **no signature check and no parsing**, there was no send path on the
messaging surface at all, and nothing anywhere had a per-comment identity to be idempotent
against. So this slice is roughly one-third rule storage and two-thirds making a public
endpoint trustworthy enough to act on.

**Journeys, ranked by what a first-time agency needs.** The product is new to its users
and the ask is "comment a word, get a DM" — so the ranking follows how far each journey is
from that sentence being true:

1. **Arm a post while composing** (P0) — the toggle lives in the compose modal, after the
   slot, because the agency writes the post first and only then decides what happens under
   it. Off by default: a post that DMs strangers must be an explicit act.
2. **See what it did** (P0) — the post modal reports how many people were answered, and
   the calendar badges armed posts. Without this the feature is invisible and therefore
   untrusted, and it is also the artifact a stage-2 reviewer looks at.
3. **The machine path** (P0) — comment → one DM, once, ever. Not a user journey but the
   product; 1 and 2 are decoration without it.
4. **Edit or silence it after publish** (P1) — nearly free once the rule lives on our side,
   and it prevents the trapped state where a live post keeps sending a message with a typo
   in it and the only exit is deleting the post from Instagram by hand.

1–3 are one indivisible journey: any two of them without the third is not a feature. 4 was
included because the alternative is a state the agency cannot get out of. Everything below
in *Deferred* was ranked out because it needs a dependency this slice does not have (a tour
picker, the numeric guard, a conversation store) or adds a permission surface for
presentation only.

**Decisions of record — don't re-litigate:**

1. **The rule is the agency's own words, and that is what makes auto-sending safe.**
   This is the only path in E2 that sends without a human approving first, and it does
   not contradict the strictly-HITL rule in §6/E2-4: the DM is a canned message the
   agency typed, so nothing here can state a price the data does not support (§3,
   invariant 1). **AI-drafted DMs on this path stay forbidden until the numeric-claim
   guard (M3) exists** — the moment the text is generated, this becomes autonomous
   sending in the agency's name and belongs behind the console.
2. **The webhook receiver now verifies `X-Hub-Signature-256`, and fails closed.** It
   stopped being a log tap the moment a payload could make us DM a stranger: unsigned,
   our public URL is a "send a message from any connected agency's account" API for
   anyone who finds it. A missing header, a missing `INSTAGRAM_APP_SECRET`, or a body we
   could not capture raw are all 403s. This required `rawBody: true` in `main.ts` — the
   HMAC is over the exact bytes Meta sent, and a re-serialised parsed body is not those
   bytes.
3. **A unique index on `igCommentId` is how "exactly one private reply per comment" is
   enforced.** `CommentAutoReplyEntity` is written **before** the send, so the insert
   itself is the claim — the same shape as the publish claim (§8.1, decision 2) and for
   the same reason. Check-then-send would leave a window, and Meta retries failed
   deliveries for **36 hours**, so duplicate deliveries are a certainty rather than a
   risk. Bull's `jobId: comment:<id>` takes the common case off the table first; the
   index catches the rest.
4. **Matching is forgiving, because Persian makes exact matching a bug.** `اطلاعات` and
   `اطلاعـات` differ by an invisible kashida; Arabic ي/ك and Persian ی/ک render nearly
   identically and come from different keyboards; three scripts have digits. The
   normaliser folds all of that, plus case and whitespace, and the match is *contains*,
   not equals — so "قیمت؟" triggers a rule armed with "قیمت". The panel says so, because
   it changes how the agency writes their caption.
5. **The disclosure is appended by the send path, not stored on the post.** Meta requires
   automation disclosure at the start of a conversation (§2), and a private reply *is*
   that start. A compliance rule enforced by editable copy is one careless edit away from
   being gone — same argument as the numeric guard being code and not prompt.
6. **The rule outlives the post's editability.** Caption and slot lock at publish;
   the auto-reply stays editable for the post's whole life, because comments keep
   arriving for days and a typo in the DM — or a rule that should stop — must be fixable
   without deleting anything. `updateForAgency` splits the two lifetimes, and an
   auto-reply edit never re-arms a published post into the publish queue.
7. **The reply count is counted, never denormalised.** One grouped query per calendar
   window instead of a counter column that can drift out of agreement with the rows it
   claims to count.
8. **The 7-day window and the 750/hour cap are both enforced before spending a call.**
   The window is checked against the *comment's* time, not now, so a job that sat in a
   queue through an outage is refused here rather than at Meta. The hourly cap counts our
   own `sent` rows — Meta's counters lag, exactly as they do for the publish quota (§8.1,
   decision 5). Capacity is checked *before* claiming, so a comment refused for capacity
   leaves no row and a later delivery can still answer it.
9. **The comment workspace deliberately stores comment text.** Every supported comment
   under planner-owned media is now retained for agency moderation, whether or not it
   matches an automation keyword. New private-reply attempts snapshot the exact disclosed
   outgoing text and Meta's returned recipient/message IDs; old claims are not backfilled
   with invented text. The scoped erasure primitive and retained-ID purpose are described
   in §Deletion operation and retained claims.
10. **`attempts: 1`, like the publish path.** A DM cannot be unsent. A failed claim keeps
    its row rather than freeing the comment for another go, because Meta may have accepted
    the send before failing to tell us.

**Built but not yet proven against live comments.** The current subscription blocker
is recorded in `docs/e2-state.md`. Private-reply API permission requirements and the
reference page's comments screencast wording must be reconciled by the contract brief;
do not infer the requirement from the `/messages` endpoint name. What **was** verified locally, by replaying signed payloads against
the running API (2026-08-07): a tampered signature is rejected 403; unknown media, a
non-matching comment and the agency's own comment each do nothing; a match on
`سلام، اطلاعـات؟` against a rule armed with `اطلاعات` claims the comment and reaches
Meta's send endpoint (refused there only by the dev token being invalid); and a replay of
that same comment is skipped as already answered. The chain is proven end to end except
for Meta's own acceptance.

**Deferred, in suggested order:**

1. **Drafting the DM from linked tour data** — the founder's "tour info sent as a
   message" in its fullest form. Needs the now-unblocked tour picker (§8.1 deferred item
   1) and, for any generated wording, M3's numeric guard. The seam is in place: the post
   already carries a nullable tour FK.
2. **A public comment reply** ("پاسخ در دایرکت 📩") alongside the DM — a second
   permission surface and a second rate limit, for presentation only.
3. **Several keywords per post**, and per-keyword messages.
4. **A replies inbox** — who was answered, and when. Today the count is on the post; the
   rows are there for the screen when M1's conversation store gives it a home.
5. **Follow-up when they reply** — a commenter answering the DM opens a 24h window, which
   is an ordinary conversation and therefore M1/M2's, not this path's.

## 9. Operator console (pwa domains)

Two new dashboard domains, standard conventions (SWR helpers, `DataView`, role-gated
routes in `dashboard.constants.route-groups.tsx`):

- **`src/app/[locale]/dashboard/inbox/`** — unified queue (comments + DMs; filters: needs-action
  / handoff / awaiting-user), conversation pane with: thread, draft card
  (approve/edit/discard — approve is one click, the ≤30s budget), qualification
  progress chips (5 fields), tour-context card with resolver-tier badge, **window
  countdown** (visible because out-of-window sends are refused by the kernel), one-shot
  warning on private replies. This screen is also the App-Review "custom inbox" demo.
- **`src/app/[locale]/dashboard/planner/`** ✅ **v1 built 2026-08-07** — locale-aware month calendar of
  `ScheduledPost`s in the viewer's zone, compose modal (image → caption → slot, or publish
  now), status coloring, a failed-posts banner, and a post detail that links to the live
  Instagram permalink or explains the failure and offers a retry. **M5.1 added** the
  comment auto-reply editor (`planner.component.auto-reply-fields.tsx`, shared by both
  modals so arming and later fixing a rule cannot drift apart), an armed-post badge on
  the calendar, and the answered count on a published post — §8.2. Tour picker, caption
  draft and per-post metrics (M6) are deferred — §8.1.

## 10. Runtime and infrastructure contract

- **Raw-body capture** in Nest bootstrap (`rawBody: true`) for webhook signature checks.
- **Token encryption helper** in `src/libs/` (AES-GCM, key from env) — first entity
  storing third-party credentials.
- **Env:** `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_REDIRECT_URI`,
  `INSTAGRAM_WEBHOOK_VERIFY_TOKEN`, `TOKEN_ENCRYPTION_KEY` (+ `.env.example` entries).
- **Outbound transport (`src/libs/outbound/`).** `src/instagram/` and the Telegram
  notification channel dial through an optional xray SOCKS5 sidecar; every other
  `HttpModule` importer stays direct, the SMS provider deliberately so — it is domestic
  and a foreign exit would be a regression. `OUTBOUND_PROXY_MODE=off` (default) attaches
  no agent and preserves direct behavior exactly; `require` demands `OUTBOUND_PROXY_URL`
  and refuses to boot without it. There is no "prefer" mode: a silent direct fallback is
  the origin-IP leak the transport exists to prevent, which is also why `blackhole` must
  stay first in the sidecar's `outbounds` — with no healthy upstream Xray falls back to
  the first outbound, and a `freedom` there dials out from the origin IP below the SOCKS
  boundary where the application cannot see it. `socks5h`, never `socks5`: DNS must
  resolve at the proxy. See `docker/xray/README.md`.
- **Upstream control plane (`src/proxy/`).** Which upstreams the sidecar routes through
  is database state managed over Xray's own API, not a hand-edited file: an admin pastes a
  subscription list to `POST /proxies/import` and the outbounds are live within seconds,
  with no restart and no dropped connections. Endpoints are admin-only
  (`GET/POST /proxies`, `PATCH|DELETE /proxies/:id`, `POST /proxies/reconcile`). Three
  decisions hold this together. **Runtime outbounds do not survive an xray restart** —
  verified 2026-08-29, `lso` returned only the bootstrap tags afterwards — so
  `ProxyReconcilerService` re-asserts the desired set on boot, every 60s and after every
  mutation; measured restore was 15s with no operator action. The diff never
  remove-then-adds a matching tag, because that would reset live connections, and a row
  whose URI cannot be decrypted (rotated key) is still *desired*, so its tag is protected
  from removal — otherwise a credential problem becomes a full outage. Proxy URIs are
  credentials: encrypted with the same `TokenCipherService` and key as the Instagram
  token, refused outright when the key is missing, passed to the binary over **stdin** so
  they never reach a temp file or an argv, and returned by no endpoint. **Status reports
  only what is knowable** — `enabled` from the row, `selected` from the balancer, traffic
  from `statsquery`. There is no per-upstream `alive`: this xray version exposes
  observatory health only in its log, and under `leastPing` exactly one tag is ever
  selected, so a synthesised health field would mislead the operator deciding whether to
  refresh their list. The operator surface for all of this is `/dashboard/proxies`
  (admin-only): the pool is managed there rather than over SSH, which is the whole reason
  upstreams are application state. It reads reachability from the reconcile report, not
  from the list: `GET /proxies` deliberately still returns the configured rows when the
  sidecar is unreachable, so only `POST /proxies/reconcile` can tell "no upstreams
  configured" apart from "xray is down" — two states that mean opposite things.
  ⚠️ **Xray's API is unauthenticated**; the sidecar must stay on the
  internal `app` network with no published ports. See `docker/xray/README.md`.
- **Transport failures are classified by phase, not by endpoint.** When no response
  arrives, `OutboundTransportError` carries `connect` (nothing was written — proxy
  handshake, DNS, TCP or TLS) or `inflight` (written, outcome unknown). Every ambiguous
  signal resolves to `inflight`, because on this API variant a duplicate post cannot be
  deleted and a DM cannot be unsent, so a wrong `connect` is unrecoverable while a wrong
  `inflight` only asks a person to check Instagram. Consumers in §8.
- **Dev webhook ingress:** public HTTPS tunnel (cloudflared) exposing core-api at
  `https://api.$DOMAIN`; webhooks don't reach localhost. Built and proven against a real
  Meta handshake 2026-09-05; setup, guards and pitfalls in `.devcontainer/README.md`.
  Ingress points at core-api's port directly, never nginx, so the public hostname carries
  `/api/v1` only and never the frontend.
- **No `sharp` dependency yet.** v1 accepts plain JPEG inside Meta's stated bounds and
  validates rather than converting (§8.1 decision 13), so no native dependency entered
  the image — the API reads JPEG dimensions from the file header itself.
- **Storage:** a publish-assets location Meta's fetcher can reach. **M5 does not settle
  this** — founder ruling 2026-08-07: S3 URLs and Meta access are a **production
  environment** concern, not a code one. `PublishAssetService` returns whatever public URL
  `S3StorageService` produces, so pointing publish assets at a reachable bucket is
  configuration. If Meta cannot fetch it, the planner reports `media_unreachable` with
  Meta's own words rather than guessing.

## 11. Retained Instagram milestone plan (not current launch order)

| # | Milestone | Content | Gate / proof |
|---|---|---|---|
| E2-M0 | Meta app audit + connection spike | audit the real app (access level, approved scopes, verification status — verify the founder's "API in hand" claim); OAuth connect our own page; webhook tunnel receiving live DM + comment events; echo reply inside window; one test image published via API | the MVP plan's Instagram-API spike questions answered **with evidence**; go/no-go on comments-webhook access level recorded |
| E2-M1 | Connector + conversation store | entities, idempotent ingest queues, unified inbox read API | 1 week of own-page traffic: zero missing vs the app inbox (E2-1); duplicates collapsed |
| E2-M2 | Operator console v1 — manual mode + policy kernel | send service (window / tag / private-reply-once / disclosure / rate cap), inbox UI, manual replies | operators run our pages from the console; out-of-window send provably refused; human baseline handling-time recorded |
| E2-M3 | Answer engine (later) | grounding, numeric-claim guard, handoff; qualification design revisited after learning | Future AI/HITL evaluation; not a prerequisite for staff-created leads |
| E2-M4 | Agency lead-management learning | agency-led capture, source evidence, responsibility, follow-up and E4-5 reports | Real handling and data-use evidence; no fixed qualification or E3-5 billing counter |
| E2-M5 | Post planner v1 ✅ **live proof 2026-09-21** | scheduled publish pipeline, calendar + compose, media→tour mapping (§8.1) | planner post 2 traversed dispatcher/worker, Meta fetched the public RustFS JPEG and returned native media/permalink |
| E2-M6 | Insights + planner analytics (P1) | insights snapshots, per-post performance + leads-per-post | real metrics visible for ≥10 published posts |

Backlog mapping: M1→E2-1, M2→E2-4/E2-5(enforcement), M3→E2-2/E2-3/E2-5, M4→E3-1/E3-2/E3-3/E3-6/E4-5 (E3-5 deferred),
M5→E2-9, M6→E2-10.

**Sequencing decisions:**
- **Console before AI (M2 before M3)** — manual mode is shippable value on its own
  (unanswered DMs are the pain), it records the human baseline phase 0 compares against,
  and drafts later drop into a send path whose policy enforcement already survived real
  traffic. Mirrors E1's "hand-written recipes before the generator".
- **Planner is parallel-track (M5 depends only on M0)** — it touches none of the
  conversation stack; run it alongside M1–M4 when there's a second stream, or after M4
  serially. It lands before agencies onboard so tier-1 context exists from their first
  planned post.
- **Policy kernel exists before any AI can send (inside M2)** — the enforcement point
  predates the thing it constrains.

## 12. Risks & open questions

- **Review and subscription readiness** — the live account subscription evidence in
  `docs/e2-state.md` supersedes the earlier publication-only blocker. Resolve the saved
  reference's comment-update inconsistency and prove the four approved journeys; app
  approval, grant verification and field delivery are independently checked.
- **Media reachability for publishing** — Meta must fetch assets from our storage;
  self-hosted RustFS may be unreachable from Meta's fetchers. **Reassigned 2026-08-07
  (founder): this is a production/deployment question, not a build one.** M5 ships the
  code path and a typed `media_unreachable` failure carrying Meta's own error; the
  fallback remains a reachable bucket for publish assets, applied as configuration.
- **Token lifecycle** — revocation (password change, deauthorize) must degrade loudly:
  account status `revoked`, operator notification, reconnect flow. A dead token
  discovered at send time is too late.
- **One-shot private replies** — comment→DM escalation cannot be retried; the console
  warns, and drafts for private replies deserve the operator's closest read.
- **Persian draft quality** — phase 0 measures edit-rate; tone presets per agency
  (E2-8) stay parked until the edit-rate data argues for them.
- **Webhook ops** — Live-mode app + public endpoint means a stable staging receiver
  early; a laptop tunnel is a dev tool, not an ops answer.
- **Open (product):** E2-9/E2-10 backlog sign-off; free-quota/pricing thresholds
  (unchanged, post-phase-0); operator concurrent-conversation capacity (console UX
  input, phase-0 observable).
- **Open (product):** what "post planning" grows into after v1 — templates/visual
  generation, best-time-to-post from insights, multi-account calendars — deliberately
  out of MVP; v1 is calendar + compose-from-tour + reliable scheduled publishing.


## 2026-10 agency lead-management learning phase

Scope is `../product/mvp.md` §2; `../tasks/README.md` owns sequencing. This section is
the implementation contract for approved work, not a claim of built functionality.

**Launch revision approved 2026-10-30:** production first launches without direct Instagram
access. Staff manually enter leads and explicitly accept incoming traveler requests from
public tour pages. The request intake/consent/notification contract belongs to
`e7-public-site.md`; task `021-traveler-tour-requests.md` owns its implementation. This
revision supersedes the earlier connected-first sequence in §11 and the 2026-10-01
inbox-before-lead-reference order. Manual records, follow-up, lead tour reference and
first-launch reports must work without an Instagram account, connection read or Meta
approval. Qualification remains deliberately unresolved.

Instagram capture, inbox integration and publishing extensions remain approved later
capabilities. Their production activation requires feature-demand evidence, independently
confirmed Meta approval and an explicit production availability decision. A historical live
probe or verified token is evidence about transport, not authorization to enable the
feature. The existing Instagram implementation/evidence below remains valid historical
context and is not a blocker for this first launch.

### Record and information capture

- A lead is one agency-owned follow-up matter. Creating it manually requires only a short
  identifying title. Contact name/details, source label, notes and additional information
  are optional. Use simple staff-named text key/value entries with stable entry IDs for
  additional information; no seeded travel fields, mandatory template, completeness score,
  questionnaire, custom form designer or agency-wide schema builder.
- Manual source labels and contact details are recordkeeping, not `AgencyChannel`
  connections. Keep capture method (`manual`, `traveler_request`, or later
  `instagram_conversation`) distinct from staff-entered source labels. No connector,
  delivery status or automatic transcript is implied for an unconnected source.
- A public traveler submission first creates a separate agency-scoped incoming request,
  not a lead. Staff accept or reject it deliberately; acceptance calls an idempotent
  agency-scoped lead command and creates exactly one linked lead. Keep factual request,
  tour, agency and submission-time source context through opaque references; viewing a
  tour, clicking contact or filling a form does not alone create/qualify/assign a lead.
  Acceptance has its own actor/time and is not a response. Duplicate/rejected requests
  remain request-intake evidence; they are never silently counted as accepted leads.
  The public form and request access/notification/removal behavior are owned by
  `e7-public-site.md`, not the platform's existing `AgencyInquiry` pipeline.
- After Instagram activation, one conversation may originate several independent leads.
  Each linked lead stores a staff-selected inbound message as its source anchor and the known account,
  conversation and media/tour evidence. The conversion action suggests the latest inbound
  message and lets staff select another. No identity merging or deduplication by phone,
  username or participant is introduced. A repeated creation request is idempotent, while
  an explicit new matter can be created from the same thread.
- The agency workspace is available without Instagram. Use `/dashboard/leads` and a
  lead detail at `/dashboard/leads/[id]`. Public requests carry their factual tour source;
  a manually entered lead may have none. Later activated Instagram sources link to the
  existing inbox/DM composer. Disconnection, an expired reply window or production
  Instagram unavailability never disables notes, assignment or recorded follow-up.
- The existing conversation's `sourceMedia` describes its original thread context. It
  is not proof that a later independent matter came from that same post/tour. Preserve
  that context under its own label; lead-specific media/tour attribution needs evidence
  for the selected matter and otherwise stays unknown.

### Responsibility and response evidence

- Acceptance/creation is not first response and cannot claim responsibility by itself.
  An optional explicit assignment is recorded as assignment; staff-reported contact uses
  the response action below. For public requests the platform observes submission and
  staff decision, not delivery of a phone call or an off-platform reply.
- When Instagram is activated, persist the authenticated actor when a panel send intent
  is created. Keep it through retries and webhook-echo reconciliation. Only a confirmed successful human
  response can trigger responsibility; opening a lead, drafting, failed/unknown sends,
  canned automation and unidentifiable native replies do not identify a first responder.
- A staff member can record an external response they performed. Store both its reported
  occurrence time and the recording time/actor, and label it staff-reported. This action
  can assign an unassigned manual lead to that member. It does not send a message.
- Assign the first evidenced responder once, atomically with the response activity. A
  lead starts unassigned if no responder is known. A user may explicitly assign/reassign
  to an accepted agency member; record who changed it and when. An explicit assignment
  (including clearing one) outranks later automatic claims. Other people's replies never
  silently replace an owner. If the owner leaves the agency, display unavailable-owner
  work for reassignment and preserve history; do not invent a routing fallback.
- In the later connected extension, each response can be attributed to at most one lead.
  When composing from a lead, carry that context into the inbox; when several leads share the thread,
  expose a selector and a no-lead option. Sending without lead context remains valid, but
  it cannot claim or update all linked leads. A single open lead may be preselected
  visibly. Never infer attribution to multiple matters from shared participant identity.
- When capture happens after a response, staff may explicitly select a prior confirmed
  response from the same conversation as evidence for this matter. Validate its relation
  to the source anchor and preserve its original time/actor. Do not infer this association
  from timing alone. Older messages without actor evidence remain unknown; creation is
  never backdated and the selected historical response is marked as retrospectively linked.

### Activity and follow-up

- Store durable, typed activity alongside each successful mutation from the first slice:
  creation, information changes, manual/observed responses, ownership changes, and later
  next-action and lifecycle changes. Include agency, lead, actor, occurrence/recording
  time, evidence kind and source IDs. Creation carries the then-recorded source label and
  capture method; close carries the then-recorded outcome label and a has-note boolean.
  Information edits carry changed field IDs/labels and operation kind. Preserve these
  metric facts from their first implementation without copying note/contact/value bodies.
  This is an ordinary domain activity table,
  not an event-sourcing platform or an external analytics dependency.
- Notes and optional information belong to the lead. A minimal `open`/`closed` lifecycle
  supports reopen and does not classify sales quality. A lead's next action is optional;
  when set it requires action text and may have a due time. Completing, rescheduling and clearing it leave distinct
  events. A due date never grants channel send permission or sends a customer message.
- Closing may carry an optional staff-authored outcome label and note. The UI may reuse
  labels the agency already entered but ships no won/lost/qualified presets. Closing
  cancels an outstanding next action explicitly; reopening does not silently restore it.
  Outcomes remain agency-reported and are not proof of payment, booking or qualification.
- Assignment to another person earns one in-app notification to that person; self-claims
  and no-op retries do not. Due/overdue work is visible in the lead list. Off-platform
  reminders and background reminder jobs are outside this phase. The notification model
  in `notifications.md` continues to own delivery behavior.
- Writes use a dedicated `LEAD_WRITE` capability available to existing agency owners and
  members; read access follows agency read. Responsibility is work metadata, not a new
  role or a restriction that hides a colleague's leads.
- Lead removal covers readable information, notes, contact data and notification copy/
  references. A manual lead has its own internal verified-request removal path; public
  request removal composes with its exactly-one accepted lead without retaining request
  messages in activity payloads. The later connected extension composes this coverage with
  verified-participant removal. Retained non-content evidence must not leak erased values,
  and erased rows do not reappear through acceptance/conversion retries or report drill-down.

### First-launch measurement

Use the same aggregate service for agency reporting and an admin-only report. Agencies
see only their data; platform staff see per-agency/combined structural aggregates and
source/outcome labels, not contact values, request messages, notes or transcripts. These
labels are agency-authored terms, not globally comparable quality or sales categories.

- Keep discovery views/clicks/contact intents, submitted traveler requests, accepted/rejected
  request decisions and lead creations distinct. Optional existing Clarity events may
  describe traffic intent, but they are not a persisted request or in-app reporting
  denominator. Missing traffic measurement is unavailable, not zero contacts. A phone/site
  click does not establish a call, response, customer identity or sale.
- Report period request submissions, period acceptance/rejection decisions, manual lead
  creations and accepted-request lead creations separately. Use source/capture method and
  recorded-time boundaries `[from, to)`. One request's acceptance creates one linked lead;
  retries, response edits and lead reopen/close cannot inflate demand or creation counts.
  Period decisions may concern older requests; do not divide them by a different period's
  submissions and call the result an acceptance or sales conversion rate.
- Current pending request counts and open/unassigned/unavailable-owner/overdue lead counts
  are explicitly a current snapshot, even with a historical activity period selected.
  Rejected/submitted requests are not overdue leads. Source filters can narrow current
  work; time filters do not claim a reconstructed historical backlog.
- Show recorded staff responses, distinct leads acted on, next-action completions/
  reschedules/cancellations and close/reopen actions. Separate staff-reported external
  activity from server-observed submission/acceptance. Outcome labels remain raw agency
  reports. Acceptance or a recently entered response note is not observed customer contact.
- Preserve non-content source-at-creation, decision, actor and occurrence/recording-time
  evidence prospectively from the first mutation. Show observation coverage rather than
  reconstruct missing history from current state. Erased readable data is excluded.
- The first launch does not report response latency, qualified-lead/billing counters,
  employee rankings, active work-time estimates or verified sales conversion. A public
  request has a real submission timestamp but no observed outgoing reply channel; manual
  "I responded" times remain staff-reported. Manual capture selects a subset of demand.

### Deferred measurement

The previously approved richer learning analysis remains a later increment; this section
preserves its contract rather than requiring it for the no-Instagram launch. Implementation
needs its own scheduled hand-off when sufficient evidence exists.

- Evidenced first-response latency requires a known inbound source anchor and a confirmed
  response explicitly attributed to the matter. Show the creation cohort, median,
  eligible sample size and unknown/excluded count, evaluated at report time. Exclude
  unknown, negative or contradictory pairs; manual response timestamps form a separate
  staff-reported series. A retrospective source association retains the original response
  time and later linking time rather than looking like an immediate new response.
- Compute combined medians from eligible samples, never by averaging agency medians.
  Unanchored manual records have no response latency. An accepted public request does
  not acquire one merely because submission and acceptance times are known.
- Outcome-recording coverage uses distinct leads with a close event in the period and
  label/has-note evidence on their latest such close. Later corrections/reopens do not
  rewrite that event; repeated closure creates no new lead. Report raw agency labels,
  never a universal verified-sales conversion rate.
- Optional-information adoption counts distinct creation-cohort leads currently carrying
  non-empty staff-named values and period creation/edit/removal events. Preserve stable
  entry IDs through renames; group Unicode-normalized/trimmed labels inside each agency
  without inferred synonyms or cross-agency unification. Recording or viewing fields is
  not proof of usefulness, necessity or completeness; use pilot conversations to interpret
  the evidence. Admin aggregates expose field labels/counts, not values.
- Keep observations' start and evidence coverage explicit. No fictional historical
  backfill, duplicate-person inference, score, employee leaderboard or extra analytics
  provider is introduced by reviving these views.

### First-launch report implementation (2026-11-11)

`LeadReportService` (`apps/core-api/src/lead/lead-report.service.ts`) is the one aggregate
behind `GET /lead-reports` (agency-scoped, `AGENCY_READ`; the agency comes from membership
and no parameter can name another) and `GET /admin/lead-reports` (platform `admin`,
optional `agencyId`). The PWA surfaces are the Report tab at `/dashboard/leads/report` and
`/dashboard/lead-learning`.

- **Period.** `from`/`to` are UTC instants for `[from, to)` over recording time, at most
  367 days. The client derives them from the viewer's calendar days (presets 7/30/90 or a
  picked range) and shows both the local and the UTC boundaries.
- **Sources of truth.** Request counts read `traveler_request_transition` kinds
  (`received`, `accepted`, `rejected`, `restored`). Lead counts read `lead_activity` rows,
  and creations are split by the lead's capture method. A response counts at its recording
  time. A reschedule is a `next_action_changed` row with `rescheduled=true`. "Leads worked
  on" counts distinct leads with any activity. Source-at-creation is the `created`
  activity's `sourceLabel`, and both the source filter and the source breakdown use it.
  Outcome rows group `closed` activities by the label they carried. Erased leads and
  requests are excluded from every count.
- **Filters.** `captureMethod` and `source` narrow leads. A `source` filter or
  `captureMethod=manual` leaves requests out of scope: they come back `null`, which the UI
  shows as "not in this filter", never as zero. A creation measure the capture filter
  excludes is also `null`. The admin may filter by source only with an agency selected.
- **Coverage.** Each stream's observation start is the earliest platform-wide row in its
  history table. The state is `complete` if that start is at or before `from`, `partial`
  if it falls inside the period (the UI shows the date), and `unobserved` if it is at or
  after `to` or no row exists. An unobserved stream returns `null` period measures. The
  current snapshot ignores dates and coverage.
- **Current snapshot.** Pending (non-erased) requests, plus open leads: unassigned, owner
  without an accepted agency membership (the workspace's rule), and next action due
  before now. Agency tiles link to the lead and request lists, which honor `status`,
  `responsibility`, `followUp` and request `status` query parameters. Source and capture
  filters do not carry over to the lists, and the page says so.
- **Admin shape.** Label breakdowns (`sources`, `outcomes`, `sourceOptions`) are returned
  only for a single agency. Without one, `agencies[]` gives each agency's period/current
  counts, computed by the same grouped queries that are summed for the totals, so admin
  and agency numbers agree at identical scope. No response carries a title, contact,
  request message, note or entry value.

### Manual lead workspace implementation (2026-11-11)

`apps/core-api/src/lead/` owns `LeadEntity` and `LeadActivityEntity`; the PWA workspace is
`/dashboard/leads` and `/dashboard/leads/[id]`. Reads require `AGENCY_READ`, every write
`LEAD_WRITE` (owners and members). Agency and actor always come from the authenticated
request; another agency's lead reads as `lead.not_found`.

- **Commands and idempotency.** Create, information edit, recorded response and
  assignment each carry a client UUID `requestKey`, stored unique on the activity the
  command writes. A repeated key is answered from the first result. A key reused for
  another agency, lead or command kind is refused with `lead.request_conflict`, and a key
  whose lead was erased answers `lead.not_found`. A no-op edit or assignment writes no
  activity. Side-effect activities, such as the automatic claim beside a response or an
  explicit owner chosen at creation, carry no key.
- **Responsibility.** Commands on an existing lead lock its row (`FOR UPDATE`) before the
  replay check. The lock query must not join `owner`: after a lock wait Postgres re-reads
  only the locked row, so a joined owner comes back stale and a second first claim would
  succeed. `ownerDecisionExplicit` records that someone assigned or cleared the owner; a
  response claims only while the owner is null and that flag is false. An unavailable
  owner is one without an accepted membership; it is computed at read time, never
  rewritten.
- **Information.** An edit's `entries` is the complete list. Entries keep server UUIDs,
  so a rename stays the same entry. An unknown id is refused (`lead.entry.stale`) rather
  than re-created, and labels must be unique per lead after NFC/trim/case folding. Edit
  activities store field, operation, entry id and the label at that time, never values.
  Creation stores capture method and the source label.
- **Creation seam.** `LeadService.create` is the manual command. `LeadService.buildLead`
  is the same creation step without its own transaction: traveler-request acceptance calls
  it while holding the request lock, so the lead and the decision commit together. The
  `created` activity of such a lead carries `captureMethod=traveler_request` and
  `travelerRequestId`. `LeadDetail.sourceRequest` exposes that request id and its tour.
  Contract: `e7-public-site.md` §Traveler request implementation.
- **Erasure.** `LeadDataRemovalService.eraseLead(agencyId, leadId)` is the internal
  verified-request primitive. It has no HTTP route. It clears title, contact, source,
  notes, entries, next-action text and outcome label/note, and sets `erasedAt` (hidden
  from every read and command). It strips source, entry and outcome labels from activity
  details. In the same transaction it reduces matching `lead_assigned` notification
  metadata to `{leadId, erased}`, so the bell falls back to the stored generic message.
  Keys, kinds, actors, action ids and times remain. A lead accepted from a traveler request
  erases that request in the same transaction, and `eraseTravelerRequest` erases its lead.
- **Next action.** A lead has at most one, identified by `nextActionId`, and editing
  keeps the id. Text is always required; `dueAt` is optional. An `allDay` action is due
  at the end of the chosen day in the setter's zone. Set/edit, complete and clear commands
  name the action id they were opened on. A mismatch is refused
  (`lead.next_action.stale`), so a stale form never completes or overwrites another
  action. Activities keep action id and schedule, plus the replaced due time and the
  rescheduled/text-changed flags on a change, but never the text. Next actions require an
  open lead (`lead.closed`).
- **Follow-up views.** The list takes `status` (`open`/`closed`/`all`; the PWA defaults
  to open) and `followUp` with the viewer's IANA `tz`. `overdue` means the due instant has
  passed. `due_today` means due from now until the viewer's next midnight. Both force
  open leads, so undated and closed leads are never due. Due views sort by due time.
- **Lifecycle.** Close takes an optional outcome label/note and refuses an
  already-closed lead (`lead.already_closed`). A pending action gets its own
  `next_action_cancelled` event before `closed`. Reopen never restores the action. The
  current outcome is kept across reopen and pre-fills the next close. `outcome_corrected`
  is its own kind and only valid while closed. Close and correction events store the label
  and `hasNote`, never the note. Outcome suggestions are this agency's distinct labels.
- **Assignment alert.** An explicit assignment to someone other than the actor, or an
  explicit other owner chosen at creation, sends one in-app `lead_assigned` event via
  `AgencyNotifier`. It goes out after the transaction commits and never on a replay. The
  stored message is generic; `leadTitle`/`actorName` sit in metadata for rendering in
  the reader's language. Self-claims, response claims, clears, no-ops and refused
  assignments send nothing, and nothing is escalated.

## 2026-10 manual tour reference

Product scope is `../product/mvp.md` §Manual tour reference (E2-11); the task queue owns
sequencing. Founder decisions on 2026-10-01 retain **viewing only**, without response
preparation or saved selection. The 2026-10-30 launch revision makes lead detail the
first complete consumer and owner of the scoped tour read contract (task 012), following
manual follow-up. The inbox consumes it later (task 011) after connected capture and
production activation. Neither Meta approval nor an Instagram workspace is required to
inspect tours from a manual lead.

### Employee flow and context

- Provide "Tour information" in lead detail for the first launch, including closed
  manual leads and accepted public-request leads. It opens search and detail in place.
  A later activated inbox adds the same entry in selected DMs, including without a lead;
  expired reply windows restrict sending, not the agency's tour reads. Production Instagram
  unavailability never hides the manual lead reference or triggers connection reads.
- Search only the acting agency's tours using the existing title/destination/origin/hotel
  query. Default to active tours by nearest departure; reuse capacity filtering and an
  explicit closed-tour view for older enquiries. Unknown dates/capacity stay visible and
  labelled. Paginate through the matching inventory instead of searching only loaded rows.
- Result rows show identifying title/route, dates, price context, capacity and hotel-option
  count. Opening an option shows that option's own facts, without mixing the cheapest
  price with a different hotel/room. Looking at a tour is a temporary view, not selection
  for a lead, booking, quote or sales recommendation.
- At desktop widths that support two useful panes, retain the conversation/lead beside
  the reference. In the inbox, temporarily replace the conversation-list pane with the
  tour pane instead of squeezing a third column into the existing narrow main area.
  Return restores the list/filter/scroll and selected conversation. On narrow screens,
  use the existing accessible modal/sheet pattern with an explicit return control;
  keep the parent mounted and its work intact. Search → tour → options has a reversible
  back path. Closing restores focus to the trigger.
- Preserve the conversation draft, send request key, selected lead, loaded message
  history and scroll; preserve unfinished notes/fields/next-action edits on a lead.
  Merely opening/closing the reference never submits a form. Clear transient tour state
  when the acting agency or parent conversation/lead changes; no localStorage persistence.
- A lead accepted from a public request may offer a shortcut to that request's stored
  source tour, labelled as request context and rechecked through the scoped detail read.
  Without such evidence, manual leads start with search. Do not save a new source relation
  from a viewed tour. Later, a verified Instagram source-to-tour relationship may offer
  "Tour from the source post" as a shortcut using the same scoped read. Conversation origin stays labelled as
  thread context, not the current lead's acquisition source. Unlinked/free-form posts,
  manual leads or absent evidence start with search. Do not infer a match from messages,
  titles or staff-entered lead fields, create mappings, or depend on the planner tour picker.

### Information and truthfulness

Use the agency projection (`MyTour`), not admin/raw extraction responses. Extend its
read-only fields and add `GET /tours/me/:id` through the existing scoped getter. List and
detail use the same projection; unknown/foreign/deleted IDs do not leak another agency's
tour. The detail remains readable for a source-removed or departed tour with its warning.
This is agency read access, independent of `TOUR_WRITE`, `LEAD_WRITE` or send eligibility.

Show decision facts in this order, progressively revealing longer sections:

1. Identity/route, departure and return dates (raw source date text when unparsed), nights,
   and tour capacity. Do not infer a return date, flight schedule or remaining seat count.
2. Hotel/room options, each with hotel name/stars, room basis, stated flight type,
   amount, currency, **its own price basis**, capacity and any human confirmation time.
   Preserve option order. A tour-level flight may be labelled as shared when an option
   has no override; do not substitute a tour-level price/basis for missing option facts.
3. Stored services and existing photos, plus the source link and the public tour link
   only when `listedPublicly` is true. Missing services do not mean "none included".
   Missing visa/baggage/refund/child-price terms are not supplied from generic knowledge.
4. Source/manual provenance, source-presence warning, last source observation when there
   is a reread source, record update time, and capacity-confirmation time separately.
   None of these is a price-valid-until date or a promise of live availability. A recently
   fetched API response must not look like a recently verified price.

Stored fields currently missing from the agency projection are `services`, source
observation time, and option `flightType`/`priceBasis`; expose them with the same explicit
unknown semantics as existing facts. Manual records have no crawl-observation label.
Missing price/basis/capacity must remain visible, including zero/absent distinctions already
represented by the source. No price conversion, per-person multiplication, discounts or
reservation promise is introduced. If options exist, their own prices are authoritative
for this view; do not display a cross-currency or cross-basis aggregate as one quote.
A headline range may summarize comparable option prices only, labelled as a range; with
incomparable units show "See option prices". Tour capacity and option capacity remain
separate so a conflicting recorded state is visible rather than silently reconciled.

On open/refresh, revalidate the selected scoped tour; show loading/error/missing-record
states and a retry without clearing parent work. Stale cached facts must be labelled
while refresh fails, not silently presented as just checked. This does not trigger a
crawl, update capacity or implement inventory locking.

### Boundaries and reuse

The first complete slice is lead-detail reference and its tour read contract. Keep new
reference UI/API/types inside the leads domain initially. When an actual second consumer
(inbox reference or planner reads) needs the same code, move only the genuinely reused
UI/API/types/formatting into existing app shared locations. Each parent retains its own
draft and navigation; a planner chooser must not turn the reference into saved selection.
Do not import domain-private `my-tours` components or make the management card (with its
capacity/edit actions) the reference surface.

There are no copy/insert/share controls, generated summaries, templates, AI calls, saved
tour/option shortlists, lead fields, response/ownership activities or usage analytics for
viewing. Ordinary browser text selection is unchanged. Management edits stay in My tours;
new transport capabilities and comment-composer integration are outside this slice.
Automated handoff detection is deferred; existing lead responsibility/reassignment remains
the employee workflow. Future persistence or reply assistance requires a separate decision.

### Lead reference implementation (2026-11-11)

The reference lives in the leads domain (`leads.component.tour-reference.tsx`,
`leads.tour.*`) and reads only `GET /tours/me` and `GET /tours/me/:id` (contract in
`e4-agency-shell.md` §2.7). It writes nothing: viewing creates no activity, selection,
source relation or lead change.

- **Where it opens.** Lead detail has "Tour information" for every reader, including on
  closed leads. At ≥1280px it is a side pane: next action, owner and contact narrow to the
  start column and history hides, using class changes only, so nothing in the lead
  remounts. Below that it is the shared modal as a sheet. The information and next-action
  edit modals carry their own entry, which opens a nested sheet above the form. This is
  how unsaved edits survive, because those edits live in modals. Closing returns focus to
  the trigger.
- **State.** Search/page/filter/selected tour sit in page state scoped to
  `agency:lead`. Reopening for the same lead returns to the same place; a lead or agency
  change starts over. Nested references keep their own state. Nothing is persisted.
- **Search.** Agency query over title/destination/origin/hotel (including option hotels),
  active/closed view, capacity filter, nearest-departure order, server pages of 10 through
  limit/offset.
- **Truthfulness.** With options, the headline is a range only across options with one
  currency and one known basis. Otherwise it says "see each option's price", and a single
  priced option shows its own price. A tour-level price is used only without options.
  Each option shows its own price, currency, basis, flight (a tour flight is labelled as
  the tour's) and capacity with its confirmation time. Tour and option capacity are shown
  separately, with a warning when they disagree. Departed, source-missing/removed and
  reconfirmation warnings appear. Observation, record-update and capacity-confirmation
  times are listed separately, with a note that none is price validity.
- **Freshness.** Detail revalidates on every open. When a refresh fails over a cached
  answer, the answer is labelled with the time it last loaded. A 404 shows recovery
  without touching lead work.
- **Source shortcut.** A lead accepted from a traveler request offers "Requested tour",
  which opens the reference on that tour through the scoped detail read. It is labelled as
  request context and is hidden when the tour was deleted. Manual leads start with search.

## 2026-09 review increment

**Approved 2026-09-07; connection health, comment workspace and manual DM implemented;
live manual-inbox send proof and review-evidence work remain.** The 2026-10-30 launch
revision defers production activation until feature-demand evidence, Meta approval and an
explicit availability decision. Preserve this work and its live evidence; it does not gate
the first manual/public-request launch.
Deliver an agency-facing publishing, comment-management and manual-DM product for four permissions. Scope is owned by
`../product/mvp.md` §2; task order/status by `../tasks/README.md`. AI drafts, lead
qualification, Insights and Human Agent are later work. Approval is an external outcome;
this increment produces verifiable behavior and submission evidence.

### Permission target and source limitations

| Dashboard permission | Agency use / evidence |
|---|---|
| `instagram_business_basic` | Login, consent and connected account identity |
| `instagram_business_content_publish` | Compose photo/caption/hashtag, scheduled feed publication, permalink |
| `instagram_business_manage_comments` | Read comments, public reply/delete, existing keyword private reply |
| `instagram_business_manage_messages` | Receive customer DM, display conversation, send manual reply, native receipt |

The latter three depend on basic according to the founder-supplied
[Permissions Reference snapshot](../discovery/meta-permissions-reference.html).
The saved source is tracked in the repository; preserve it unchanged. Its upstream is
[Meta Permissions Reference](https://developers.facebook.com/docs/permissions).
The comments row contains publishing prose and asks for create/update/delete in the
screencast. The endpoint reference documents update as hide/unhide, not text editing.
The supported first UI stays reply/delete; acceptance of that narrower screencast remains
a submission clarification, not an instruction to invent editing.
The saved messages row does not mandate a custom inbox. Insights and Human Agent do not
appear in this snapshot; absence here is not evidence that they do not exist.

The [Meta-owned Private Replies guide](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api?entity=request-23987686-af579d08-121e-4897-8f45-5fd41ace49df)
lists basic + comments for the one reply addressed to `recipient.comment_id`. Ordinary
DM is a separate contract. The findings below record source/version limitations; the four-scope target includes messages because the
approved increment adds ordinary DM, not because a private reply necessarily needs it.

Use Instagram Login scope names, not Facebook Login/Page permissions. Account webhook
fields for this increment are `comments` and `messages`; the connection task owns
per-account subscription and read-back. App-level field selection is operational setup.
Future Insights adds `instagram_business_manage_insights`; future extended human support
adds the separately approved Human Agent feature. Neither is requested in this increment.

### Agency UX and extension boundaries

- Connection settings remain under Agency. Show capability health for publishing,
  comments and DMs with owner recovery actions; do not expose app-review jargon in
  everyday screens or present assumed grants as verified.
- The account stores OAuth grant source/time, token identity-check state/time and the
  latest `subscribed_apps` read-back independently. Connect subscribes only fields backed
  by verified grants; repair revalidates identity and retries/read-backs subscriptions
  without replacing a grant. A subscription outage leaves publishing usable, while an
  identity-check outage is explicitly unknown for every capability. Existing rows with
  no verified grant provenance require reconnect.
- One `/dashboard/inbox` entry (“صندوق پیام” / “Inbox”) contains Comments and Direct
  messages as they land. Direct messages becomes the default when implemented. Inbox
  replaces Profile in the agency mobile bar; Profile remains in the drawer/account
  navigation. Desktop list/detail becomes a context-preserving detail route on mobile.
- The first comment surface covers planner-published posts. Planner links into the
  selected post's comments. Public replies and automated private replies have visibly
  different outcomes. Reply/delete are supported only after their API contract is
  confirmed; never implement fake edit by deleting and recreating.
- Direct messages initially support text, local history and manual replies during the
  valid response window. Unknown send outcomes never become success or automatic retry.
  Unsupported incoming attachments have an explicit placeholder.
- Add stable account/participant/message/media identifiers and optional existing tour
  relationships; do not infer attribution from usernames. These real data relationships
  support later AI drafts and leads without adding unused abstractions or empty panels.
- Comment and DM data belong in an `engagement/` backend module; `instagram/` owns Meta
  transport and `publishing/` keeps its existing unique private-reply claim. Extend the
  email-based deletion handling with an internal data-removal service/procedure for
  newly stored text and participant data. Minimal comment-ID claims remain to prevent
  duplicate sending after replay. Do not introduce a public callback solely for review
  or assume the instructions page proves operational handling.
- Agency owners and members can operate via an explicit engagement write capability;
  suspension keeps reads but refuses sends and deletion. Privacy and account isolation
  are part of the behavior, not a reviewer-only mode.

### Comment workspace implementation (2026-09-21)

`apps/core-api/src/engagement/` owns account/agency/media-scoped comment rows and the
list, refresh, public-reply and delete policy. `src/instagram/` remains the Graph
transport. Signed webhook ingestion and explicit refresh converge on the globally unique
Instagram comment ID; media outside planner-owned `PublishedMedia` is ignored. A public
reply is first stored as a request-keyed intent. A confirmed Graph result adds its
Instagram ID; an ambiguous outcome is never silently retried. Confirmed deletion clears
comment text and participant fields and leaves the minimum media/account/comment tombstone.

The PWA exposes `/dashboard/inbox?tab=comments`, links published planner posts into their
selected detail, and renders All / Needs reply. Needs reply closes only on a recorded
public business reply; a private automation outcome is shown separately. Inbox replaces
Profile in the agency mobile bar, while Profile remains available from account navigation.
Owner and member roles receive `ENGAGEMENT_WRITE`; suspended agencies retain the read
routes but the shared suspension guard refuses refresh, reply and deletion.

**Live test-account proof — 2026-09-21:** planner post 2 published as native media
`17974763684930452`. A signed replay of its authorized secondary-account test comment
converged on the stored row, read the verified creation timestamp, claimed once and sent
the configured private reply; the account holder confirmed native receipt. A public reply
then returned an Instagram ID and appeared in Graph refresh. Meta confirmed deletion of
the top-level test comment, the next refresh returned no remote records, and the local row
became a text/author-cleared tombstone. The R4 exercise subsequently cleared the private
send identifiers/snapshot and related public-reply text while retaining the replay claim.

### Manual DM inbox implementation (2026-09-21)

`ConversationEntity`/`MessageEntity` join `EngagementCommentEntity` in
`apps/core-api/src/engagement/`; `src/instagram/` gained only a parallel `messaging[]`
extractor on the existing signed webhook receiver and an ordinary `sendText` transport
beside `sendPrivateReply`. A new `instagram-message` Bull queue mirrors
`instagram-comment`'s "ack fast, one job per event, dedup by id" shape, with the
processor persisting before any policy decision, exactly like `ingestWebhook` for
comments.

Every messaging event — real inbound, an outgoing echo of our own send, or a
self-test artifact (`sender === recipient`, dropped at extraction) — converges on the
unique `platformMessageId`. Only a verified, non-echo customer-direction timestamp may
move a conversation's `latestInboundAt`, and only forward: a future timestamp is
rejected outright, and a late or duplicate delivery can never move it backwards. The
24h response window (`RESPONSE_WINDOW_MS`) is computed from that stored fact alone, and
is rechecked at send time alongside account connectivity — never cached from an earlier
read. An operator send is a request-keyed intent identical in shape to the public-reply
claim: `OutboundTransportError`'s `connect`/`inflight` phases map to `FAILED`
(retryable, offer manual retry) and `UNKNOWN` (never auto-retried) respectively.

Comment-origin linking uses only a confirmed account-scoped match: at conversation
creation, the participant's IGSID is looked up against existing top-level customer
comments for the same account, and the resulting `PublishedMedia`/comment-id relation
is stored once — never refreshed by username guessing, and a miss stays permanently
unlinked (`docs/engine/e2-engagement-agent.md` §"Agency UX and extension boundaries").
`EngagementDataRemovalService.eraseParticipant` was extended in place: message text and
conversation preview clear on request, while `participantId`/`platformMessageId` are
kept as the same kind of replay/routing claim `igCommentId` already is for comments.

The PWA's `/dashboard/inbox` gained a real two-tab switch (Direct messages is now the
default, per the decided UX; comments remain reachable via `?tab=comments` and the
planner's existing deep link). The conversation list offers All / Needs reply /
Awaiting customer; the thread composer shows a live relative-time countdown with a
precise tooltip, disables with a stated reason after expiry or a disconnected account,
and renders an explicit placeholder for an attachment-only event instead of an empty
bubble. Per-conversation drafts and the pending send's request key are held in memory,
scoped to the signed-in agency, and reset when the acting agency changes.

**Local verification — 2026-09-21:** signed test webhooks (matching the fixture shape)
exercised inbound ingestion, echo convergence, a future-timestamp rejection, an
already-expired window, and an attachment-only placeholder against the running
devcontainer stack; a real send attempt through the unconfigured outbound proxy
produced a genuine `connect`-phase failure, and a same-request-key retry converged on
the same message row rather than duplicating it. This is local/simulated evidence, not
the brief's own required live-authorized send and native-receipt proof, which remains a
founder-owned follow-up gate (§"Remaining evidence gates").

### Review evidence contract

Capture real agency UI, relevant API outcomes and matching native Instagram results;
fixtures alone prove neither permissions nor delivery. Record the four per-permission
walkthroughs and a redacted messaging cURL example with placeholders. Keep credentials
and raw tokens out of scripts, screenshots and repository files. Check deployed login,
contact details, privacy/deletion handling and Business Verification/access status as
separate operational facts. Prepare material for founder submission; no claim that
screencasts guarantee approval. The final evidence brief owns completion checks, and
unresolved mandatory review wording remains an explicit submission blocker.


### Meta contract findings — checked 2026-09-15

**Evidence boundary.** Documentation research only: no token inspection, Graph API calls,
subscription mutation, live send/delete, dashboard approval inspection or mailbox access.
Current transport in `instagram.publish.service.ts` and `instagram.messaging.service.ts`
is pinned to `https://graph.instagram.com/v21.0`; OAuth exchange/profile endpoints are
unversioned. The retrieved current guides show **v25.0** examples, and the general webhook
reference defaults to **v26.0**. They establish current documented operations, **not tested
v21.0 compatibility**. Keep v21.0 until an explicit migration decision; where the table
below lacks version-specific evidence, dependent readiness remains blocked. Do not treat a
URL with a version suffix as proof that the returned page actually selected that version.

Primary guides were fetched directly from Meta with `?locale=en_US` after the browsing
reader failed on several URLs. No third-party mirror supplied the contracts. The saved
Permissions Reference was also parsed locally; its SHA-256 is
`e5d985188b39635eff7a01efa53019e052f51df3d8d1256455a1e5d0327edd4f`.

#### Source register

All entries checked 2026-09-15. Links use Meta's current documentation routes. Source
numbers below identify exact evidence, not a claim that a live request was performed.

| ID | Primary source | What it establishes / limitation |
|---|---|---|
| C1 | [Comment Moderation](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/comment-moderation/) | Both login variants explicitly separated; list/reply/delete plus hide/unhide; v25.0 examples |
| C2 | [IG Comment](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-comment/) | Read fields; updating is hide/unhide; delete returns success; has contradictory token prose noted below |
| C3 | [IG Comment Replies](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-comment/replies/) | Read replies and create reply with message text |
| M1 | [Private Replies](https://developers.facebook.com/documentation/instagram-platform/private-replies/) | Login-specific scopes, recipient.comment_id, response IDs, one reply and time windows |
| M2 | [Send Messages](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api/) | Instagram Login ordinary send, recipient.id, response IDs and 24-hour window |
| A1 | [Business Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login/) | Short-lived exchange returns actual granted permissions; response example is data array + comma-separated permissions |
| A2 | [Get Started](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started/) | Read /me?fields=user_id,username; does not document grant enumeration |
| W1 | [Setup Webhooks Subscriptions](https://developers.facebook.com/documentation/instagram-platform/webhooks/) | Account POST subscribed_apps, field permissions, success response, notification timestamps; v25.0 examples |
| W2 | [Instagram webhook reference](https://developers.facebook.com/docs/graph-api/webhooks/reference/instagram/) | General field schema; returned version is v26.0, not v21.0 |
| W3 | [Instagram Messaging webhooks](https://developers.facebook.com/documentation/business-messaging/instagram-messaging/webhooks/) | messaging array / mid / is_echo examples, but prerequisites are Facebook Login scopes; do not silently import as a verified Instagram Login v21.0 contract |

#### Operation matrix

In this table **B** = `instagram_business_basic`, **C** =
`instagram_business_manage_comments`, **M** = `instagram_business_manage_messages`.
Paths are relative to `https://graph.instagram.com/{version}` unless stated otherwise;
use the connected account's Instagram User token. Request/response shapes are normalized
summaries; source examples are not all valid copy-paste JSON.

| Operation | Required scopes | Request → relevant result | Evidence / implementation decision |
|---|---|---|---|
| List post comments | B + C | GET /{media-id}/comments → data[{id,text,timestamp}], paginate returned cursors | C1; request only supported fields, scope media to connected account |
| Read one comment / author | B + C | GET /{comment-id}?fields=id,text,timestamp,from,media,hidden → selected fields; from has id/username | C2; use actual creation timestamp for private-reply eligibility |
| List public replies | B + C | GET /{comment-id}/replies → data[{id,text,...}] | C3; paginate and reconcile with own outgoing IDs |
| Reply publicly | B + C | POST /{comment-id}/replies with message=<text> → {id:<reply-id>} | C1/C3; this creates a reply, not an edit |
| Hide / unhide | B + C | POST /{comment-id}?hide=true or false → {success:true} | C2; documented update. Out of approved first workspace scope |
| Delete comment | B + C | DELETE /{comment-id} → {success:true} | C1/C2; non-live media owned by connected account only; permission failure stays visible |
| Edit comment text | No documented operation established | No prescribed request | C2 Updating only documents hide/unhide. Omit edit; never emulate by delete/recreate |
| One private reply | B + C | POST /{ig-id}/messages with {recipient:{comment_id},message:{text}} → {recipient_id,message_id} | M1; keep both IDs as strings. One attempt per comment; post/reel within 7 days of creation; Live only while live, outside this release |
| Ordinary text DM | B + M | POST /{ig-id}/messages with {recipient:{id:<IGSID>},message:{text}} → {recipient_id,message_id} | M2; user must initiate; reply within 24 hours of their message. No Human Agent tag |
| OAuth grant evidence | Login requests target scopes | POST https://api.instagram.com/oauth/access_token, existing client_id/client_secret/grant_type=authorization_code/redirect_uri/code → documented data[0].{access_token,user_id,permissions:<CSV>} or live-observed top-level {access_token,user_id,permissions:[...]} | A1 + authorized reconnect evidence; parse authenticated response, never copy requested scopes into grants |
| Subscribe account | B+C for comments; B+M for messages | POST /{ig-id}/subscribed_apps?subscribed_fields=comments,messages → {success:true}; /me is also documented | W1; app-level configuration is a different layer |
| Read subscription state | Live-proven on the authorized test account | GET /{ig-id}/subscribed_apps returned data[{id,subscribed_fields}] after POST | R1 resolved for the selected implementation; app-level subscription remains separate |
| Recheck grants on existing token | No verified enumeration/debug request established | No reinspection request prescribed; token validity and subscription read-back remain separate checks | R2 resolved by requiring reconnect for any unverifiable pre-launch connection |

C2's delete paragraph says a token from the comment creator, whereas its limitations and
C1 constrain moderation to the owner of the media. **Product decision:** only moderate
planner posts owned by the connected agency; validate that account's token in later live
proof. Never attempt deletion on third-party media based on authorship. This doc wording
conflict is not evidence that arbitrary comment authors can delete through our app.

**Grant parsing decision:** accept A1's documented single `data[0]` token record and its
comma-separated `permissions`, plus the top-level record with a permissions array that
the authorized reconnect returned on 2026-09-19. The earlier documentation-only decision
to reject that shape is superseded by live evidence. Validate one unambiguous token
record; trim and deduplicate scope names, and fail the connection when grant evidence is
missing, multiple or malformed. Keep token and grant provenance together, including check time. The token
response's numeric user_id must not replace the existing string identity from /me.
An omitted scope is missing/not granted, not proof the user explicitly declined it. No
reconnect or subscription success may automatically promote unrelated scopes to granted.

**Authorized reconnect evidence — 2026-09-19:** `veravoy_com` completed the corrected
OAuth flow through the public callback. The token endpoint returned the live top-level
shape above; the requested URL contained exactly the four target scopes, while Meta also
reported the account's previously held Insights grant. The product neither requests nor
uses that extra grant in this increment. The account GET and owner repair APIs then
verified token identity, read back `comments` and `messages`, and reported publishing,
comments and messages ready. Repair preserved account row 2 and the verified grant time,
confirming that the recovery operation did not replace the account or grant.

#### Webhook ingestion and response-window decisions

- W1 defines `entry.time` as **notification emission time**, not the triggering change's
  creation time. The receiver therefore does not put it on the normalized comment event.
  Ingestion persists the event, then reads the comment node and stores C2's `timestamp`.
  If that read cannot establish creation time, the comment remains available for manual
  handling but private automation refuses before consuming a send claim.
- Instagram Login comments use `value.id`; the Facebook Login example uses
  `value.comment_id`. C1's displayed Instagram envelope is abbreviated/malformed and
  cannot alone validate the current `entry[].changes[]` envelope. W2 does not settle the
  v21.0 wire format. Preserve existing verified fixtures and require version-specific
  or signed test-account evidence before asserting complete envelope compatibility.
- The ordinary-message candidate is object=instagram, entry[].id, entry[].messaging[]
  with sender.id, recipient.id, timestamp, message.mid and optional text/attachments.
  W3 shows millisecond timestamps and message.is_echo, but uses Facebook Login
  prerequisites. W1's Instagram Login test setup also mentions is_echo/is_self, and its
  subscription table exposes a separate `message_echoes` field (with comments permission).
  The later live probe established that `messages` delivered the matching echo without a
  separate `message_echoes` subscription for this test account.
- The parser must distinguish real incoming
  customer events from outgoing echoes and self-test events. Only verified inbound
  customer time opens/extends the 24h window; missing/invalid/future timestamps, deletion
  events and echoes never use receipt time to extend it. Duplicate messages do not reset
  the window; an older arrival cannot move latestInboundAt backwards.
- On private-reply success, the transport and claim now persist both `recipient_id` and
  `message_id`; future ordinary-message echo reconciliation must use account + message ID,
  not username. Private reply alone does not open ordinary DM eligibility. Later incoming
  customer responses do.

#### Deletion operation and retained claims

Observed code: `data-deletion.content.en.tsx` and its Persian counterpart instruct users
to email `privacy@veravoy.com`, provide agency/Instagram identification, undergo ownership
verification as needed, and receive completion within 30 days. `page.tsx` deliberately
uses an instructions URL instead of a signed-request callback. Repository searches found
no dedicated engagement deletion handler, assigned mailbox operator or completion record.
This proves the published procedure, **not that someone monitors or executes it**.

`EngagementDataRemovalService.eraseParticipant(agencyId, accountId, participantId)` is the
internal primitive for an accepted, identity-verified request. It clears incoming comment
text and participant identifiers, related public-reply text/failure snapshots, and private
automation message/recipient/message IDs. It deliberately retains the scoped account/media
relationship and Instagram comment-ID claims: those IDs are the minimum replay tombstones
that stop a later webhook from sending the same private reply again. This is not total
erasure or anonymization. There is no public callback or operator endpoint in this slice.

Until a dedicated handler exists, the operator procedure is: verify the participant ID and
agency/account scope through the authenticated agency owner or Instagram-bound evidence;
invoke the service inside an application request context; record case metadata and the
returned row counts without copying message bodies; verify the affected records contain no
text or participant/send identifiers; then send completion confirmation under the existing
30-day policy. Database backups and infrastructure logs remain subject to the existing
operational retention policy and must be checked as part of the exercise.

**R4 — resolved 2026-09-21:** the PM is the named operator for
`privacy@veravoy.com`. The procedure was exercised against the authorized test
participant after a live private reply, public reply and confirmed comment deletion. The
service retained the scoped comment-ID replay claim while clearing the participant ID and
username, private outgoing snapshot, recipient/message IDs, and related public-reply text.
The PM records request/scope/count metadata without copying message bodies and sends
completion confirmation within the published 30 days. Backup/log retention remains part
of each operational check. This establishes the initial operation; it does not turn the
retained replay claim into total erasure or anonymity.

#### Remaining evidence gates and how to clear them

| Gate | Status / evidence | Decision or remaining action |
|---|---|---|
| R1 | Resolved 2026-09-15: authorized account read-back returned app identity and subscribed_fields | Implement the proven account subscription/read-back contract; do not equate it with app approval |
| R2 | Resolved by product decision 2026-09-15: the app is pre-launch and has no customer tokens requiring compatibility | Persist fresh OAuth grant evidence; mark unverifiable connections unknown and require owner reconnect. “Check connection” checks token validity/identity and subscriptions, not grant enumeration |
| R3 | Resolved for the first slice 2026-09-15: live inbound DM, API reply echo and v25.0 app-field comment delivery captured | Use the redacted fixtures and documented version boundary; keep unsupported event variants fail-closed |
| R4 | Resolved 2026-09-21: PM owns the deletion mailbox; scoped erasure procedure exercised on authorized test data | Re-exercise after material storage/retention changes |
| R5 | Reviewer interpretation of saved “update comment” screencast wording | Show supported public reply/delete use case; if dashboard requires update, ask Meta whether hide/unhide qualifies or seek separately approved scope. No assurance of acceptance and no fictitious text edit |

Each disputed operation now has either primary evidence or one of these explicit gates.
The documentation investigation can close while downstream implementation/submission
remains blocked. These gates are not evidence of denied permissions. No platform or app
behavior was changed during this investigation.


### Authorized test-account probe — 2026-09-15

The founder authorized test-account API actions in the local environment. The public
webhook handshake returned 200 and echoed the challenge. The running backend was reused;
no API version or application code was changed. Tokens were decrypted only in process
memory using the existing cipher format; no token/ciphertext was printed or committed.

- Connected account: `veravoy_com`, Business, local account row 2 / agency 9.
  GET v21.0/me returned user_id `17841444116876098`, app-scoped id
  `28319154404364131`, and the expected username.
- **R1 read-back is now live-proven for this token/account:** GET
  `v21.0/17841444116876098/subscribed_apps` and GET `v21.0/me/subscribed_apps`
  return HTTP 200 with `data:[{id:"18082480019470563",subscribed_fields:[...]}]`.
  Before mutation the fields were `["messages"]`. POST to the account edge with
  `subscribed_fields=messages,comments` returned `{success:true}`; both read-back
  forms then returned `["messages","comments"]`. Treat the returned record ID as
  an opaque subscription/app record identifier; do not confuse it with either IG
  user identifier. This proves account subscription state, not App Review approval.
- **The R2 probe found no reinspection endpoint:** GET v21.0/me/permissions returned HTTP 400 / code 100,
  nonexisting field. GET v21.0/debug_token using the IG user token returned HTTP 403 /
  code 10. The Instagram app-id/secret pair used as an app token returned HTTP 400 /
  code 190. These probes do not establish a usable grant enumeration method and do
  not prove that messaging/publishing permissions are absent. The existing four/five
  stored scope values remain unsuitable as independent grant evidence. The founder then
  resolved R2 for this pre-launch product: no compatibility behavior is required;
  unverifiable connections remain unknown and must reconnect through the corrected OAuth
  flow. “Check connection” verifies identity/token usability and subscription state only.
- GET v21.0/{ig-id}/media returned an empty data array. The agency has no scheduled
  post rows, so there is no configured comment auto-reply for this test account.
- **R3 was pending user-generated events at this stage of the probe.** The subsequent
  DM, echo and comment evidence is recorded below.

No changes were made to stored grants, encrypted token or account identity. Only the
account's remote webhook subscription was changed, preserving messages and adding
comments. R1 no longer blocks the read-back contract, and the subsequent pre-launch
reconnect decision resolves R2. The evidence below resolves the required R3
text-message, echo and comment shapes for the test account.


#### R3 direct-message and echo proof

The test user sent the requested text DM; the existing signature-validating receiver
accepted an `object:instagram` body with `entry[].messaging[]`, sender/recipient IDs,
millisecond `timestamp`, and `message:{mid,text}`. A v21.0 POST to the connected
account's `/messages` using `recipient.id` returned HTTP 200 with `recipient_id` and
`message_id`. The user confirmed the test reply arrived in native Instagram.

The matching outgoing echo arrived through the existing **messages** subscription,
without adding `message_echoes`: same envelope, business as sender, customer as recipient,
`message.is_echo:true`, and mid equal to the Send API message_id. This proves ordinary
incoming text and API-generated outgoing echo for this account. It does not prove every
self-test/attachment/deletion variant or delivery under every app configuration.

Redacted shape fixtures (identifiers replaced consistently; timestamps retained):
- [Inbound text](../../apps/core-api/src/instagram/fixtures/2026-09-15-direct-message.json)
- [Outgoing echo](../../apps/core-api/src/instagram/fixtures/2026-09-15-outgoing-echo.json)

These are parsed/redacted bodies, not original signed payloads. Signature acceptance was
observed through the existing receiver; changed fixtures must be signed with a local test
secret when replayed. Never replay their original signatures or claim they are live data.
The manual inbox uses these shapes and keeps comments/messages as the first subscription
set. Self-test flags and unsupported event variants must fail closed for response-window
eligibility.


#### Comment API proof on the designated native test post

The user published a test photo in native Instagram and added the agreed comment from a
second account. Against v21.0, all following calls returned HTTP 200:

1. GET media/comments found the exact test comment with creation timestamp.
2. GET comment?fields=id,text,timestamp,from,media returned all requested fields.
3. POST comment/replies created our explicitly labelled public test reply; GET
   comment/replies returned that reply ID.
4. POST account/messages with recipient.comment_id sent one private test reply and
   returned recipient_id/message_id. This token holds unverified stored scope claims,
   so success does not isolate the minimum required scope set.
5. DELETE **our public test reply** returned success:true; a second GET replies
   confirmed its absence. The user's original comment and photo were not deleted.

This verifies the selected version's list/read/public-reply/private-reply/delete API
shapes on an account-owned photo. It is connector proof, not proof of the future agency
comment UI, scheduled-post automation or automatic webhook ingestion. The photo was
created natively, not by our planner. No hide/unhide or text-edit operation was tested.

The operator's dashboard screenshot confirms the app-level `comments` field is
Subscribed with webhook version **v25.0**. This differs from the **v21.0 outbound
Graph calls** above; the captured webhook is therefore v25.0 evidence.

For the final uniquely labelled comment, Graph read returned comment ID
`17941442670089549`, media ID `18101073998199299`, text `تایید دریافت`, and timestamp
`2026-09-15T10:03:43+0000`. At the same time, the queue sequence advanced from 13 to 14
and its payload contained the same comment ID, media ID and text. This proves delivery
through the public signed receiver, comment extraction and Bull enqueue for the designated
test account. A redacted normalized fixture is retained at
[Comment event](../../apps/core-api/src/instagram/fixtures/2026-09-15-comment-event.json).
It is queue data after controller normalization, not a raw Meta envelope and not a
replayable signed request.

The controller now logs only a content-free notice for unsupported events; disabled
deliveries are acknowledged after signature verification without content inspection. The worker also
silently skips a native post absent from the planner, so lack of an automatic reply on
this photo is expected. R3 is resolved for the first implementation slice; attachments,
deletions and other event variants remain outside that slice.

## Production availability boundary

The implemented default-off production contract is owned by
`e4-agency-shell.md` §2026-10 launch availability. `ProductCapabilitiesService` applies it
to OAuth, subscriptions, publishing, comments, messages, signed ingress and every
worker/transport path. Existing successful probes and stored grant health do not
constitute availability, and events deliberately ignored while disabled are not captured
customer demand. Manual lead capture, traveler intake and read-only agency tour reference
have no Instagram availability dependency.
