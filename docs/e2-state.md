# E2 state — Instagram suite and post planner

Current status for Instagram connection, publishing, planner, comments/DMs, and the
agency-facing product shell. Read the root and owning app `AGENTS.md` files first. Durable
architecture is in `engine/e2-engagement-agent.md`; agency ownership and onboarding are in
`engine/e4-agency-shell.md`.

## Snapshot

The original publishing/keyword-automation V1 slice is built. The connection-health,
planner-owned comment-management and manual direct-message parts of the expanded
four-permission review increment are implemented. An agency can sign up, connect Instagram,
manage its tours, compose an image/caption, schedule in its own timezone, publish through its
stored token, and see the permalink. A published post can be armed with a Persian keyword
for exactly-once comment-to-DM automation. Live authorized-send proof of the manual inbox
remains a founder-owned follow-up, not an implementation gap.

The approved next direction (2026-10-01) is agency lead-management learning in
`product/mvp.md` §2: staff-created leads from conversations/manual sources, first-responder
responsibility, follow-up and shared agency/platform metrics. No lead module or qualification
workflow is implemented yet. The former five-field definition and qualified-lead meter are
deferred until pilot evidence supports them. The Instagram review-evidence track continues
separately. `tasks/README.md` owns execution order and dependencies.

Read-only tour reference in both the inbox and lead detail is also approved (2026-10-01),
after the current lead sequence. It is not built: the inbox currently exposes only post
context, and the agency tour API lacks a single-tour GET and some stored reference facts.
See engine §2026-10 manual tour reference and product E2-11. Staff compose their own
responses; no AI, reply preparation or saved tour selection is part of this slice.

Optional tour-linked post creation is approved (2026-10-01), not built: one tour, one
valid gallery image or upload, a manually written caption and a visible saved association.
Existing nullable links are in place; selection UI and independent gallery-image reuse
remain. The contract is engine §8.1a; `tasks/README.md` owns the sequence. This does not
add saved tour selections to the read-only inbox/lead reference.

The stage-1 publish proof completed on 2026-09-21: planner post 2 traversed the dispatcher
and worker, Meta fetched its JPEG from `s3-dev.veravoy.com`, and Graph returned media
`17974763684930452` with the native permalink
`https://www.instagram.com/p/DdjpmWQjR6D/`. The localized planner → published detail →
comment inbox path was then rendered at 390px/fa and 1280px/en.

**Inbound is no longer blocked by reachability or publication** (verified 2026-09-05).
The devcontainer's `cloudflared` service publishes core-api at `https://api.veravoy.com`,
and Meta completed the callback handshake against it (`facebookplatform/1.0` → `200`).
The app has since been moved out of test mode. Setup and pitfalls:
`.devcontainer/README.md`.

**Live event delivery has two independent subscription layers:**

1. The app-level webhook field subscription, configured in the Meta dashboard.
2. A **per-account** subscription: `POST /{ig-user-id}/subscribed_apps` with
   `subscribed_fields`. Without it Meta delivers nothing for that account, silently — no
   error, no retry, no log line anywhere in our stack.

On 2026-09-15 an authorized test-account probe verified GET v21.0 account
`subscribed_apps`, added `comments` while preserving `messages`, and read both fields
back successfully for `veravoy_com`. R1 is now proven on the test account. The public
callback handshake also returned the expected challenge. Real inbound text DM, ordinary API reply and its matching is_echo event were verified;
the user confirmed native receipt. v21.0 comment read/public reply/private reply/delete
also succeeded on a native test photo. A subsequent uniquely labelled comment was
captured through the signed webhook receiver and matched by comment and media ID in the
Bull queue. The app-level field is configured at webhook v25.0, while outbound Graph
calls remain v21.0. Probe details and the resolved R1–R3 decisions: engine §Authorized
test-account probe.

The OAuth callback now subscribes verified comment/message capabilities and reads the
account state back; an owner-only repair action revalidates token identity and retries the
same idempotent operation. Grant, token-check and subscription evidence are persisted
separately, so a subscription outage does not disable publishing and an old assumed grant
cannot become verified through repair. On 2026-09-19 `veravoy_com` completed a fresh
OAuth reconnect: the API persisted verified grant provenance, validated token identity,
read back `comments` and `messages`, and reported publishing, comments and messages ready.

## Milestones

