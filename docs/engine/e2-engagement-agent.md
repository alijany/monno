# E2 Engagement Agent & Instagram Suite — Architecture & MVP Plan

Scope: backlog items E2-1…E2-5 (P0 engagement agent), the E3 seam (E3-1 lead source tag,
E3-5 qualified-lead counter), and E2-9 (post planner / scheduled publishing, P0) and
E2-10 (publishing insights, P1), which implement the founder scope change of 2026-07-17.
Companion to `docs/product/mvp.md` (backlog) and `docs/e2-state.md` (living status).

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

**Scopes:** `instagram_business_basic`, `instagram_business_manage_messages`,
`instagram_business_manage_comments`, `instagram_business_content_publish`,
`instagram_business_manage_insights`. Tokens are Instagram User tokens: short-lived from
OAuth, exchanged for a **long-lived (~60 days) token, refreshable** before expiry.
⇒ Encrypted token store + scheduled refresh job; reconnect flow for revoked tokens.

**Access levels:** Standard Access serves only accounts with roles on the app (our own
pages); serving third-party agencies requires **Advanced Access = App Review + Business
Verification**. ⚠️ **Corrected by M0 evidence (2026-07-30):** the original assumption
that Standard Access suffices for phase 0 "without App Review" is **false for anything
webhook-driven** — an *unpublished* app receives **no production webhooks at all**,
explicitly including for admins/developers/testers (only dashboard Test payloads).
Outbound (OAuth, content publish) works while unpublished; inbound does not. Publishing
therefore gates phase 0 itself. ⇒ The plan is a **staged App Review** (see
`docs/product/mvp.md` §2): stage 1 submits the demonstrable content-publish journey to
get the app published, stage 2 submits messaging/comments + Human Agent once real
inbound flows can be captured. Business Verification (Canadian entity, standard path)
runs in parallel from day one. Whether `comments` webhooks deliver at our access level
once published is still untested — fallback: poll comments for phase 0.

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
- App Review for messaging requires demonstrating a **custom inbox** that renders
  received messages and sends replies. ⇒ the operator console *is* the review artifact;
  record the screencast during phase 0.

**Webhooks:** fields `messages`, `comments` (mentions arrive inside `comments`),
`messaging_seen`, reactions, postbacks, etc. Endpoint = public HTTPS, GET verification +
POST events signed SHA-256 with the app secret. The app must be **Live** in the dashboard
for events to flow. Batches up to 1000 updates; Meta retries failures for 36h.
⇒ idempotent ingestion keyed on platform IDs (retries guarantee duplicates), raw-body
signature verification, and a public tunnel for devcontainer development.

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

**`src/lead/` (E3 seam, currently empty):** minimal `LeadEntity` — agency, source chain
(conversation → media → tour), the five qualification fields, status per E3-3, and the
E3-5 counter (a usage-meter row per qualified lead, active even while free). E2 only
*emits* leads; delivery to the agency (E3-2) is E3's own work.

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
- **Qualification (E2-3):** extracted `tripFields` merge into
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
> *optional* accelerator: it unlocks the grounded AI caption draft and stores the
> media→tour mapping that gives Pillar A its tier-1 context. Un-linked posts resolve
> context via tiers 2/3 like any other media. Consequence: **AI caption drafting is
> offered only on tour-linked composes** (grounding exists, numeric guard applies);
> free-form captions are human-authored — the agency speaks in its own name.

- **Compose:** free-form (caption + media, human-authored) **or** compose-from-tour:
  pick tour(s) from the tour read API → LLM caption draft grounded the same
  way as replies (numeric guard included — a caption is also a claim in the agency's
  name), editable in the console → attach media (agency upload; sharp → JPEG derivative
  → storage at a Meta-reachable URL).
- **Schedule:** calendar UI; `publish-post` BullMQ delayed job per post.
- **Publish:** at fire time — `content_publishing_limit` check → create container → poll
  `status_code` → `media_publish` → store `igMediaId`, create `PublishedMediaEntity`
  with the tour link. Failures → status `failed` + operator notification with the typed
  error; no silent retries past the scheduled slot without operator consent.
- **Feedback (M6/E2-10):** insights snapshots per published media (views, reach,
  interactions) + leads-per-post via the attribution chain — "which tour content
  produces leads" becomes a report, closing the planner→agent→lead loop.

## 9. Operator console (pwa domains)

