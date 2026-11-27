# Task — Let partners design their storefront in the visual editor

Filename: `031-storefront-visual-editor.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-6 (`docs/product/mvp.md` §E10)
**Depends on:** 030 (page data, validator, render) landed
**Lands in:** this repository, extraction candidate (Puck editor wiring) — see `AGENTS.md`
§Boilerplate and derived projects
**Source:** founder decisions 2026-11-27, `docs/discovery/partner-tour-sales.md`
§Decisions of record item 6 and §Puck spike findings (conditions for adopting Puck)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** discovery §Puck spike findings; `docs/engine/partner-sales.md` §Storefront pages;
`apps/pwa/DESIGN_LANGUAGE.md` (dashboard surface); the Puck `PuckProps`, `Config` and
dictionary types in `node_modules/@puckeditor/core/dist/index.d.ts`.
**Do not read:** crawler, Instagram, lead code, payments docs, `docs/archive/`.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/s/[slug]/            server render config and block field definitions from 030 (share fields, not renders)
apps/core-api/src/partner/                     StorefrontPageEntity, validateStorefrontPage(), page API from 030
apps/pwa/src/app/[locale]/dashboard/partner/storefront/   settings page from 030 — add "Edit page"
apps/pwa/src/messages/fa.json                  type source for the editor dictionary keys
```

**Task-specific invariants.**

- **Stylesheet.** Import `@puckeditor/core/no-external.css`, never `puck.css`. The editor
  makes no third-party request.
- **What can be saved.** Every editor save passes the same API validator as 030. Rich text
  leaves the client only as a Tiptap JSON document. If Puck's rich-text field emits HTML,
  convert it with Tiptap `generateJSON` using exactly the allowed extension set before
  saving. The server still rejects strings.
- **Editor exposure.** The editor canvas is a same-origin, unsandboxed iframe. It must only
  ever load data the validator accepted. Admins and staff review storefronts through the
  public rendered page, never by opening a partner's editor.
- **Editor text.** All built-in editor text comes from the `dictionary` prop, sourced from
  messages in both locales. No Puck English text remains visible.

## 1. Outcome

An approved partner opens their storefront page in a visual editor. They add, remove,
reorder and edit blocks from the v1 set, and set the theme preset and logo from page
settings, with a live preview. Work autosaves as a draft. Pressing Publish makes the draft
the live storefront. The editor works right-to-left in Persian and fully in English.

## 2. Evidence and reason

The spike showed:

- the editor mirrors correctly under `dir="rtl"`;
- the 73-key `dictionary` covers its built-in strings;
- `no-external.css` removes the `cdn.puck.run` font request.

It also showed that a stored `<img onerror>` executed in the canvas and could read the
parent page's `localStorage`. That is why the 030 validator and JSON-only rich text are
preconditions here, not optional hardening.

## 3. Decided behavior

1. **Entity.** `StorefrontPageEntity` gains `draftData` (JSON, nullable) and
   `draftUpdatedAt`.
2. **API** (owner, approved partners):
   - `GET /partners/me/storefront-page` also returns `draftData`.
   - `PUT /partners/me/storefront-page/draft {data}` validates and saves the draft.
   - `POST /partners/me/storefront-page/publish` validates the draft, copies it to
     `publishedData`, increments `version` and clears the draft.
   - `DELETE /partners/me/storefront-page/draft` discards the draft.
   - 030's template and theme endpoints write to the draft when one exists. Otherwise they
     write to the published data, as before.
3. **Editor page.** `/dashboard/partner/storefront/edit` is a client page rendering `<Puck>`
   with a client config:
   - The fields are the same as 030's, shared rather than duplicated.
   - Previews are client-safe. `TourGrid` previews the partner's current selection through
     SWR; `PartnerProfile` uses the partner record.
   - Root fields are `theme` (preset select) and `logoAssetKey` (custom field using the 030
     upload).
   - `headerTitle` is localized. `TourGrid` has `permissions: {delete: false}` so a
     storefront always lists tours.
   - The editor loads `draftData ?? publishedData ?? default template`.
4. **Saving.**
   - `onChange` autosaves the draft, debounced to 2s, through `useSwrMutationHelper`. The
     page shows saved, saving and failed states.
   - A validation error from the API shows the failing block and keeps the local state.
   - `onPublish` calls publish. A "Discard draft" action returns to the published version
     after confirmation.
5. **Dictionary.** Add `partner.editor.puck.<dictionary-key>` for all keys of Puck's
   default dictionary, plus block and field labels, to `fa.json` then `en.json`. Map them
   into the `dictionary` prop.
6. **Settings page.** It links to the editor and shows "Unpublished changes" while a draft
   exists.
7. **Validator rule.** `validateStorefrontPage()` additionally requires exactly one
   `TourGrid`. Both 030 templates already satisfy this.

## 4. Scope

**In:** draft fields and endpoints; the editor page, client config and dictionary; the rich
text conversion; settings page entry; messages.

**Out:**

| Deferred | Why it stays out |
|---|---|
| New block types, slots, nested zones | Closed v1 set (030). |
| Version history or rollback beyond "discard draft" | Not requested. |
| Editing storefront tour pages | Fixed 028 layout. |
| Puck AI or cloud features | Not approved; nothing may call Puck services. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- **Editor flow:**
  - An approved partner adds a `Faq`, reorders blocks, changes the preset and edits rich
    text with bold and a link, then reloads.
  - The draft persists, and the live storefront is unchanged until Publish.
  - After Publish, `http://<slug>.localhost:8000` shows the change.
- **Draft safety:**
  - A draft containing a `RichText` HTML string, an unknown block or a `javascript:` link,
    sent directly with curl, is refused with 400.
  - The editor never receives such data, because none can be stored.
- **No `TourGrid` deletion:** the editor offers no delete action on `TourGrid`. A
  hand-crafted draft with zero or two `TourGrid` blocks is refused.
- **Editor UI:**
  - In `fa` (RTL) and `en` at 1280px, no built-in Puck English string is visible apart from
    partner-entered content.
  - The browser network log shows no request to `cdn.puck.run` or any other third-party
    host.
  - At 375px the editor page shows a clear "use a larger screen" state rather than a broken
    layout.
- **Regression:** the 030 settings page and template switch still work while no draft
  exists.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Storefront pages (draft/publish, editor security conditions). |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