| Milestone | Status | Outcome / gate |
|---|---|---|
| E2-M0 | outbound ✅; inbound reachable ✅ | OAuth, webhook verification, publish transport, limits investigated; live callback handshake proven 2026-09-05 |
| E2-M1 | implemented (2026-09-21); live send proof pending | Idempotent conversation/message ingestion in `engagement/`; webhook messaging events durably enqueued and persisted before ack |
| E2-M2 | implemented (2026-09-21); live send proof pending | Manual inbox with 24h response-window guard, ordinary text send and request-key idempotency; Human Agent is later |
| E2-11 | read-only reference approved; not built | Search and inspect agency tour/option facts inside inbox and lead detail; scheduled after lead learning work |
| E2-M3 | deferred until lead learning informs scope | HITL drafts, numeric-claim guard and handoff; qualification definition remains open |
| E2-M4 | lead learning approved; not built | Staff-created lead workspace, known-source attribution, first-responder ownership, follow-up and E4-5 metrics; qualified-lead meter deferred |
| E2-M5 | proof complete ✅ (2026-09-21) | Planner → dispatcher/worker → public RustFS asset → native Instagram media/permalink |
| E2-9 tour-linked compose | approved; not built | Optional one-tour selection, valid gallery-image reuse or upload, manual caption and saved association |
| E2-M5.1 | live proof complete ✅ (2026-09-21) | Signed comment persistence, native-received keyword private reply, and planner-owned list/public-reply/delete workspace |
| E2-M6 | deferred | Insights and planner analytics |

## What exists

- `apps/core-api/src/instagram/` — OAuth, encrypted connected-account identity/token,
  verified grant and per-capability health, recoverable account subscriptions,
  signature-verified webhook receiver, publish transport, private-reply transport.
- `apps/core-api/src/publishing/` — `ScheduledPost`/`PublishedMedia`, media storage,
  Postgres-backed schedule, due-post dispatcher, single-attempt publish jobs, permalink
  read-back, comment auto-reply rule and claim.
- `apps/core-api/src/engagement/` — planner-media comment persistence, refresh,
  idempotent public reply, confirmed-delete tombstones, automation outcome projection,
  the internal verified-participant erasure primitive, and (since 2026-09-21) durable
  DM conversation/message ingestion, the 24h ordinary response-window guard and
  request-keyed text send.
- `apps/pwa/src/app/[locale]/dashboard/inbox/` — localized planner-post selector and
  paginated comment detail with All / Needs reply, public reply/delete and distinct
  private-automation outcomes; a Direct messages tab (default) with All / Needs reply /
  Awaiting customer, a per-conversation composer with expiry countdown and disabled-reason
  states, an unsupported-attachment placeholder and a confirmed-comment-origin source link.
- `apps/pwa/src/app/[locale]/dashboard/planner/` — Jalali/Gregorian locale-aware month
  planner, a list view of the same month for what a day cell cannot hold, and the compose
  flow.
- `apps/core-api/src/agency/` plus the dashboard agency domains — self-registration,
  profile, optional website channel with separate crawl consent, Instagram connection,
  admin review/activation, website crawl status, own-tour management, and team
  membership (owner + members, phone or email invitations claimed at the invitee's
  next sign-in).
- The public traveler entry is the searchable tour directory at `/`; `/about` holds its
  trust model and FAQ, and `/for-agencies` remains the separate agency landing. These
  public marketing surfaces are localized in fa/en, and the agency page distinguishes
  built capabilities from messaging assistance gated on Meta approval. Contact addresses
  still require founder replacement; see `engine/e7-public-site.md`.

The planner schedule lives in Postgres, not as delayed Bull jobs. The dispatcher atomically
claims `scheduled → publishing` before enqueueing. Nothing past `media_publish` retries
automatically because this Instagram API variant cannot delete a duplicate post.

Comment auto-reply verifies `X-Hub-Signature-256` against the raw body and claims the
Instagram comment ID in a unique row before sending. Keyword matching normalizes Persian
and Arabic code-point variants, kashida, and digit scripts; the disclosure is appended by
the send path and cannot be edited away.

The manual DM inbox (implemented 2026-09-21) reuses the comment webhook's signature and
"ack fast, enqueue, dedup by id" shape for a parallel `instagram-message` queue. Every
messaging event (real inbound, outgoing echo, or self-test) converges on the unique
`platformMessageId`; only a verified, non-echo customer timestamp can move a
conversation's `latestInboundAt` forward, and a late or out-of-order delivery can never
move it backwards. The 24h window, ordinary text send and idempotent request-key retry
were exercised locally against signed test webhooks and a real (proxy-blocked) send
attempt; live authorized send/native-receipt proof — the brief's own explicit
prerequisite — remains outstanding.

