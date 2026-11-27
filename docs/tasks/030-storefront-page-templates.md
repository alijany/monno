# Task — Render partner storefronts from page data with templates and theme presets

Filename: `030-storefront-page-templates.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-6 (`docs/product/mvp.md` §E10)
**Depends on:** 028 (storefronts) landed
**Lands in:** this repository, extraction candidate (Puck render config, page validator) —
see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder decisions 2026-11-27, `docs/discovery/partner-tour-sales.md`
§Decisions of record items 5–6 and §Puck spike findings (dependency approved)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** the discovery sections named in Source; `apps/pwa/DESIGN_LANGUAGE.md` (shared
foundations, public pages, contrast rules); `docs/engine/partner-sales.md` §Storefront
hosting and pages; `node_modules/@puckeditor/core/dist/rsc.d.ts` and `index.d.ts` for
the `Config`, `Data` and `Render` types.
**Do not read:** the Puck editor UI (brief 031), crawler, Instagram, lead code, payments
docs, `docs/archive/`.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/s/[slug]/page.tsx       storefront home from 028 — becomes a Puck Render
apps/pwa/src/app/[locale]/s/[slug]/layout.tsx     storefront chrome (header/footer/disclosure) — stays outside page data
apps/core-api/src/partner/                        partner + storefront public API from 024/028
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.api.ts  uploadTourImage() — upload precedent for the logo
apps/core-api/src/tour/tour.asset.service.ts      server side of image upload/mirroring precedent
apps/pwa/package.json, pnpm-workspace.yaml / root package.json   dependency + pnpm override
```

**Task-specific invariants.**

- **Stored format.** Page data is Puck's `Data` shape
  (`{root: {props}, content: [...], zones}`).
- **API authority.** The API is the authority on what is valid. It rejects:
  - an unknown block type, an unknown prop, a wrong type, or an over-limit length or count;
  - any `zones` entry, because v1 has no slots.

  Shared type names keep the frontend config and backend validator in step. A test fails
  when a block exists in one and not the other.
- **Rich text.** It is stored only as a Tiptap JSON document limited to the allowed nodes
  and marks. A string value is rejected. Raw partner HTML is never stored or rendered.
- **Storefront imports.** Storefronts render with `Render` from `@puckeditor/core/rsc`.
  Storefront pages import no Puck stylesheet that loads external resources.
- **Live tour data.** Tour data is read when the page renders. Page data never stores
  prices, capacity or tour facts.
- **Fixed chrome.** The header, footer, legal links and disclosure from 028 stay in the
  layout, outside page data.

## 1. Outcome

Each partner storefront home is built from a page document, which the partner sets up from
one of two templates. The partner chooses a theme preset and uploads a logo. Travelers see
the partner's branded layout with live tour data. Partners without a saved page see the
default template filled with their name. Brief 031 adds the visual editor on the same data.

## 2. Evidence and reason

The spike (discovery §Puck spike findings) confirmed four things:

- `@puckeditor/core@0.24.2` builds with Next 16.3 and React 19.
- `Render` from `/rsc` renders async server components inside blocks.
- Rendered rich text is re-parsed through Tiptap and stripped of unsafe markup.
- The editor's first render injects stored HTML raw, so validation on the server is
  mandatory.

`@puckeditor/cli` (a dependency of `@puckeditor/core`, pinned to `latest`) has only canary
releases. The runtime does not import it.

## 3. Decided behavior

1. **Dependencies.**
   - Add `@puckeditor/core` at the exact version `0.24.2`, or a later exact patch
     published at least two weeks earlier, to `apps/pwa`.
   - Add a pnpm override pinning `@puckeditor/cli` to exactly `0.25.0-canary.8b6e0f33`,
     the reviewed version.
