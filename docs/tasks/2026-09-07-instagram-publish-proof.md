# Task — Prove the agency publish journey from the deployed planner

**Written:** 2026-09-07 · **Product backlog:** E2-9 / E2-M5 (`docs/product/mvp.md`)
**Depends on:** 2026-09-07-instagram-connection-readiness.md
**Source:** Founder approval, 2026-09-07: prepare the agency product for four Instagram permissions through real publishing, comment management and manual messaging; preserve a useful product path to later AI/leads.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`, `apps/pwa/DESIGN_LANGUAGE.md` shared foundations and dashboard sections, `docs/engine/e2-engagement-agent.md` §2026-09 review increment, and `docs/e2-state.md` and `.devcontainer/README.md`
**Do not read:** `docs/archive/`, crawler internals, billing, or the future AI pipeline.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/dashboard/planner/  compose, post detail, publish status
apps/core-api/src/publishing/publishing.dispatcher.ts  due-post claim
apps/core-api/src/publishing/publishing.processor.ts  single-attempt execution
apps/core-api/src/instagram/instagram.publish.service.ts  transport/permalink
apps/core-api/src/publishing/publish-asset.service.ts  public asset URLs
```

**Task-specific invariants.**

- A scheduled publish must actually traverse dispatcher and worker; a direct Graph call is not planner proof.
- An interrupted media_publish response is ambiguous; no automatic republish.

## 1. Outcome

An agency can repeat and demonstrate connect → compose image/caption → schedule → published permalink from a reachable deployment.

## 2. Evidence and reason

The UI/transport exist. E2 state records that one deployed scheduled publish remains unproven; do not rebuild the planner merely to make a review screen.

## 3. Decided behavior

Use existing planner and account health. Confirm a public asset is fetchable by Meta and schedule one designated test post with caption and hashtag text. Verify the stored post transition, API result, permalink and native Instagram post. Fix only reproducible defects preventing this existing journey; preserve existing publish safety.
The post detail keeps “scheduled”, “publishing”, “published”, “failed” or unknown outcome distinct and offers only safe next actions. Capture the real login/consent and publish journey for the review evidence task. Any reproduction fix outside this outcome becomes a scoped follow-up rather than a formatting sweep. Obtain explicit authorization for the concrete live test publication before sending; do all reversible preparation first.

### Contract findings applied (2026-09-15)

Use the engine findings' version boundary: the repository transports remain v21.0, while currently fetched guides show v25.0 examples. Prove the configured version on the designated account; an automatic upgrade is outside this brief. The four-scope target is unchanged; this proof does not assert other scopes were granted or Advanced Access approved.

## 4. Scope

**In:**

- Runtime validation and bounded fixes to existing publish behavior/copy.
- Redacted evidence references with scheduled time, result and permalink.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Tour picker, AI captions, reels/carousels | Not required to demonstrate existing photo publishing |
| Submission to Meta | Final evidence task prepares the package; founder submits |

## 5. Decisions and blockers

Depends on connection task. A reachable deployment, designated test account/asset and authorization for the real publish are operational prerequisites; record which is missing rather than substituting fixtures.

## 6. Verification bar

- At least one scheduled post reaches the native Instagram feed through the deployed dispatcher; permalink matches the same post.
- Playwright checks fa/en at 390px/1280px; separately inspect publishing API and job outcome.
- Expired/missing publish access provides a recovery message; ambiguous publish never offers an unsafe automatic retry.
- Run owning app lint only if code changes; do not claim repository tests passed.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e2-engagement-agent.md`, review increment and owning connector/inbox section |
| Milestone or actual external blocker | `docs/e2-state.md`, Snapshot / Milestones / Next work |
| Changed approved scope | `docs/product/mvp.md` §2 / E2; implementation alone does not expand scope |
