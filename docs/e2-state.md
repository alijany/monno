# E2 state — agency lead workspace and deferred Instagram suite

Current status for Instagram connection, publishing, planner, comments/DMs, and the
agency-facing product shell. Read the root and owning app `AGENTS.md` files first. Durable
architecture is in `engine/e2-engagement-agent.md`; agency ownership and onboarding are in
`engine/e4-agency-shell.md`.

## Snapshot

**Current approved direction (2026-10-30): launch without direct Instagram access.**
Production value comes from reliable public tour discovery, a public traveler request form
and agency-operated manual lead management. Staff manually enter leads or explicitly accept
an incoming request; a submitted request is not automatically a lead. The public request
contract belongs to `engine/e7-public-site.md`. `tasks/README.md` owns executable order.

The manual lead workspace and follow-up are implemented (2026-11-11). Staff capture a
lead with only a title and keep optional contact/source/notes/named information. They
record an off-panel response, assign responsibility (with an in-app alert to the new
owner), plan one next action, see due-today/overdue work and close/reopen with an outcome
in their own words. Activity is durable, and an internal erasure primitive exists.
Public traveler intake is implemented (2026-11-11): a traveler sends one public tour's
agency a callback request without an account; members are notified in-app, and staff
accept it into exactly one lead or set it aside (`/dashboard/leads/requests`). Fa/en
privacy and deletion pages describe the stored callback data. No real customer request
has been received yet. First-launch reports are implemented (2026-11-11): an agency
Report tab under `/dashboard/leads` and the admin `/dashboard/lead-learning` read one
aggregate; no real launch data has been reported yet.
Optional information remains agency-led; the old compulsory five travel
fields, qualification rules and billing counter are deferred. Follow-up no longer waits
for connected Instagram capture. Reporting
must distinguish contact intent, submitted requests, decisions and actual lead creations.

Read-only tour reference is implemented in lead detail (2026-11-11), with the scoped tour
detail API. The inbox later reuses it after connected
capture/activation. Source-request tour context is read-only evidence, not a tour choice
saved by browsing. Staff continue writing responses themselves; AI and reply preparation
remain deferred. Contract: engine §2026-10 manual tour reference / product E2-11.

The original Instagram publishing/keyword-automation V1, connection health, comment workspace
and manual DM inbox are implemented. These existing code paths and the historical live
proof below are preserved. They do not imply production approval or remove the new launch
availability gate. Direct Instagram features require sufficient feature-demand evidence,
independently confirmed Meta approval and an explicit production activation decision;
the default-off production boundary is implemented across API, workers and UI.
Agencies can record per-feature interest, problem/workload and pilot intent, and admins
follow up with the current snapshot (2026-11-11). No real demand totals have been
reviewed yet. Contract: engine E4 §Agency feature-demand evidence.

Optional one-tour post creation is approved but deferred with Instagram activation. Its
nullable links exist; chooser UI and safe independent gallery-image reuse do not. Contract:
engine §8.1a. This work cannot gate manual lead handling or public-request launch. Live
manual-inbox send/native-receipt proof remains an outstanding operational follow-up.

The stage-1 publish proof completed on 2026-09-21: planner post 2 traversed the dispatcher
and worker, Meta fetched its JPEG from `s3-dev.veravoy.com`, and Graph returned media
`17974763684930452` with the native permalink
`https://www.instagram.com/p/DdjpmWQjR6D/`. The localized planner → published detail →
comment inbox path was then rendered at 390px/fa and 1280px/en.