Two new dashboard domains, standard conventions (SWR helpers, `DataView`, role-gated
routes in `dashboard.constants.route-groups.tsx`):

- **`src/app/dashboard/inbox/`** — unified queue (comments + DMs; filters: needs-action
  / handoff / awaiting-user), conversation pane with: thread, draft card
  (approve/edit/discard — approve is one click, the ≤30s budget), qualification
  progress chips (5 fields), tour-context card with resolver-tier badge, **window
  countdown** (visible because out-of-window sends are refused by the kernel), one-shot
  warning on private replies. This screen is also the App-Review "custom inbox" demo.
- **`src/app/dashboard/planner/`** — month/week calendar of `ScheduledPost`s, compose
  modal (tour picker → caption draft → media → schedule), status coloring, failure
  surfacing, per-post metrics (M6).

## 10. Boilerplate adjustments needed

- **Raw-body capture** in Nest bootstrap (`rawBody: true`) for webhook signature checks.
- **Token encryption helper** in `src/libs/` (AES-GCM, key from env) — first entity
  storing third-party credentials.
- **Env:** `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_REDIRECT_URI`,
  `INSTAGRAM_WEBHOOK_VERIFY_TOKEN`, `TOKEN_ENCRYPTION_KEY` (+ `.env.example` entries).
- **Dev webhook ingress:** public HTTPS tunnel (e.g. cloudflared) documented in the
  devcontainer setup; webhooks don't reach localhost.
- **`sharp`** dependency for JPEG transcode.
- **Storage:** a publish-assets location Meta's fetcher can reach (verify our RustFS's
  external reachability at M5; else a reachable bucket for publish assets only).

## 11. MVP work plan (ordered, each step shippable)

| # | Milestone | Content | Gate / proof |
|---|---|---|---|
| E2-M0 | Meta app audit + connection spike | audit the real app (access level, approved scopes, verification status — verify the founder's "API in hand" claim); OAuth connect our own page; webhook tunnel receiving live DM + comment events; echo reply inside window; one test image published via API | the MVP plan's Instagram-API spike questions answered **with evidence**; go/no-go on comments-webhook access level recorded |
| E2-M1 | Connector + conversation store | entities, idempotent ingest queues, unified inbox read API | 1 week of own-page traffic: zero missing vs the app inbox (E2-1); duplicates collapsed |
| E2-M2 | Operator console v1 — manual mode + policy kernel | send service (window / tag / private-reply-once / disclosure / rate cap), inbox UI, manual replies | operators run our pages from the console; out-of-window send provably refused; human baseline handling-time recorded |
| E2-M3 | Answer engine (HITL drafts) | grounding, numeric-claim guard, qualification tracking, handoff triggers, `agent_draft` usage metering | phase-0 exit gate instrumentable: ≥60% approve-without-edit, zero numeric-guard breaches sent, leads/week countable |
| E2-M4 | Lead seam to E3 | minimal `LeadEntity`, source-attribution chain, E3-5 counter | qualified conversation → lead row with full chain (message→conversation→media→tour→agency) ≤5 min |
| E2-M5 | Post planner v1 | scheduled publish pipeline, calendar + compose-from-tour, media→tour mapping | a planned tour post publishes on schedule on our page; a comment under it drafts from exactly that tour (tier-1 context) |
| E2-M6 | Insights + planner analytics (P1) | insights snapshots, per-post performance + leads-per-post | real metrics visible for ≥10 published posts |

Backlog mapping: M1→E2-1, M2→E2-4/E2-5(enforcement), M3→E2-2/E2-3/E2-5, M4→E3-1/E3-5,
M5→E2-9 (proposed), M6→E2-10 (proposed).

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

- **The publish gate** — the make-or-break platform risk (`docs/product/mvp.md` §7):
  an unpublished app gets no inbound webhooks (M0 evidence, §2 above), so App Review
  stage 1 gates all conversation work. Mitigation is the staged-review critical path;
  Business Verification is standard-path (Canadian entity) and starts immediately.
- **Comments webhook access level** — docs suggest Advanced Access even for own
  accounts; if M0 confirms, phase 0 falls back to polling comments (fine at own-page
  scale under BUC limits).
- **Media reachability for publishing** — Meta must fetch assets from our storage;
  self-hosted RustFS may be unreachable from Meta's fetchers. Verified at M5; fallback
  is a reachable bucket for publish assets.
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
