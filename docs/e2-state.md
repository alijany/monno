# E2 state — Instagram suite and post planner

Current status for Instagram connection, publishing, planner, comments/DMs, and the
agency-facing product shell. Read the root and owning app `AGENTS.md` files first. Durable
architecture is in `engine/e2-engagement-agent.md`; agency ownership and onboarding are in
`engine/e4-agency-shell.md`.

## Snapshot

The original publishing/keyword-automation V1 slice is built. The expanded four-permission review increment approved on 2026-09-07 is not yet built. An agency can sign up, connect Instagram,
manage its tours, compose an image/caption, schedule in its own timezone, publish through its
stored token, and see the permalink. A published post can be armed with a Persian keyword
for exactly-once comment-to-DM automation.

The approved next direction is the four-permission review increment in
`product/mvp.md` §2: truthful connection health, publish proof, comment management and
manual text DMs. UX/localization requirements apply to every new surface. Task order and
dependencies are owned by `tasks/README.md`; this approval does not mark implementation
or external review complete.

One stage-1 proof remains: a real scheduled publish from a deployed environment whose
asset URL Meta can fetch, followed by the review screencast. That is an operational step,
not a product-code gap.

**Inbound is no longer blocked by reachability or publication** (verified 2026-09-05).
The devcontainer's `cloudflared` service publishes core-api at `https://api.veravoy.com`,
and Meta completed the callback handshake against it (`facebookplatform/1.0` → `200`).
The app has since been moved out of test mode. Setup and pitfalls:
`.devcontainer/README.md`.

**What now gates live events is subscription state, not permission.** Delivery needs two
independent layers, and only the second is visible in our code:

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

**Nothing in `apps/core-api/` ever calls `subscribed_apps`.** The current subscription was
established out of band, so a newly connected agency would land in the same silent
non-delivery state. Onboarding cannot be considered complete until the OAuth connect flow
subscribes the account it just connected; see `engine/e2-engagement-agent.md`.

## Milestones

| Milestone | Status | Outcome / gate |
|---|---|---|
| E2-M0 | outbound ✅; inbound reachable ✅ | OAuth, webhook verification, publish transport, limits investigated; live callback handshake proven 2026-09-05 |
| E2-M1 | not built; **live proof now possible** | Idempotent conversation/message ingestion; `messages` is subscribed, so this can be built against real traffic |
| E2-M2 | manual subset approved; not built | Standard-window manual inbox + send guard first; Human Agent is later |
| E2-M3 | after manual inbox | HITL answer drafts, numeric-claim guard, qualification, handoff |
| E2-M4 | not built | Lead attribution and qualified-lead counter |
| E2-M5 | first slice ✅ | Compose → schedule → publish → permalink; one real deployed publish remains |
| E2-M5.1 | built; webhook ingestion proven, planner automation proof pending | Signed comment webhook → one private reply for matching keyword |
| E2-M6 | deferred | Insights and planner analytics |

## What exists

- `apps/core-api/src/instagram/` — OAuth, encrypted connected-account identity/token,
  signature-verified webhook receiver, publish transport, private-reply transport.
- `apps/core-api/src/publishing/` — `ScheduledPost`/`PublishedMedia`, media storage,
  Postgres-backed schedule, due-post dispatcher, single-attempt publish jobs, permalink
  read-back, comment auto-reply rule and claim.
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

## Next work and gates

The approved sequence and task dependencies are in `tasks/README.md`; product scope is
in `product/mvp.md` §2. The contract investigation is recorded in the engine’s “Meta contract findings — checked
2026-09-15” section. R1 subscription read-back and the R3 DM/echo/comment event paths now
have live evidence. R2 is resolved by the pre-launch decision to require reconnect for
any connection without verified OAuth grant evidence; task #2 is ready. Publishing proof
can be prepared before comments/manual DM evidence.
Current caveats: grant storage can contain assumed scopes and misses the documented
nested CSV grant shape. Comment update documents hide/unhide, not text edit; review
wording remains R5. Comment notification time is not creation time. Deletion operations
have no operational plan yet (founder confirmed 2026-09-15, R4). The saved reference does not explicitly require a custom inbox. None of
the new inbox or grant-verification work should be described as implemented yet.

Business Verification, reviewer credentials/SMS delivery, deployment/provider choices,
and real contact addresses are founder-owned parallel tracks. Do not add an
authentication bypass or product workaround for them.

## Decisions that constrain future work

- Instagram is the only MVP channel. Keep the conversation model channel-neutral, but do
  not build Telegram now.
- Answers and numeric claims come only from structured tour data. Missing price/capacity
  means contact or handoff, never a guess.
- MVP messaging is human-in-the-loop: draft → operator approval/edit → send.
- A qualified lead has destination, dates, passenger count, budget, and valid phone. Carry
  the full message → conversation → media → tour → agency source chain.
- Visa, refund, negotiation, and anger trigger mandatory handoff.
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