**Inbound is no longer blocked by reachability or publication** (verified 2026-09-05).
The devcontainer's `cloudflared` service publishes core-api at `https://api.veravoy.com`,
and Meta completed the callback handshake against it (`facebookplatform/1.0` → `200`).
The app has since been moved out of test mode. Setup and pitfalls:
`.devcontainer/README.md`. The `api.veravoy.com` DNS record was deleted on 2026-11-28;
re-activating inbound delivery must re-create it first.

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
| E4-12 | implemented | Default-off server/API/job/UI availability; stable activation cutoff quarantines historical schedules |
| E4-13 | implemented (2026-11-11); no demand reviewed yet | Distinct agency feature-demand, workload and pilot-interest evidence; agency page plus admin follow-up/snapshot |
| E7-9 / E3-7 | implemented (2026-11-11); no real request yet | Traveler request to owning agency; explicit acceptance creates one source-linked lead |
| E2-11 | lead reference implemented (2026-11-11); inbox integration pending | Lead detail supplies scoped, read-only tour facts; the inbox reuses them after Instagram activation |
| E2-M3 | deferred until lead learning informs scope | HITL drafts, numeric-claim guard and handoff; qualification definition remains open |
| E2-M4 | manual workspace, follow-up, public-request acceptance and first-launch reports implemented (2026-11-11); no real launch data yet | Manual lead workspace, explicit public-request acceptance, responsibility, follow-up and bounded E4-5 reports; no Instagram dependency or qualified-lead meter |
| E2-M5 | proof complete ✅ (2026-09-21) | Planner → dispatcher/worker → public RustFS asset → native Instagram media/permalink |
| E2-9 tour-linked compose | approved; deferred to Instagram activation | One-tour selection, image reuse/upload and manual caption; independent of first-launch manual work |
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
- `apps/core-api/src/lead/` and `apps/pwa/src/app/[locale]/dashboard/leads/` — manual
  lead capture, optional information with stable named entries, staff-reported responses,
  serialized first-response claim, explicit assignment with an in-app alert,
  unavailable-owner visibility, one identified next action with viewer-zone due views,
  close/reopen/outcome correction, request-keyed idempotent commands, typed activity and
  the internal lead-erasure primitive. Contract: engine §Manual lead workspace
  implementation. Lead detail also opens a read-only tour reference over the scoped
  `GET /tours/me[/:id]` reads (engine §Lead reference implementation). The shared
  `LeadReportService` backs the agency Report tab and the admin `/dashboard/lead-learning`
  report (engine §First-launch report implementation).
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

Direct Instagram operations default off, independently of stored grants. Deployment must
stop old Instagram workers and run migration `Migration20261109191138` before starting the
new processes with consistent flag/cutoff values. New code quarantines old plans on boot,
dispatch and worker entry; no real activation or send was performed. Keep the cutoff stable
on restart and advance it only after a founder-approved reactivation. Configuration and
processing contracts: `engine/e4-agency-shell.md` §2026-10 launch availability.

The approved sequence and task dependencies are in `tasks/README.md`; product scope is
in `product/mvp.md` §2. The 2026-10-30 launch depends on manual lead/follow-up/reference,
public traveler intake, bounded reports and the production availability boundary, alongside
crawler readiness owned by `e1-state.md`. It does not depend on Instagram capture or Meta
review completion. Keep the later activation gates separate from local implementation proof.

The historical Instagram contract investigation is recorded in the engine’s “Meta contract findings — checked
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

- First launch has manual records and public traveler requests, without a direct messaging
  connector. Instagram remains the first planned connected channel, activated only after
  feature-demand evidence, Meta approval and production availability approval. Keep its
  conversation model channel-neutral; no Telegram connector is added.
- Software-provided tour facts come only from structured data; unknown price/capacity
  stays unknown. E2-11 displays evidence to staff and does not validate their free text.
- Staff compose and send manually in the current phase. AI draft → operator approval/edit
  → send remains a later design, not a prerequisite for read-only tour reference.
- Lead capture is agency-led, with no required travel fields or qualification gate.
  Manual entry creates a lead; a public submission first creates a separate request and
  explicit acceptance creates exactly one linked lead. Preserve known request/tour source
  relationships; do not create links from viewed tours or click intent. Acceptance is not
  response, ownership claim, qualification or sale. Qualification and billing remain later.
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
