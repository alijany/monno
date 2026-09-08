# Task — Connect an agency with truthful Instagram capability health

**Written:** 2026-09-07 · **Product backlog:** E4-1 / E2-M0 (`docs/product/mvp.md`)
**Depends on:** 2026-09-07-instagram-review-contract.md
**Source:** Founder approval, 2026-09-07: prepare the agency product for four Instagram permissions through real publishing, comment management and manual messaging; preserve a useful product path to later AI/leads.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`, `apps/pwa/DESIGN_LANGUAGE.md` shared foundations and dashboard sections, `docs/engine/e2-engagement-agent.md` §2026-09 review increment, and `docs/e2-state.md`
**Do not read:** `docs/archive/`, crawler internals, billing, or the future AI pipeline.

**Files and precedents.**

```text
apps/core-api/src/instagram/instagram.oauth.service.ts  exchangeCode / createAuthorizeUrl
apps/core-api/src/instagram/instagram.oauth.controller.ts  callback binding and redirect
apps/core-api/src/instagram/instagram.account.service.ts  connect / disconnect
apps/core-api/src/instagram/dtos/instagram-account.dto.ts  connection projection
apps/pwa/src/app/[locale]/dashboard/agency/instagram/  connection card and API
apps/core-api/src/publishing/publishing.service.ts  publication guards
```

**Task-specific invariants.**

- The target OAuth set is basic, content_publish, manage_comments and manage_messages, all with instagram_business_ prefix. Insights is no longer requested for this release.
- A failure subscribing messages must not erase a valid publishing connection.
- Existing accounts may contain assumed grants; old rows are not verified evidence.

## 1. Outcome

An owner connects once and sees which jobs are usable: publishing, comments and messages. Failures have a recovery action; members know when to ask their owner.

## 2. Evidence and reason

No account subscription call exists; current DTO reduces connection to token status. Missing permissions in token exchange currently become all five requested scopes.

## 3. Decided behavior

Use the contract investigation's verified grant method; persist verification provenance/time and separate granted, declined/missing and unknown. Recheck existing connections on an explicit owner-only “Check connection” action rather than marking old rows verified in a migration. Unknown must never render as granted.
After persisting OAuth identity/token, subscribe the account to the supported `comments` and `messages` fields for granted capabilities; read back and persist field state/time. Make this operation idempotent and recoverable. Subscription errors leave the connection intact with partial capability health. Owner action retries subscription/verification; missing consent offers reconnect. Avoid duplicate OAuth grants for a transient service outage.
Extend the existing account API/card, preserving callers of `connected`. Add per-feature availability with machine-readable reasons; enforce relevant grants and token validity on existing publication/private-reply send paths, not just buttons. Inbox tasks consume this projection. A comment subscription failure must not disable publishing. Unknown permission health blocks the dependent send until checked.
Show “انتشار پست”, “کامنت‌ها”, “دایرکت‌ها” with ready / needs action / unable to check, last check and one contextual action. Raw scope IDs, Graph errors and app-review vocabulary do not belong in the primary agency flow. A member sees owner-contact guidance; only owners reconnect/repair. Keep existing account history through reconnect/disconnect and scope all capability state to the actual account.

## 4. Scope

**In:**

- OAuth constants, grant/subscription metadata migration, capability DTO, owner repair endpoint and existing connection UI.
- Gate existing publish and private-reply paths by their actual requirements.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Automatic token refresh and multi-replica cache rework | Separate lifecycle/scaling work |
| Locale/domain return redesign | Existing parked domain-routing brief owns it |
| App-dashboard subscriptions / permission approval | External setup; never claim account read-back proves app approval |

## 5. Decisions and blockers

Contract dependency: task 1 must specify grant and subscription APIs. Product behavior above is decided.

## 6. Verification bar

- Target OAuth URL requests exactly four scopes; absent permissions cannot produce a green four-grant account.
- Simulate partial grant, unknown grant, messages-only subscription, Meta outage, expiry and successful repair; publish remains usable when only comments fail.
- Repeated repair does not duplicate accounts/subscriptions; a member or different agency cannot repair the account.
- Run app-scoped lint for changed apps, focused guard/transition tests, and Playwright at 390px/1280px in fa/en; verify account GET and repair API separately.
- Live connect and read-back on an approved test account is recorded separately from fixtures; no false completion if unavailable.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e2-engagement-agent.md`, review increment and owning connector/inbox section |
| Milestone or actual external blocker | `docs/e2-state.md`, Snapshot / Milestones / Next work |
| Changed approved scope | `docs/product/mvp.md` §2 / E2; implementation alone does not expand scope |
