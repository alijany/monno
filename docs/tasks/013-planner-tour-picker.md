# Task — Compose a post linked to one agency tour

**Written:** 2026-10-01 · **Product backlog:** E2-9 (`docs/product/mvp.md`)
**Revised:** 2026-10-30 — deferred until direct Instagram activation.
**Depends on:** the implemented lead tour reference and scoped `GET /tours/me[/:id]` (engine §Lead reference implementation) for scoped tour reads and the later Instagram
activation decision (feature demand, Meta approval and production availability)
**Source:** Founder request and follow-up answers, 2026-10-01: optional single-tour
selection, one valid tour photo or an uploaded image, manually written caption; no caption
generation or image conversion/cropping. The approved 2026-10-30 launch revision defers
this Instagram-dependent compose slice while manual lead work launches first.

## 0. Working set

**Read:** both app guides; PWA design language shared/dashboard contracts;
`docs/engine/e2-engagement-agent.md` §8.1 decisions 8, 10 and 13, and §8.1a Optional
tour-linked compose; the scoped tour read contract landed by task 012.
**Do not read:** the future AI answer engine, lead qualification, crawler internals,
Insights or Meta review references. This slice uses the existing publishing contract.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/dashboard/planner/planner.component.compose-modal.tsx  draft, slot and discard behavior
apps/pwa/src/app/[locale]/dashboard/planner/planner.component.post-modal.tsx     saved post detail
apps/pwa/src/app/[locale]/dashboard/planner/planner.api.ts                      multipart create
apps/pwa/src/app/[locale]/dashboard/planner/planner.types.ts                    payload and post contracts
apps/pwa/src/app/[locale]/dashboard/planner/planner.image.ts                    current image validation
apps/pwa/src/app/[locale]/dashboard/my-tours/                                  search/pagination precedents, not importable UI
apps/pwa/src/app/[locale]/dashboard/leads/                                   landed agency tour reference/read adapter
apps/pwa/src/libs/                                                           extraction of actually reused read API/types
apps/core-api/src/tour/tour.service.ts                                        listForAgency / getOwnOrThrow
apps/core-api/src/tour/tour.asset.service.ts                                  agency-owned gallery key layout
apps/core-api/src/publishing/publishing.controller.ts                         create and capability boundary
apps/core-api/src/publishing/dtos/scheduled-post.dto.ts                        existing tourId / response
apps/core-api/src/publishing/publishing.service.ts                            createForAgency / resolveOwnTour / markPublished
apps/core-api/src/publishing/publish-asset.service.ts                          byte validation and independent post assets
apps/core-api/src/storage/s3-storage.service.ts                               configured object-store access
apps/core-api/src/publishing/publishing.service.spec.ts                       service test precedent
apps/pwa/src/messages/fa.json                                                 dashboard.planner wording
apps/pwa/src/messages/en.json                                                 matching English wording
```

**Task-specific invariants.**

- The production Instagram availability gate stays authoritative. Historical publish proof
  and a connected token do not authorize activation or make this a manual-launch dependency.
- A post has zero or one tour, regardless of which image the employee uses. Choosing a
  tour does not prepare a caption, configure keyword replies or create/update a lead.
- The persisted media-to-tour relation describes the post's subject; it does not prove
  every later conversation/lead's interest, acquisition source, qualification or sale.
- Gallery objects and publishing objects have separate lifetimes. A post must not borrow
  a deletable tour-gallery URL as its publishing asset.

## 1. Outcome

From New post, an employee can find one of the agency's tours, choose one suitable photo
without downloading and uploading it themselves, write the caption and schedule the post.
They can instead upload their own image or create an ordinary unlinked post. Reopening
the saved post makes its tour association visible.

## 2. Evidence and reason

[OBSERVED] On 2026-10-01 the authenticated composer at 1280px/en and 390px/fa offered an
image upload, manual caption, time and optional keyword automation, with no tour control.
The mobile sheet already needs internal scrolling and has a pinned submit/footer. On
desktop, declining discard preserved a typed caption. Separate `/publishing/posts` and
`/tours/me?view=active&limit=5` requests returned 200 for the existing test agency.
No post was saved or sent. Captures show the current composer, not a validated picker.

[OBSERVED — code] Backend create accepts `tourId`, checks ownership and propagates it
through `recordPublishedMedia`. Frontend `CreateScheduledPostPayload` and its multipart
builder omit it, and `PostModal` does not display it. Gallery storage accepts JPEG/PNG/WebP,
whereas `PublishAssetService` enforces the current plain-JPEG size/ratio contract. Existing
create always requires an uploaded file; stored gallery reuse needs a bounded server path.

[HYPOTHESIS] In-place selection and gallery reuse reduce media handling and context
switching. No agency usability study or time-saving measurement has been performed.

## 3. Decided behavior

- Honor the landed Instagram production gate; complete selection in isolated enabled-mode
  fixtures until demand evidence, Meta approval and production activation are recorded.
- Implement engine §8.1a. Add a quiet "Related tour (optional)" section before the image/
  caption area; no mandatory mode or extra step for free-form posts. An unset section
  offers "Choose tour". A selected summary has identity, dates, capacity and Change/Remove.
- Open search as a reversible subview of the existing composer, retaining parent state,
  rather than another stacked selection modal. Search the agency's full paginated inventory
  through the landed shared read contract: active/nearest departure by default, explicit
  closed-tour view, title/destination/origin/hotel query. Rows show title/route, departure,
  capacity and thumbnail or no-photo state; unknowns remain explicit. No price/option
  selection, management actions or public catalogue is needed to choose a post's subject.
- Selecting a row returns to compose with that tour and its gallery; no photo is selected
  automatically. Back/Escape from search leaves the previous choice intact and restores
  trigger focus/scroll. Preserve caption, file, time, publish-now and keyword settings.
- Show explicit gallery-image and upload actions. Preflight a gallery candidate through
  the publishing API without creating a post or object. Keep the previous image until the
  candidate passes. Explain invalid/missing media beside the chooser and offer another
  image or upload. One validated image is the post preview, shown without cropping.
- Replacing a gallery image with an upload retains the tour link. Changing/removing the
  tour retains manual text, time, keyword settings and an uploaded image. If the current
  image came from that tour's gallery, confirm that it will be cleared; cancel retains
  everything. Confirm clears only that image and applies the association change. Prompt
  review of retained caption when changing tours; never rewrite it.
- Keep filled, unknown, source-missing and departed states honest. They are visible
  warnings, not booking claims or automatic selection bans. Warn when a known departure
  day precedes the chosen publish day; allow intentional retrospective content. A tour
  with no usable gallery can still be linked with an upload. No tours/no search matches/
  read error each has its own recovery; the unlinked compose remains usable.
- Extend create with optional `tourImageUrl` alongside existing `tourId`. Accept exactly
  one image source: `file`, or `tourId` plus `tourImageUrl`; a file may also have `tourId`.
  Add `GET /publishing/posts/tour-image-check` with those two tour fields as query input
  for side-effect-free preflight. Keep its permission equivalent to composing a post.
  Share validation between preflight and create; create rechecks current ownership,
  gallery membership and bytes rather than trusting an earlier browser result.
- Resolve the exact selected URL against that owned tour's current gallery and generated
  agency key in the configured object store. Read with bounded bytes through the storage
  service, never fetch arbitrary submitted URLs or a crawler's external source URL.
  Apply the existing publish-image byte/MIME/size/ratio checks. On create, store a separate
  publishing asset through `PublishAssetService`; clean it up if persistence fails.
  Gallery changes after successful creation cannot change the post's image or caption.
- Include `tourId` in frontend payloads and verify it survives create, board reload and
  the existing publish-success mapping. `PostModal` reads the related tour through the
  scoped detail API and shows a compact read-only identity with loading/error/unavailable
  recovery. Missing tour data must not hide the saved post or its existing actions.
  Association changes are available only in the unsaved composer in this slice.
- Include a selected tour/gallery candidate in dirty/discard handling. Ignore late search
  and preflight results after selection changes, close or agency change. Reset transient
  selection on a fresh compose; do not persist it to localStorage. Keep the pinned commit
  action reachable on mobile and return focus correctly from the search subview.

## 4. Scope

**In:**

- Planner chooser/gallery/related-tour detail, shared agency reads, multipart image-source
  contract, owned-media preflight and snapshot storage, localized states and focused checks.
- Keep new selection UI inside planner; reuse the landed reference's shared reads/types,
  not its viewing-only UI as a selectable component. If query/types are still private to
  leads, extract only what planner now actually reuses; do not import a private domain hook.
  No new persistence entity is needed.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Generated captions, templates, inserted prices or hashtags, AI | Founder selected manually written text |
| Image conversion, crop/editor, carousel, reels or stories | Founder retained the current single-image publishing contract |
| Multiple tours, hotel-option selection, quote/booking flows | The existing post relation is one optional tour |
| Editing saved tour associations or mapping older Instagram media | This slice links during creation and displays the result |
| My tours entry button, catalogue management or broad planner redesign | Existing New post is the one entry being completed |
| Lead attribution changes, saved reference selections, analytics | A post-subject relation is not matter-specific customer evidence |
| New permissions, token refresh or real Instagram test publication | Existing transport and review tracks own these concerns |

## 5. Decisions and blockers

Product behavior is resolved. Task 012 supplies the scoped detail/read contract; the
Instagram inbox-reference task is not a prerequisite. This slice is deferred until
feature-demand evidence, independently confirmed Meta approval and an explicit production
availability decision. A token or historical publish proof cannot replace those gates.
The no-Instagram launch must remain independent of this work; verification uses isolated
enabled-mode fixtures and never activates production or performs a real publish.

## 6. Verification bar

- With production Instagram availability disabled, chooser entry/create/publish APIs cannot
  bypass the gate or invoke Graph. Manual lead/reference work remains usable. Check the
  following publishing behavior in isolated enabled-mode fixtures with mocked transport.
- Search finds an owned tour beyond the first result page, including a hotel-name match.
  Active/closed views, unknown dates/capacity, filled/removed/departed states and empty/error
  recovery follow the decided behavior. No foreign tour appears or can be selected by ID.
- Exercise unlinked upload, linked upload and linked JPEG gallery creation. Each reloads
  with the exact image/text/slot and expected nullable `tourId`; the saved detail identifies
  the tour. A mocked publish-success transition carries the same relation to `PublishedMedia`.
- Reject no image, both image sources, image URL without tour, a foreign tour, an image
  from another tour, a non-owned/external URL, removed gallery image, PNG/WebP, corrupt or
  extended JPEG, oversize and invalid ratio. Check the scoped API independently; no
  rejected request creates a post, leaks another agency's data or leaves a copied object.
- Confirm preflight creates no post/object/job and that an invalid or late candidate does
  not replace the current preview. A failed create retains all entered work and provides
  image-specific recovery. Recheck membership on create after a successful preflight.
- In isolated fixtures, remove/change the original gallery image after saving; the post's
  bytes remain readable. Cancel/delete the test post; the tour's original image remains.
  Simulate storage/persistence failure and verify cleanup of only the new publishing object.
- At 390px/fa and 1280px/en: type a caption and keyword rule, choose a slot, then open/search/
  select/back/change/remove/cancel the chooser. Verify retained work, selected-image rules,
  keyboard focus, uncropped preview, long Persian titles and a reachable pinned action.
  A tour-only draft also triggers discard confirmation; opening a new compose starts clean.
- Regression-check ordinary free-form compose, schedule editing, retry and explicit keyword
  opt-in. Use isolated local fixtures and mocked outbound transport for creation/publishing
  checks; do not schedule a real connected-account post or send a customer message.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Selection, image lifetime or creation contract differs | Engine §8.1a Optional tour-linked compose |
| Tour-linked compose becomes available | `docs/e2-state.md` E2-9 / What exists; `docs/README.md` remaining planner work |
| E2-9 completion or approved scope changes | `docs/product/mvp.md` E2-9; keep caption generation and conversion deferred |