## Next work and gates

The approved sequence and task dependencies are in `tasks/README.md`; product scope is
in `product/mvp.md` §2. The contract investigation is recorded in the engine’s “Meta contract findings — checked
2026-09-15” section. R1 subscription read-back and the R3 DM/echo/comment event paths now
have live evidence. R2 is resolved by the pre-launch decision to require reconnect for
any connection without verified OAuth grant evidence; the authorized test account's
fresh reconnect/read-back completed successfully on 2026-09-19. The deployed publishing
proof completed on 2026-09-21.
Current caveats: any other legacy grant storage remains intentionally unknown until reconnect.
Comment update documents hide/unhide, not text edit; review wording remains R5. Comment
notification time is not creation time, so private automation now requires the comment-node
timestamp before claiming. R4 is resolved: the PM owns `privacy@veravoy.com`, and on
2026-09-21 the internal procedure was exercised on the authorized test participant after
a live private reply/public reply/delete journey. It retained the replay-prevention claim
while clearing participant identifiers, private send IDs/snapshot and the related public
reply text. The live Graph journey accepted and read back the private reply and public
reply, then confirmed deletion; the account holder also confirmed the private message in
native Instagram. The saved reference does not explicitly require a custom inbox.

Business Verification, reviewer credentials/SMS delivery, deployment/provider choices,
and real contact addresses are founder-owned parallel tracks. Do not add an
authentication bypass or product workaround for them.

## Decisions that constrain future work

- Instagram is the only MVP channel. Keep the conversation model channel-neutral, but do
  not build Telegram now.
- Software-provided tour facts come only from structured data; unknown price/capacity
  stays unknown. E2-11 displays evidence to staff and does not validate their free text.
- Staff compose and send manually in the current phase. AI draft → operator approval/edit
  → send remains a later design, not a prerequisite for read-only tour reference.
- Lead capture is agency-led, with no required travel fields or qualification gate in the
  2026-10 learning phase. Preserve known source relationships; do not invent a media/tour
  link for an unlinked or manual lead. Qualification and billing are later decisions.
- Future automated replies must hand off visa, refund, negotiation and anger; automatic
  detection is deferred while staff handle conversations themselves.
- Free-form posts remain first-class. Linking a tour is optional and supplies the media and
  attribution relationship.
- Agency authorization is capability-based and agency-scoped: routes declare
  `@AgencyScoped()` / `@RequireAgencyPermission()`, the agency is resolved from the
  caller's membership rather than the request, and `@Roles()` stays platform-only. New
  agency-facing routes follow that chain rather than checking a role inline
  (`engine/e4-agency-shell.md` §2.8).

## Gotchas worth carrying

- Keep every Instagram/platform ID as a string end to end. Values exceed JavaScript's safe
  integer range; parsing an unquoted OAuth `user_id` as a number already caused rounding.
  Identity comes from `/me`, which returns a string.
- The current cache configuration falls back to process memory rather than Redis. OTP and
  OAuth state therefore break under multiple API replicas; fix the shared cache setup
  before scaling horizontally.
- Instagram Login and Facebook app credentials are different pairs. Use the credentials
  for the selected Instagram Login flow.
- The webhook must receive the raw request body. Re-serializing parsed JSON changes the
  signature and causes every delivery to fail.
- The unique comment-ID insert is the exactly-once claim. Do not replace it with
  check-then-send or release failed claims; Meta retries deliveries and private replies
  cannot be undone.
- `publish-post` intentionally uses one attempt. After `media_publish`, an interrupted
  response is ambiguous and a retry can create a second permanent post.
- `nativeUpdate` bypasses MikroORM hooks; atomic claim paths must set timestamps
  explicitly.
- Planner timestamps are viewer-zone wall-clock selections converted through `utcIso()`
  (viewer-local since 2026-08-17; Tehran-pinned before that).
  `TZDate.toISOString()` retains a local offset, and an unescaped `+` in query strings
  becomes a space. Build queries with `URLSearchParams`.
- `content_publishing_limit.quota_usage` lags and is advisory. Enforce the rolling limit
  from our own published rows.
- Asset URLs come from `S3_DOMAIN` and must be reachable by Meta. Local MinIO URLs are not
  valid stage-1 proof assets.
- A registered webhook callback is insufficient: the Instagram account must also retain
  its active `subscribed_apps` subscription.

Live product questions and scope belong in `product/mvp.md`. Add to this file only when
the current milestone, next executable step, external blocker, or a costly implementation
trap changes.
