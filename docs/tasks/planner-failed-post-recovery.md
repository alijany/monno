# Task — Give a failed post an honest route to recovery

**Written:** 2026-08-15 · **Backlog:** E2-M5 follow-up (`docs/product/mvp.md`)
**Depends on:** nothing
**Source:** approved `/dashboard/planner` UX findings 4 and 5 (2026-08-15)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns its status.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`,
`docs/engine/e2-engagement-agent.md` §8.1, and the files below. **Do not read:** crawler,
extraction, or location docs.

```text
apps/core-api/src/publishing/
  publishing.controller.ts       agency-scoped action-route precedent
  publishing.service.ts          retry/update ownership and status guards
  publish-asset.service.ts       store/discard lifecycle
  publishing.processor.ts        typed failure reasons
  scheduled-post.entity.ts       asset URL/key, status, and failure fields
apps/pwa/src/app/[locale]/dashboard/planner/
  planner.component.post-modal.tsx  failure actions and slot editor
  planner.api.ts                    planner mutations
apps/pwa/src/ui/molecules/confirm-modal.tsx  irreversible-action confirmation
```

Task-specific invariants:

- Nothing after `media_publish` retries automatically. Re-arming remains an explicit human
  act.
- Retry currently sets `scheduledAt` to now and publishes on the next dispatcher tick.
- Published posts cannot be deleted through this API. Image replacement is allowed only
  after a definite `failed` state, never while scheduled or publishing.
- Agency scoping must preserve the controller's not-found behavior across tenants.

## 1. Outcome

A post that failed because its image was rejected can receive a replacement without being
rebuilt from scratch. Every failed post presents actions whose wording matches their real
consequence: publish immediately, or choose a new slot.

## 2. Evidence and reason

- **[OBSERVED]** `media_unreachable` tells the agency to upload another image, but the post
  modal cannot replace one and instead emphasizes Try again with the same rejected asset.
- **[OBSERVED]** Try again rewrites the slot to now and enqueues immediately, yet neither
  the label nor the toast says Publish now or warns that the result cannot be withdrawn.
- **[OBSERVED]** Failed posts are already editable and the modal already contains a working
  slot editor, so rescheduling does not require a second editing surface.

## 3. Decided behavior

1. Add a dedicated agency-scoped multipart action such as
   `POST /publishing/posts/:id/asset`. Accept it only when the post is `failed` and its
   failure reason is `media_unreachable`; other statuses and cross-agency IDs are refused
   through existing service conventions.
2. Reuse `PublishAssetService.store` and `discard`. If persistence of the new key fails,
   discard the new object. After the post points at the new asset, discard the old object
   best-effort. Return the updated post.
3. Replacing an image does not clear the failure, change the slot, enqueue work, or publish.
   The agency must explicitly choose the next action.
4. In the `media_unreachable` failure card, place Replace image before the publishing
   actions and correct the hint to match what the UI can do. Other failure reasons do not
   receive image replacement.
5. Rename Try again to Publish now. Before invoking the existing retry endpoint, reuse the
   translated confirm modal to state the target account, immediate timing, and one-way
   consequence.
6. Offer Choose new time beside Publish now and reveal the modal's existing slot editor.
   Failure-specific hints and available actions must agree; reconnect-first and
   quota-tomorrow states must not visually imply that immediate retry is the only route.
7. Refresh the existing planner SWR key after asset replacement or rescheduling; do not
   introduce a second post cache.

## 4. Scope

**In:**

- One publishing asset-replacement controller action, service method, DTO/file guard, and
  focused backend tests or executable harness.
- Planner post-modal actions, mutation, confirmations, and `fa`/`en` recovery copy.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Dimension/aspect validation | Owned by blocked `planner-image-pick-validation.md`. |
| Replacement while scheduled, publishing, draft, published, or canceled | The safety argument differs before a definite failure. |
| Automatic retry | Contradicts the recorded once-only publishing decision. |
| Transcoding, cropping, carousel, or video | Separate provider and product decisions. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

Use disposable fixtures created and removed by the same backend run. Prove:

- replacement on an agency-owned `failed/media_unreachable` post swaps `assetUrl` and
  `assetKey`, removes the old storage object, and does not enqueue or change status/slot;
- replacement is refused for every other status/failure reason and another agency's post
  reads as not found;
- a failed update discards the newly stored object rather than leaking it;
- at 1280×720 and 390×844 in `fa` and `en`, the failure card offers Replace image, Publish
  now confirms before sending, and Choose new time exposes the existing slot editor;
- `pnpm --filter core-api lint` and `pnpm --filter pwa lint` are clean and their diffs are
  inspected.

Do not publish to the connected Instagram account during verification.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Failed-post asset and re-arming contract | `docs/engine/e2-engagement-agent.md` §8.1 |
| Planner milestone status or next step | `docs/e2-state.md` |
| Product scope or priority | none expected |
