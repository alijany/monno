# Task — Resolve the Meta contract before implementing review interactions

**Written:** 2026-09-07 · **Product backlog:** E2-M0 / E2-1 / E2-4 (`docs/product/mvp.md`)
**Depends on:** nothing
**Source:** Founder approval, 2026-09-07: prepare the agency product for four Instagram permissions through real publishing, comment management and manual messaging; preserve a useful product path to later AI/leads.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; the root `Permissions Reference - App Development with Meta.html`; current Instagram transport and E2 review increment
**Do not read:** `docs/archive/`, crawler internals, billing, or the future AI pipeline.

**Files and precedents.**

```text
Permissions Reference - App Development with Meta.html  user-supplied review requirements; do not edit
apps/core-api/src/instagram/instagram.oauth.service.ts  current grant parsing
apps/core-api/src/instagram/instagram.messaging.service.ts  recipient.comment_id private reply
apps/core-api/src/instagram/instagram.controller.ts  current comments-only parser
.devcontainer/README.md  live evidence procedures when needed
```

**Task-specific invariants.**

- Keep Instagram Login evidence separate from Facebook Login / Page-token evidence.
- App permission approval, token grants, and webhook subscription are three separate facts.

## 1. Outcome

Implementers have a cited, version-specific operation matrix and the review plan does not promise a comment-edit API or a private-reply permission that has not been established.

## 2. Evidence and reason

The saved comments row contains publishing prose, but its screencast asks for comment creation, update and deletion. The messages row asks for login, sending, receiving in native Instagram and a cURL example; it does not explicitly require a custom inbox. The official Meta Postman Private Replies guide lists basic + comments. Current OAuth assumes all requested scopes if permissions are absent. These are contract questions, not permission to invent endpoints.

## 3. Decided behavior

Record findings in the existing engine review increment, with source URL, retrieval date, Instagram Login variant, API version supported by this app, required scopes and request/response shape. Resolve:
1. Supported public comment list/reply/delete operations, and whether an actual edit/update operation exists. If unsupported, prescribe reply/delete UI only and record a review clarification; never label delete-and-recreate as edit. If the dashboard insists on an unsupported edit demo, keep the comments submission blocked on Meta clarification.
2. Private reply with `recipient.comment_id` versus ordinary message with `recipient.id`; document their separate scope/window contracts and available response IDs for future source attribution.
3. The supported method of obtaining verified token grants and the read/write/read-back contract for account `subscribed_apps`; unknown grants remain unknown.
4. Confirm how the existing email-based deletion instructions are fulfilled operationally, and record how added comments/messages can be removed without creating a public deletion callback. Code currently has instructions, not a signed-request callback; do not treat that absence alone as a defect.
5. Message webhook/echo shapes and permitted text-send/window behavior for the current API version. Do not silently upgrade the whole Graph API version.
Use official Meta endpoint references and the Meta-owned Postman collection, not third-party summaries. Sources: https://developers.facebook.com/docs/permissions and https://www.postman.com/meta/instagram/ . Reconcile saved-page conflicts explicitly. Live evidence is optional for this research task: label untested calls; do not send/delete content or change subscriptions as part of a documentation probe.
Update the dependent briefs with the resolved contract and exact operation references before their rows can become ready. An unavailable authoritative answer stays an explicit blocker with the recommended minimal supported workflow above.

## 4. Scope

**In:**

- A bounded contract investigation and amendments to dependent briefs.
- Permission-to-feature-to-demo matrix in the existing engine document.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Product implementation and live outbound probes | Separate authorized implementation tasks |
| Requesting more scopes to mask uncertainty | Four-scope target is already agreed |

## 5. Decisions and blockers

None — the investigation is decision-complete. Its findings can leave a dependent implementation or submission blocked; do not call an unknown contract resolved.

## 6. Verification bar

- Every disputed operation has an authoritative reference or a named unresolved blocker.
- No claim that App Review passed or that a live call succeeded without evidence.
- Saved HTML stays unchanged; downstream briefs distinguish API support from screencast wording.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e2-engagement-agent.md`, review increment and owning connector/inbox section |
| Milestone or actual external blocker | `docs/e2-state.md`, Snapshot / Milestones / Next work |
| Changed approved scope | `docs/product/mvp.md` §2 / E2; implementation alone does not expand scope |
