# Task — Reject unsupported feed images when they are chosen

**Written:** 2026-08-16 · **Backlog:** E2-M5 follow-up (`docs/product/mvp.md`)
**Depends on:** an authoritative, current feed-image contract and an approved server check
**Source:** approved `/dashboard/planner` image-validation finding (2026-08-15)

This brief is approved but blocked. `docs/tasks/README.md` alone owns its status.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`, the current official Meta Content
Publishing reference, and the files below. **Do not read:** unrelated publishing flows.

```text
apps/pwa/src/app/[locale]/dashboard/planner/planner.component.compose-modal.tsx  pickFile
apps/core-api/src/publishing/publish-asset.service.ts                            API guard
apps/core-api/src/publishing/publishing.constants.ts                            shared limits
apps/core-api/src/publishing/publishing.processor.ts                            failure taxonomy
```

Task-specific invariants:

- The browser and API must enforce the same accepted MIME/ratio contract.
- Do not add `sharp`, silently crop, or transcode without explicit dependency and product
  approval.
- A public Meta-fetchable URL remains the publishing mechanism; validation does not replace
  the typed dispatcher failure path.

## 1. Outcome

The agency learns that an image is unsupported while choosing it rather than at the future
publishing slot, with a message that names the actual constraint and a matching server
guard that cannot be bypassed.

## 2. Evidence and reason

**[OBSERVED]** The client and API currently check MIME and an 8 MB cap but not dimensions or
aspect ratio. Unsupported media can therefore be stored and scheduled, then fail hours or
days later as `media_unreachable`. The repository currently allows JPEG and PNG while its
own provider notes say Meta's documented feed contract may be narrower.

## 3. Decided behavior

After the blockers below are resolved:

1. Record the verified limits as named backend constants with the official source and
   verification date.
2. Read natural dimensions at pick time without a new dependency, reject unsupported files
   before preview, and localize a message containing the real accepted range/format.
3. Mirror the same validation in `PublishAssetService.store`; client-only validation is not
   sufficient for an API boundary.
4. Preserve legal-image selection, object-URL cleanup, and the existing typed provider
   failure for assets that pass local validation but Meta still rejects.

## 4. Scope

**In:** shared accepted-image constants, client natural-dimension validation, API-side
format/dimension validation, focused tests, and `fa`/`en` validation copy.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Cropping or transcoding | Changes the agency's asset and requires a production dependency. |
| Failed-post recovery | Ready separately in `planner-failed-post-recovery.md`. |
| Carousel, reel, story, or video constraints | Different publishing containers. |

## 5. Decisions and blockers

- **Current feed-image contract:** verify accepted MIME types, aspect-ratio bounds, and any
  relevant dimension limits from Meta's authoritative Content Publishing reference.
  Recommendation: enforce only explicitly documented constraints; do not infer support from
  anecdotal acceptance.
- **Server-side reader:** choose and approve a dependency-free parser for the accepted
  formats, or explicitly approve a maintained production dependency. Recommendation: keep
  the accepted-format surface narrow enough for a small, tested header parser; do not add
  `sharp` merely to inspect dimensions.

The current official contract was not verified during authoring, so the repository's
existing numbers were not promoted into a ready implementation contract.

## 6. Verification bar

Once unblocked, prove with generated boundary fixtures that browser and API agree at the
minimum, maximum, just-outside, malformed, and allowed-format cases. Render the picker at
390×844 in `fa` and `en`, confirm legal images still preview, then run and inspect both app
lint commands. Do not schedule or publish a real post.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Accepted publishing asset contract | `docs/engine/e2-engagement-agent.md` §8.1 |
| Planner milestone status or next step | `docs/e2-state.md` |
| Product scope or priority | none expected |
