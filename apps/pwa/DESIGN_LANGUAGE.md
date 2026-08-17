# Design language

This is the visual source of truth for the whole PWA: the traveler-facing public pages,
the shared navbar, footer, and authentication surfaces, and the signed-in dashboard.

The document is organized as one shared foundation plus per-surface rules. Read
"Shared foundations" for any visual work, then the section for the surface you are
touching. There is one token system for the whole app; do not create a parallel one.

Veravoy is a light-first, information-led travel product. The public experience borrows
the precision of premium SaaS interfaces without turning the traveler homepage into a
SaaS marketing page: the homepage remains the tour directory and `/for-agencies` remains
the separate agency pitch. The dashboard is an operating surface for agencies and
platform staff — the same visual language at higher density, tuned for repeated work
rather than first impressions.

This document defines the visual target. It does not by itself authorize a redesign.
Existing dashboard code deviates from several rules below; those deviations are named in
[Drift register](#drift-register) and converge when a surface is next touched under an
approved task, not in a speculative sweep.

## Authority and implementation sources

- Use this document for visual decisions and review criteria on every surface.
- Use `tailwind.config.ts` and `src/app/globals.css` for runtime token values.
- Reuse primitives in `src/ui/` and established patterns in `src/components/` before
  creating a new variant.
- Use the locale layout for Yekan Bakh and Inter; never assign both fonts in a component.
- Preserve approved UX, behavior, and content. Route structural, interaction, or copy
  changes through the UX process before applying visual work.
- Treat disagreement between this document and code as design-system drift. Call it out
  and reconcile both sources in one approved change rather than inventing a local value.

Each rule below is tagged with its status:

- **existing** — already implemented and consistent; preserve it.
- **revised** — implemented inconsistently; this document states which form wins.
- **new** — documented here first; adopt it in new work.

## Settled visual decisions

| Tension | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| Light / dark first | Light first, both surfaces | Travel imagery, fast public browsing, and long dashboard sessions on bright screens | A dark theme becomes product scope |
| One / two token systems | One system, app-wide | Two palettes cost more than one imperfect one and drift permanently | Never — replace the system instead of forking it |
| Airy / dense | Airy public shell, dense dashboard | Public browsing needs calm; operating a queue needs facts per screen | Research shows a different working need |
| Expressive / quiet chrome | Quiet chrome everywhere | Content and data supply meaning; UI supplies trust | A new brand direction is approved |
| Borders / shadows | Borders by default | Produces crisp grouping without floating-card noise | A surface must visually float |
| Marketing / directory homepage | Directory | The primary public job is finding tours | Product scope changes |
| Green / neutral selection | Green marks selection and intent | Selection is an action state, not decoration | A second brand accent is approved |

Do not average these decisions with a contradictory reference product. Record and approve
a new decision when the product context changes.

## Principles

1. **Calm clarity** — create one dominant action and hierarchy through weight, color,
   and spacing → forbid competing calls to action, oversized decoration, and multiple
   saturated accents. Review: can the reader identify the next action quickly?
2. **Precision before personality** — let product information and predictable controls
   carry the experience → forbid novelty navigation, decorative UI metaphors, and clever
   labels. Review: does every visual treatment improve scanning, action, or trust?
3. **Borders before elevation** — separate surfaces through fine borders and tonal
   contrast → forbid stacked glass panels, permanent heavy shadows, and glow effects.
   Review: is every shadow attached to a surface that actually floats or lifts?
4. **Compact, not crowded** — keep decision-relevant facts visible in a tight rhythm →
   forbid low-information oversized cards and dense walls without grouping. Review: can
   the reader compare items without losing meaningful whitespace?
5. **Green signals intent** — reserve primary green for actions, selection, focus, and
   meaningful highlights → forbid green-washed pages and white labels on primary green.
   Review: does every green element communicate a state or action?
6. **Status is a system, not a decision** — express state through the shared semantic
   tone set → forbid per-domain color inventions and color as the only signal. Review:
   would this status read the same on another page?
7. **Imagery carries emotion; data carries the dashboard** — use real tour photography
   for public warmth and keep dashboard chrome neutral so data is the strongest element
   → forbid generic SaaS illustration, decorative gradients, and unrelated stock imagery.
   Review: would the surface still be coherent with different content?
8. **Quiet motion, immediate feedback** — use short motion to explain interaction and
   state → forbid parallax, autoplay spectacle, long reveals, and layout-shifting hover
   effects. Review: does motion clarify what changed?
9. **Bilingual by construction** — give Persian and English equal typographic and
   directional care → forbid Latin-first geometry, physical left/right assumptions, and
   translated-sounding Persian. Review: was the rendered result checked in both locales?

---

# Shared foundations

These rules apply to every surface in the app.

## Color

### Brand and structural tokens

| Role | Tailwind token | Value | Use when | Never use for | Status |
| --- | --- | --- | --- | --- | --- |
| Brand/action | `primary` | `#84C82B` | Filled actions, selected controls, focus, small intent highlights | Body text, large backgrounds, or decoration | existing |
| On-primary ink | `primary-ink` | `#17320B` | Text and icons on `primary` | Text on neutral or dark surfaces | existing |
| Brand ink | `brand-ink` | `#00382F` | Brand name and highest-emphasis display text | Every heading or paragraph | existing |
| Canvas | `canvas` | `#F7F8F4` | App background behind panels, and subtle hover fill | Raised controls that need surface contrast | existing |
| Surface | `white` | `#FFFFFF` | Panels, cards, rows, menus, and modal surfaces | Page-wide background or white-on-primary text | existing |
| Divider | `line` | `#E2E7DE` | Default borders and separators, both surfaces | Text or prominent interactive boundaries | revised |
| Text accent | `primary-700` | `#4D7F1C` | Green text/icons on light surfaces | Filled-control backgrounds | existing |
| Primary hover | `primary-400` | `#9BD045` | Hover for primary filled controls | A second accent color | existing |
| Primary soft | `primary-50` / `primary-200` | `#F5FBEA` / `#D7EDAA` | Selected rows, active navigation, quiet callouts, primary-tinted borders | Large decorative panels | revised |

Use the full `primary-50`–`primary-950` ramp only through `tailwind.config.ts`.
`#84C82B` is the brand color, not a readable text color on white. White does not provide
sufficient contrast as ordinary text on primary green; use `primary-ink` instead.

### Neutrals: which scale for which job

The app carries two neutral vocabularies. They are not interchangeable, and this is the
rule that keeps one token system honest:

- **Borders, dividers, and separators → `line`.** `border-line`, `divide-line`.
  Not `border-slate-100/200/300`.
- **Text and icon ink → the Tailwind `slate` ramp.** `slate-900`/`slate-800` for primary
  headings, `slate-700` for body, `slate-600`/`slate-500` for secondary, `slate-400` for
  metadata and muted icons. This is deliberate and used on both surfaces today.
- **Surfaces → `white` on a `canvas` page background.** `bg-slate-50` is legal only as a
  *quiet inset* — a nested well inside a white panel, or a neutral hover fill — never as
  the panel surface itself.

Do not introduce `gray`, `zinc`, `stone`, or `neutral` ramps. `slate` is the app's
neutral. **status: revised** — the dashboard currently uses `slate` borders and treats
`bg-slate-50` as a panel surface; see [Drift register](#drift-register).

Never use `text-muted-foreground`, `text-foreground`, `text-card-foreground`, `bg-muted`,
`bg-accent`, or any other shadcn-style token. None of them are defined in
`tailwind.config.ts` or `globals.css`, so they render as no color at all.

### Semantic status tones

One tone set expresses state across the whole app. Pick by meaning, not by domain.

| Meaning | Family | Chip classes | Examples |
| --- | --- | --- | --- |
| Success, active, ready, complete | `emerald` | `bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100` | published, ready, approved, online |
| In progress, scheduled, informational | `sky` | `bg-sky-50 text-sky-700 ring-1 ring-sky-100` | running, scheduled, validating |
| Pending, waiting, needs attention | `amber` | `bg-amber-50 text-amber-700 ring-1 ring-amber-100` | queued, awaiting review, warning |
| Failure, error, destructive, rejected | `red` | `bg-red-50 text-red-700 ring-1 ring-red-100` | failed, rejected, offline |
| Neutral, inactive, unknown, canceled | `slate` | `bg-slate-50 text-slate-600 ring-1 ring-slate-200` | draft, canceled, not configured, unknown |

**status: revised.** `rose` and `red` are both used for failure today; `red` wins.
`emerald-600` and `emerald-700` both appear; `-700` wins. `sky` is **new** as the
documented in-progress family.

Rules:

- Always pair a tone with text or an icon. Color alone never carries state.
- Keep the tone map in the domain's `*.types.ts` as a single exported record (the
  established pattern in `planner.types.ts` and `agencies.types.ts`), not inline per call
  site. Reuse it for every rendering of that status.
- Reserve `primary` green for actions and selection, not for status. A "success" status
  is emerald; a *selected row* is `primary-50`.
- Do not extend the set with a sixth family without an approved decision here.

## Typography

### Standard scale

| Role | Classes | Use when | Never use for |
| --- | --- | --- | --- |
| Page display | `text-[2rem] sm:text-[2.5rem] font-black leading-[1.2] tracking-[-0.035em]` | One public-page title | Card titles, repeated headings, or dashboard pages |
| Section heading | `text-xl sm:text-[1.75rem] font-black tracking-[-0.02em]` | Major public page sections | Small component groups |
| Page title (dashboard) | `text-xl font-bold lg:text-2xl` | The one `h1` on a dashboard page | Panel or card titles |
| Component heading | `text-[15px] font-bold` | Card and panel titles | Body copy |
| Body | `text-sm leading-6` | Explanations and descriptive content | Compact metadata |
| Interface label | `text-[13px] font-medium` or `font-semibold` | Buttons, inputs, filters, and actions | Long prose |
| Metadata | `text-xs` with a deliberate text color | Dates, prices, tags, and supporting facts | Primary instructions or actions |

### Dense tier (dashboard only) — status: new

Dashboard surfaces may additionally use these sizes. They are illegal on public pages.

| Role | Classes | Use when | Never use for |
| --- | --- | --- | --- |
| Dense body | `text-[13px] leading-relaxed` | Row content and modal descriptions in tight layouts | Public body copy |
| Dense metadata | `text-[12px]` | Secondary row facts, timestamps, counts | Anything a reader must act on |
| Chip / micro-label | `text-[11px] font-medium` | Status chips, badges, table column labels | Sentences, or any text below 4.5:1 contrast |
| Section eyebrow | `text-xs font-semibold uppercase tracking-wide text-slate-400` | Labeling a group inside a row or panel | Page or panel titles |

Do not go below `text-[11px]`. Do not use the dense tier to fit content that a better
layout would fit at `text-sm` — density is for information rate, not for overflow rescue.

Use Yekan Bakh for Persian and Inter for English through the locale layout. Keep display
tracking subtle and inspect Persian joins and mixed-script labels before accepting it.
Avoid adding a new type size when an existing role fits.

## Spacing and layout

- Use the Tailwind 4px scale. Prefer `gap-2`–`gap-4` within a component, `gap-5`–`gap-8`
  between groups, and `gap-10`–`gap-16` between public page sections.
- Keep app shells at `max-w-6xl` — public with `px-4 sm:px-6 md:px-8`, dashboard with the
  `p-4` shell padding it already uses.
- Keep page shells airy and information inside filters, rows, and cards compact.
- Use grid or flex `gap-*`; do not use physical or reversal-dependent spacing utilities.
  `space-x-reverse` is not used in new UI.
- Preserve a useful tap target for touch actions. Do not achieve visual compactness by
  making the target depend on tiny text alone. Interactive rows and icon-only buttons
  keep a 44×44px target even when the glyph is 16–20px.

## Geometry and elevation

| Token | Value | Use when | Never use for | Status |
| --- | --- | --- | --- | --- |
| `rounded-lg` | 8px | Buttons and compact controls | Large grouped surfaces | existing |
| `rounded-xl` | 12px | Inputs, selects, menus, medium controls, nav items | Mixing radii within one control family | existing |
| `rounded-2xl` | 16px | Panels, cards, grouped filters, list shells, modals | Every nested container | revised |
| `rounded-full` | 9999px | Avatars, status dots, chips, true tags | Default buttons or containers | existing |
| `border-line` | 1px `#E2E7DE` | Normal surface separation | Emphasizing a destructive or selected state | revised |
| `ring-1 ring-<tone>-100` | 1px | Status chip edges | Structural borders | new |
| `shadow-lift` | `0 16px 36px -28px rgb(0 56 47 / 0.38)` | Menus, dropdowns, modals, raised search, interactive cards, temporary elevation | Every static panel or nested shadow stacks | existing |

`rounded-2xl` is the single panel radius. `rounded-3xl` is drift — it appears on list
shells that sit beside `rounded-2xl` panels doing the same job.

Panels are flat: `rounded-2xl border border-line bg-white`. Add elevation only when the
surface genuinely floats above the page. `shadow-lift` is the only elevation recipe; do
not use `shadow-sm`, `shadow-lg`, or `shadow-xl` as a substitute, and do not invent
arbitrary `shadow-[...]` values.

## Motion, focus, and icons

- Use `duration-200` with `ease-out` for color, border, opacity, and small transforms.
  Modal and drawer entry may use 300ms and exit 200ms — the established Headless UI
  transition timing.
- Animate opacity and transform; do not animate layout dimensions when it causes content
  shift. Keep image hover scaling subtle and clipped by its frame.
- Remove non-essential animation under `prefers-reduced-motion`; the global stylesheet
  supplies the baseline fallback.
- Give every interactive element a visible `focus-visible:ring-2 ring-primary
  ring-offset-2` or an equivalent treatment with equal visibility. Inputs may express it
  as `focus-within:ring-1 ring-primary` on the field wrapper.
- Use `@tabler/icons-react` for interface icons. Default to 16px in compact controls and
  20px for standalone actions, with a consistent stroke near 1.8 when explicitly set.
- Mark decorative icons `aria-hidden`; label icon-only actions. Do not use emoji as
  interface icons or mix icon families on one surface.

---

# Public surfaces

Traveler pages, `/for-agencies`, the shared public navbar and footer, and auth screens.

- Keep the shared navbar compact and visually subordinate to the page's primary job.
- Keep destination and departure-window search above homepage results with no marketing
  detour.
- Let tour photography be the strongest visual element and keep card chrome neutral.
- Keep one dominant action per decision area.
- Use `/for-agencies` for the agency pitch instead of inserting a marketing hero into
  the traveler directory.
- Use the standard type scale only. The dense tier is not available here.
- **Tour card:** keep the entire card as the link, photography dominant, metadata
  scannable, and the action label an affordance rather than a nested competing action.

---

# Dashboard surfaces

Everything under `src/app/[locale]/dashboard/` plus the shell in
`src/components/dashboard/`. The reader is an agency operator or platform staff member
doing repeated work, often returning to the same queue many times a day.

## Shell

**status: existing**, except where noted.

- The shell is `DashboardLayout`: `max-w-6xl` centered, `p-4`, `gap-6`, full height with
  internal scroll rather than page scroll. Content never scrolls the shell.
- Desktop (`lg+`): persistent sidebar (`min-w-72`, `rounded-2xl bg-white`) beside the
  main region.
- Mobile: sidebar collapses into a drawer opened from the navbar, plus a fixed bottom
  navigation bar capped at `BOTTOM_NAV_LIMIT` destinations. Both are filtered by the
  reader's role — never render a destination the reader cannot open.
- Navigation items: `rounded-lg`, icon + label, `gap-2`, `p-2`.
  - Active: `bg-primary-50 text-primary-700 font-semibold` — **status: revised**, the
    shell uses orange today.
  - Rest: `text-slate-700`, hover `bg-canvas`.
- The role switcher sits at the top of the menu and states the current identity. Keep it
  visible; a reader with multiple hats must always be able to see which one is active.
- Destructive shell actions (logout) use `text-red-600` inline, never a filled red
  button in the navigation.

## Page composition

The standard dashboard page is a vertical stack inside the main region, `gap-4`:

1. **Header panel** — `rounded-2xl border border-line bg-white p-4 lg:p-5`, containing
   the page `h1`, a one-line intro at `text-sm leading-6 text-slate-600`, and the single
   primary action aligned to the end.
2. **Filter panel** (when the page filters) — same panel treatment, a `grid` of controls
   that reflows to one column on mobile, and a "clear" affordance that appears only when
   a filter is active.
3. **Result panel** — same panel treatment, `grow overflow-auto`, holding the result
   count, the `DataView`, and pagination.

Keep one `h1` per page. Panel titles are component headings, not headings that compete
with the page title. Do not stack more than these three panels without a reason; a
dashboard page that needs more sections usually needs tabs.

## Lists, rows, and tables

- Prefer a **row list** over an HTML table. Rows reflow on mobile; tables do not. Use a
  real `<table>` only for genuinely tabular, uniformly-shaped data, and give it an
  `overflow-x-auto` wrapper.
- List shell: `divide-y divide-line overflow-hidden rounded-2xl border border-line
  bg-white`. Row padding `p-4 lg:p-5`.
- Row anatomy, in priority order: identifying name (`font-semibold text-slate-900`) →
  status chip → dense metadata line (`text-[12px] text-slate-500`, separated by a
  `·` marked `aria-hidden`) → actions at the end.
- Give every row a stable action position. Actions must not shift as content length
  changes between locales.
- Quiet insets inside a row — "no access", "not connected", empty sub-sections — use
  `rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500`.
- Truncate with `truncate` plus `min-w-0` on the flex parent, and never truncate the only
  copy of a fact the reader needs to act.

## Filters and controls

- Search field: `rounded-xl border border-line focus-within:ring-1 focus-within:ring-primary`,
  with an `sr-only` label and a submit affordance. **status: revised** — current fields
  ring slate.
- Selects: `rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700`,
  with an `sr-only` label and an explicit "all" option as the empty value.
- Every filter control has an accessible name even when the visual label is omitted.
- Filter state is visible: show the result count, and show the clear action only when
  something is filtered.

## Status chips

Use the shared semantic tones. Two shapes are legal:

- **Chip** (default): `inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px]
  font-medium ring-1` plus the tone classes.
- **Chip with dot**: the same, prefixed by `<span className="size-1.5 rounded-full
  bg-<tone>-500" />`. Use the dot only for live or polling states where the reader is
  watching for change (running, publishing, validating).

**status: revised** — `StatusPill` in the crawler domain uses a dot without a ring, while
the tone-map chips use a ring without a dot. The rule above is the target.

A neutral count or "you" marker is not a status: use `rounded-full bg-slate-100 px-2
py-0.5 text-[11px] text-slate-500` and keep it visually quieter than real status.

## Forms and modals

- Modals are the dashboard's primary editing surface. Use the shared `Modal`: white
  panel, `rounded-2xl` on `lg+`, bottom-sheet on mobile (`items-end`, translate-up
  entry), `max-h` capped with internal scroll. **status: revised** — the panel is
  `bg-slate-50` with `shadow-xl` today; the target is `bg-white` with `shadow-lift`.
- Modal anatomy: title row with an icon-only close button → scrollable body → action row
  pinned at the end with the primary action first in reading order.
- Inputs use the shared `Input`: `rounded-xl`, `border-line`, visible label or accessible
  name, `focus-within` ring, and inline error at `text-sm text-red-600` with
  `role="alert"` that does not move unrelated content.
- Validate on submit and on correction, not on every keystroke. Keep the error next to
  the field that caused it.
- Disabled submit while a mutation is in flight, with a visible pending state on the
  button itself. Never leave a submitted form looking idle.
- **Destructive confirmation** uses `ConfirmModal`: a `red`-toned icon, a message naming
  the specific thing being removed, and a confirm button in the red family. Cancel is a
  neutral secondary action. **status: revised** — the current component hardcodes orange
  and `bg-red-500 text-white`.

## Async, feedback, and permissions

- Every async collection renders through `DataView`. Loading, empty, error, and results
  occupy the same content position and the same panel — never swap the page layout.
- Give `DataView` real copy: `emptyMessage`, `errorTitle`, `errorMessage`, `retryText`,
  and an `onRetry` bound to the SWR `refresh`. Distinguish "no data yet" from "no results
  for these filters" — they need different copy and different actions.
- An empty state names what is missing and offers the action that resolves it, when one
  exists. An empty state with no action is a sentence, not a card full of decoration.
- Mutation feedback uses `react-toastify` (bottom-center, RTL-aware, configured in the
  locale layout). Toasts confirm transient outcomes; they never carry information the
  reader must keep. Persistent state belongs in the row or panel.
- Permission-shaped emptiness is not an error. When a role cannot see something, either
  omit it entirely or explain the restriction — never render a broken or disabled shell
  the reader cannot resolve.
- Preserve explicit unknown states for price, date, capacity, and connection status.
  Polish must not imply certainty the data does not provide.

## Dashboard density

- Panel padding `p-4 lg:p-5`; page stack `gap-4`; row groups `gap-2`–`gap-3`.
- The dense type tier is available here and expected in rows, chips, and metadata.
- Density applies to information, not to targets. Keep touch targets at 44×44px and keep
  the primary action of each row reachable without hover.

---

# Shared component and state contracts

- **Primary action:** `bg-primary text-primary-ink`; `primary-400` on hover, a visible
  focus ring, and reduced opacity plus blocked interaction when disabled.
- **Secondary action:** a neutral surface or `line` border. Do not create a second
  saturated action competing with the primary action. **status: revised** — `Button`'s
  `secondary` variant is `bg-slate-200` and `ghost` is `bg-white/20`; both should resolve
  to the neutral-surface and transparent-hover treatments respectively.
- **Destructive action:** red family, always behind a confirmation for irreversible
  effects, and never the default focus target in a dialog.
- **Input/search:** white surface, `line` border, clear label or accessible name, visible
  focus, meaningful placeholder, and inline error that does not move unrelated content.
- **Floating surface:** white surface, `line` border where appropriate, and at most
  `shadow-lift`. Keep modal focus trapping, dismissal, and reduced-motion behavior intact.
- **Async collection:** loading, empty, error, and results share one content position.
- **Tabs:** one variant per surface. The `underline` variant uses `border-primary
  text-primary-700` when active. **status: revised** — the `pills` variant uses orange
  and rose, and the `underline` variant references undefined shadcn tokens.

Design only applicable states, but never omit relevant hover, focus-visible, active,
selected, disabled, loading, empty, error, success, destructive confirmation, or recovery
states.

# Localization, RTL, and responsiveness

- Use logical positioning and spacing utilities: `start`, `end`, `ms`, `me`, `ps`, and
  `pe`.
- Give directional arrows an explicit `ltr:` or `rtl:` treatment; transforms do not
  mirror automatically.
- Wrap phone numbers, Latin identifiers, URLs, and handles in `dir="ltr"` so they render
  correctly inside Persian text.
- Format dates, numbers, prices, and relative times with the next-intl formatters
  (`useFormatter`, `useNow`). Never call `toLocaleString('fa-IR')` directly.
- Treat narrow layouts as a priority and reflow problem, not a scaled-down desktop.
  Keep the primary action and decision facts visible before secondary detail.
- Verify changes in both `/` and `/en`, including mixed Latin names, long labels,
  numbers, dates, prices, image overlays, and empty/error copy.
- Add Persian message keys before English because Persian is the catalog type source.
  Dashboard strings live under `dashboard.*` and are never hardcoded in a component —
  several existing domains still hardcode Persian labels; see below.

# Drift register

Known deviations between this document and the code, as of the last audit. Each is a
convergence target for the next approved task on that surface, not a reason for a
speculative sweep. Remove a row when it is resolved.

| Location | Deviation | Target |
| --- | --- | --- |
| `dashboard.component.menu-items.tsx`, `dashboard.component.bottom-navbar.tsx` | Active nav uses `bg-orange-50 text-orange-500` | `bg-primary-50 text-primary-700` |
| `dashboard.component.navbar.tsx` | Drawer brand title is `text-rose-500` | `text-slate-900`, matching the desktop navbar |
| Dashboard-wide | Borders use `border-slate-100/200/300` | `border-line` |
| Dashboard-wide | `bg-slate-50` used as a panel surface | `bg-white` panels on the `canvas` page background; `slate-50` only as a nested inset or hover |
| Dashboard-wide | `rounded-3xl` on list shells beside `rounded-2xl` panels | `rounded-2xl` |
| Dashboard-wide | `shadow-sm` / `shadow-lg` / `shadow-xl` / arbitrary `shadow-[...]` | Flat panels, `shadow-lift` for real elevation |
| Dashboard-wide | `rose` used for failure states alongside `red` | `red` family |
| Dashboard-wide | Stray `gray-*` and `blue-*` utilities | `slate` for ink, the semantic tone set for status |
| `crawler.component.status-pill.tsx` | Dot without ring; Persian labels hardcoded in the component | Ring-based chip, dot only for live states; labels via `next-intl` |
| `ui.button.tsx` | `secondary` is `bg-slate-200`; `ghost` is `bg-white/20` | Neutral surface and transparent-hover treatments |
| `ui.input.tsx` | `space-x-reverse`; slate borders and focus ring | Logical spacing, `border-line`, `ring-primary` |
| `ui.modal.tsx` | `bg-slate-50` panel with `shadow-xl` | `bg-white` with `shadow-lift` |
| `ui.card.tsx` | `text-card-foreground` (undefined token) | Remove; set ink explicitly |
| `ui.label.tsx` | `shadow-rose-500/5 shadow-lg`, `space-x-reverse` | `shadow-lift` if elevation is needed; logical spacing |
| `confirm-modal.tsx` | Orange icon, `bg-red-500 text-white` confirm, hardcoded Persian defaults | Red-family tone, localized copy |
| `ui.tabs.tsx` | `pills` uses orange/rose; `underline` uses undefined shadcn tokens | Primary-based active state, defined tokens |
| `dataView/*` | `text-muted-foreground` (undefined); hardcoded Persian defaults | `text-slate-500`; localized copy from the caller |
| 16 call sites app-wide | Undefined shadcn tokens (`muted-foreground`, `foreground`, `muted`, `accent`) | Defined tokens only |

# Do / don't review gallery

1. Do use `primary-ink` on a primary button; don't use white text on primary green.
2. Do reserve green for intent, action, and selection; don't wash pages in brand green
   and don't use it for status.
3. Do use `border-line` for every structural border; don't reach for `border-slate-200`.
4. Do use `slate` for text ink; don't use it for borders or panel surfaces.
5. Do use the five semantic tones for status; don't invent a per-domain color.
6. Do keep the status tone map in the domain's `*.types.ts`; don't inline tone strings at
   each call site.
7. Do keep panels flat with `border-line`; don't add a shadow to every card.
8. Do use `shadow-lift` for real elevation; don't stack custom shadow recipes.
9. Do keep one radius per component family; don't mix `rounded-lg`, `xl`, `2xl`, and
   `3xl` within the same role.
10. Do use the dense tier on dashboard rows and chips; don't use it on public pages or
    below `text-[11px]`.
11. Do reserve pills for compact status and metadata; don't make every button a pill.
12. Do let tour photography provide public emotion; don't add decorative gradients or
    generic SaaS illustration, and don't decorate the dashboard.
13. Do expose one dominant action per page and per row; don't give every link
    primary-button emphasis.
14. Do use Tabler icons with consistent size and stroke; don't use emoji or mixed icon
    families as UI chrome.
15. Do use logical layout utilities; don't hard-code left/right or rely on
    `space-x-reverse` for new UI.
16. Do wrap phone numbers and Latin strings in `dir="ltr"`; don't let them reorder inside
    Persian text.
17. Do render async state through `DataView` in the result panel; don't replace the page
    with unrelated loading, empty, or error layouts.
18. Do write distinct copy for "no data yet" and "no results for these filters"; don't
    ship one generic empty message.
19. Do use toasts for transient mutation outcomes; don't put state the reader must keep
    into a toast.
20. Do preserve honest unknown-data states; don't use polish to imply unavailable facts.
21. Do design visible keyboard focus; don't remove outlines without an equivalent.
22. Do keep 44×44px targets in dense rows; don't shrink the target with the text.
23. Do use short functional motion; don't add autoplay, parallax, or layout-shifting
    hover effects.
24. Do route every string through `next-intl`; don't hardcode Persian in a component.
25. Do verify Persian and English at narrow and wide widths; don't approve from one LTR
    desktop screenshot.
26. Do use only tokens defined in `tailwind.config.ts`; don't use shadcn-style names that
    silently render as no color.

# Provenance and review

- **Existing product constraint:** homepage as directory, separate agency pitch,
  automatic locales, light theme, role-filtered dashboard navigation, and current
  tour-card behavior.
- **Implemented design-system decision:** token values, font loading, `shadow-lift`,
  Tailwind spacing/radius scales, Tabler icons, `DataView` async contract, the
  `react-toastify` feedback channel, and the shell's three-panel dashboard composition.
- **Approved visual preference:** restrained premium-SaaS precision, border-first
  surfaces, compact information, quiet motion, photography-led public warmth, one token
  system app-wide, and a dashboard density tier.
- **Accessibility/platform requirement:** contrast, visible focus, keyboard access,
  reduced motion, responsive reflow, touch targets, and correct RTL behavior.

Before handoff, verify the rendered surface at narrow and wide widths in Persian and
English, exercise applicable interaction and async states, inspect the accessibility
snapshot and screenshot, and run the scoped PWA lint command. On dashboard surfaces,
verify with a role that can actually reach the route rather than relaxing a route guard.
Do not call the result accessible or user-tested without corresponding evidence.