2. **Block set v1**, all with fixed field lists:
   - `Hero`: `title` ≤80, `subtitle` ≤200.
   - `PartnerProfile`: no fields; renders `displayName`, `bio` and channel links from the
     partner record.
   - `TourGrid`: `heading` ≤80, `maxItems` 1–24, `showFilters` boolean. It renders the
     028 storefront tour list as an async server component.
   - `RichText`: `doc`, a Tiptap JSON document. Allowed: paragraph, heading (levels 2–3),
     bold, italic, bulletList, orderedList, listItem, and link with `https:` href only. At
     most 5,000 characters of text.
   - `Faq`: `items` 1–12 of `{question ≤200, answer ≤1000}`, plain text.

   Content is limited to 20 blocks.
3. **Root props.**
   - `theme`: one of three presets defined as CSS-variable sets that pass the
     DESIGN_LANGUAGE contrast rules in both locales;
   - `logoAssetKey`: optional.

   The storefront layout applies the preset's variables and shows the logo in the header,
   falling back to the name text.
4. **Templates.** Templates are data owned by the API:
   - `featured`: Hero, TourGrid, Faq.
   - `personal`: PartnerProfile, RichText, TourGrid.

   Both are seeded with neutral localized placeholder copy and pass the validator.
5. **Entity.** `StorefrontPageEntity` has `partner` (unique), `publishedData` (JSON),
   `publishedAt`, `publishedBy` and `version`.
6. **API.**
   - Owner, approved partners only:
     - `GET /partners/me/storefront-page`.
     - `PUT /partners/me/storefront-page/template {templateId}`: replaces the published
       data with the template; theme and logo are kept.
     - `PATCH /partners/me/storefront-page/theme {theme, logoAssetKey?}`.
     - A logo upload endpoint following the tour-image upload precedent: PNG, JPEG or WebP,
       at most 1 MB, stored privately and served through the existing asset path.
   - Every write runs `validateStorefrontPage()`. An invalid document answers 400 with the
     failing path.
   - The public `GET /public/storefronts/:slug` gains `page`: the published data, or the
     default template when none is saved.
7. **PWA.**
   - The storefront home renders `page` with the server config.
   - `/dashboard/partner/storefront` (approved partners) offers:
     - the template choice, with a confirmation when replacing an existing page;
     - the theme preset picker;
     - the logo upload;
     - a link to the live storefront.
   - Changes publish immediately in this brief.

## 4. Scope

**In:** the dependency and override; the server render config and blocks; the validator and
its tests; templates; theme presets; the entity, API and logo upload; the storefront home
render; the settings page; messages.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Visual editor, drafts, block arrangement | Brief 031. |
| Custom colors, fonts, CSS, HTML or embed blocks | Decision item 5: closed set only. Presets keep contrast safe. |
| Puck on storefront tour pages | Tour pages stay the fixed 028 layout. |
| More templates | Two cover the v1 need; add on evidence. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- `pnpm --filter pwa build` succeeds with the dependency. The lockfile resolves
  `@puckeditor/cli` to the pinned version.
- **Validator unit tests:**
  - Rejected: an unknown block, an unknown prop, a `RichText` string value, a `javascript:`
    link, a `zones` entry, 25 blocks, a 300-character `Hero.title`.
  - Accepted: both templates.
- **Hostile writes:** an API write carrying `<img src=x onerror=…>` in any field is refused
  or stored only as escaped plain text. The rendered storefront contains no `<img`, `<script`
  or `on*=` attribute from page data.
- **Rendering:** a partner with no page sees `featured` with their name. Switching to
  `personal` and changing the preset are visible on reload of `http://<slug>.localhost:8000`
  in both locales at 375px and 1280px.
- **Logo:** an uploaded logo shows in the header. A 3 MB file or a GIF is refused.
- **Network:** the storefront page makes no request to a third-party host. Check in the
  browser network log.
- **Regression:** 028's 404 and canonical behavior is unchanged.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Storefront pages (block set, validator authority, presets, templates, dependency pin and why). |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
