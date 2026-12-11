# Design language

This is the visual source of truth for the whole PWA: the traveler-facing public pages,
the shared navbar, footer, and authentication surfaces, and the signed-in dashboard.

The document is organized as one shared foundation plus per-surface rules. Read
"Shared foundations" for any visual work, then the section for the surface you are
touching. There is one token system for the whole app; do not create a parallel one.

monno (مونو) is a light-first, information-led travel product. The public experience borrows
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

## Brand and design references

The product's brand is **monno** (مونو), its public domain is `monno.ir`, and the
primary color is `#FF3853`. The approved Persian wordmark in
`public/images/monno-wordmark.svg` combines the mark with its lettering in the public and
dashboard shells; `public/images/logo.svg` remains the standalone mark. The support and privacy addresses use the same domain; mailbox delivery and
deployment configuration still need to be verified separately.

For future UX work, the owner chose the following references. They are inspiration for
the named jobs, not an instruction to copy their layouts or introduce their product flows:

- [Airbnb — travel search](https://mobbin.com/screens/4d66f8d0-7d45-4b19-b855-34828a46239e) for the traveler **UX**: search bar, destination row, photo-first listing grid.
- [Rappi — home](https://mobbin.com/screens/6d8531f7-e2da-432c-97ef-42e4f0475c96) for the public **visual style only** (it is a delivery app, not a travel one):
  pill search and chips, soft shadows instead of borders, large radii, solid brand fills
  with white content. Take none of its flows, promo banners or category tiles.
- [folk — lead workspace](https://mobbin.com/screens/f5c38460-c130-4deb-b7e0-e955ee0298e2) for the agency dashboard's practical workflow.
- [Stripe — customer list](https://mobbin.com/screens/ab9ed449-1e64-4dbe-8be4-b98b53831762) for usable, scannable operational lists.

## Settled visual decisions

| Tension | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| Light / dark first | Light first, both surfaces | Travel imagery, fast public browsing, and long dashboard sessions on bright screens | A dark theme becomes product scope |
| One / two token systems | One system, app-wide | Two palettes cost more than one imperfect one and drift permanently | Never — replace the system instead of forking it |
| Airy / dense | Airy public shell, dense dashboard | Public browsing needs calm; operating a queue needs facts per screen | Research shows a different working need |
| Expressive / quiet chrome | Quiet chrome everywhere | Content and data supply meaning; UI supplies trust | A new brand direction is approved |
| Borders / shadows | Borders by default; public traveler pages group with `surface-soft` tiles instead | Crisp grouping without floating-card noise; on white, untinted borderless cards ran together | A surface must visually float |
| Public / dashboard style | Airbnb structure in Rappi's visual style on public traveler pages; quiet bordered style in the dashboard | Browsing needs warmth, operating a queue needs density | A new brand direction is approved |
| White / dark on coral | White, always | Owner decision; the contrast cost is recorded under Color | The fill moves to `primary-600` |
| Marketing / directory homepage | Directory | The primary public job is finding tours | Product scope changes |
| Brand / neutral selection | The brand accent marks selection and intent | Selection is an action state, not decoration | A new brand direction is approved |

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
5. **Brand color signals intent** — reserve primary coral for actions, selection, focus,
   and meaningful highlights → forbid color-washed pages and dark labels on primary.
   Review: does every brand-colored element communicate a state or action?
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
| Brand/action | `primary` | `#FF3853` | Filled actions, selected controls, focus, small intent highlights | Body text or page-wide decoration | revised |
| On-primary ink | `primary-ink` | `#FFFFFF` | Text and icons on `primary` (always white) | Text on neutral or dark surfaces | revised |
| Brand ink | `brand-ink` | `#201C1D` | Brand name and highest-emphasis display text | Every heading or paragraph | revised |
| Canvas | `canvas` | `#FAF9F9` | App background behind panels, and subtle hover fill | Raised controls that need surface contrast | revised |
| Surface | `white` | `#FFFFFF` | Panels, cards, rows, menus, and modal surfaces; the page background of public traveler pages | Dashboard page-wide background | revised |
| Soft surface | `surface-soft` | `#F5F2F2` | Tiles for repeated items on white public pages (tour cards), turning `white` on hover | Dashboard panels or page backgrounds; text lighter than `slate-600` on it (slate-500 drops to 4.3:1) | new |
| Divider | `line` | `#E9E4E5` | Default borders and separators, both surfaces | Text or prominent interactive boundaries | revised |
| Text accent | `primary-700` | `#B5122D` | Accent text/icons on light surfaces | Filled-control backgrounds | revised |
| Primary hover | `primary-600` | `#E51D3B` | Hover for primary filled controls — darker, so white content gains contrast | A second accent color | revised |
| Primary soft | `primary-50` / `primary-200` | `#FFF1F3` / `#FFC5CD` | Selected rows, active navigation, quiet callouts, primary-tinted borders | Large decorative panels | revised |

Use the full `primary-50`–`primary-950` ramp only through `tailwind.config.ts`.
`#FF3853` is the brand color, not a readable body-text color on white. Content on a
primary fill is always white (`primary-ink`), never dark. This is an owner decision with a
known cost: white on `#FF3853` is 3.53:1, which passes WCAG AA only for icons and large
text (≥ 24px, or ≥ 18.66px bold — 14 *points*, not 14px). Our 13–14px button labels do
**not** pass. Keep them bold, and do not describe them as AA-compliant. `primary-600`
(hover) reaches 4.59:1 and would pass as the resting fill if that is ever wanted. For
brand-colored text on white use `primary-600` or `primary-700`; plain `primary` is
allowed only for the wordmark and display text ≥ 24px. Because the brand color is close to
the destructive red family, always distinguish action and status with text, icons, and
placement rather than color alone.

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
- Reserve `primary` for actions and selection, not for status. A "success" status
  is emerald; a *selected row* is `primary-50`.
- Do not extend the set with a sixth family without an approved decision here.

## Typography

### Standard scale

| Role | Classes | Use when | Never use for |
| --- | --- | --- | --- |
| Page display | `text-[2rem] sm:text-[2.5rem] font-black leading-[1.2] tracking-[-0.035em]` | One public-page title | Card titles, repeated headings, or dashboard pages |
| Directory title (homepage) | `text-[1.5rem] sm:text-[1.875rem] font-black tracking-[-0.03em]`, centred | The homepage `h1` above search | Other pages |
| Tour detail title | `text-2xl sm:text-[2rem] font-black tracking-[-0.025em]` | The `h1` of `/tours/[id]` | Card titles |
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
| `border-line` | 1px `#E9E4E5` | Normal surface separation | Emphasizing a destructive or selected state | revised |
| `ring-1 ring-<tone>-100` | 1px | Status chip edges | Structural borders | new |
| `shadow-lift` | `0 16px 36px -28px rgb(32 28 29 / 0.38)` | Menus, dropdowns, modals, raised search, interactive cards, temporary elevation | Every static panel or nested shadow stacks | revised |

In the dashboard `rounded-2xl` is the single panel radius, and `rounded-3xl` is drift. On
public traveler pages the panel radius is `rounded-3xl` and actions are `rounded-full`;
see [Public visual style](#public-visual-style-new).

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

## Public visual style (new)

Public traveler pages follow Airbnb's structure in Rappi's visual style (see "Brand and
design references"). The dashboard keeps the quiet, bordered operating style.
`tours/tours.component.browser.tsx` and its children are the reference implementation.

- **Canvas:** public pages sit on `white` with a white, translucent sticky navbar; the
  logo mark and `monno` wordmark are `primary`.
- **Search band:** short and centred, like Airbnb's: a compact `h1` (24–30px) with a
  one-line lede (hidden on mobile), then the search pill, on a `surface-soft`→`white`
  band closed by a `border-line` edge that marks where browsing starts. On a 900px-tall
  desktop the results heading must start above the fold with the first card row visible.
- **Search:** one `rounded-full` pill — labelled "where" and "when" segments and a round
  `primary` button with a white icon — floating on a soft shadow rather than a heavy
  border. "When" is a dropdown segment showing the current choice (`primary-700` bold
  once it filters); its menu marks the selection with a `primary` icon and a check.
  Below `md`, "when" moves to chips under the pill.
- **Navbar:** sign-in is a dark (`brand-ink`, white text) pill, not coral — coral stays
  with the traveler's search. Signed in, it becomes a white account pill whose menu lists
  bookings and profile first, then only the panels that account has.
- **Results header:** the count as a section heading, with the active filters restated
  beside it as removable `primary-50` chips plus "clear all", so the list reads as the
  answer to the search.
- **Chips:** filters are `rounded-full` chips with an icon; selected is a `primary` fill
  with white content, unselected is white with `ring-line`.
- **Tour card:** a `rounded-3xl` `surface-soft` tile with no border — on a white page
  the tint is what tells one card from the next. The photo is inset (`p-2`,
  `rounded-[1.25rem]`) and carries pill badges (white for facts, `primary` for "bookable
  on monno"); destination, title, dates and hotel sit under it, then a `line` divider
  before price and agency. Hover turns the tile `white` with `shadow-lift`. Body text on
  the tile is `slate-600` or darker.
- **Destination row:** round-cornered photo tiles derived from the listing — never
  curated or invented — that filter the results; selected gets a `primary` ring.
- **Buttons and pagination:** public calls to action and page numbers are `rounded-full`.
  One filled `primary` per decision area; the rest are `slate-100` pills, at least 48px
  tall on the tour page.
- **Tour detail** (`tours/tours.component.detail.tsx`, shared with partner storefronts):
  - Title, agency's title and status chips come first, then a two-column body.
  - The photo stays beside the sticky price card, not full-bleed like Airbnb: reaching the
    agency is the page's conversion, so its action stays above the fold. Without a photo
    the placeholder is a short band, not an empty 16:9 picture.
  - Facts share one `surface-soft` panel; hotel options are one bordered list with `line`
    dividers; services are a plain checked list. No box per item.
  - Amber is only for tours that need reconfirming. The general disclaimer is neutral.
  - Something that is not an action ("no phone recorded") must not look like a button.
  - On phones the bottom bar holds price, request, call and book, and must fit 360px.
- Do not bring this style into the dashboard; it would break the borders-by-default rule
  that dashboard density depends on.

- **Booking** (`tours/tours.component.book-form.tsx`, `tours.component.book-summary.tsx`):
  a checkout in Airbnb's and GetYourGuide's shape on the white public canvas.
  - One step at a time in a `rounded-3xl` bordered card, under a step indicator: current
    is a `primary` number, done a `brand-ink` check, upcoming `slate-100`. Below `sm` only
    the current step is named. A sticky summary card sits beside the steps; below `lg` it
    comes first and the total is restated beside the submit.
  - The final action names the acceptance ("Accept the policy and book") directly under
    the policy table, instead of a separate checkbox.
  - Choices are option rows: selected is `primary` border with `primary-50` and a ring.
  - The guest sign-in step is the login card itself, without a step card around it.
  - A partner hand-off adds a `surface-soft` note naming the partner, above the steps.
  - One coral fill per area: the submit, or the login card's own submit.
- **Login** (`components/auth/auth.component.modal.tsx`): one centred `max-w-[28rem]` card
  on the `surface-soft`→`white` band, with no decorative half.
  - Order: phone or email, the coral submit, "or", then Google.
  - The channel tabs are neutral (`white` on `slate-100`), so submit is the only coral fill.
  - Fields use 16px text; smaller text makes iOS zoom the page on focus.
  - Wording follows the visitor. A `redirect` to `/tours`, `/orders` or `/payments` is a
    traveler and must not be greeted as an agency.

## Lessons from the monno redesign (2026-12-02)

Owner feedback and what it settled. Read before the next public-page session.

| Owner feedback | What it settled |
| --- | --- |
| Dark content on coral is wrong | White on `primary`; dark text there is always a bug |
| Rappi is not a travel app | Take its look only. Airbnb decides structure and flow |
| Tour cards cannot be told apart | `surface-soft` tile per card; borderless on white was not enough |
| Search section too tall, results not noticed | Short centred band with an edge; results get a counted heading, restated filters, and start above the fold |
| The active departure option was unclear | Dropdown segment showing its value on desktop, chips on mobile |
| The menu opened from the wrong side | A drawer opens from its trigger's edge (`start`), mirrored in RTL |
| Rings and borders were clipped | `overflow-x-auto` clips vertically too: pad the scroller and pull it back with a negative margin |
| The clear button was weak | Filled round control that returns focus to the input |
| The headline was vague | Say concretely what the page offers. Do not promise "compare": that feature is parked |
| Agency login competed with search | Dark pill; coral stays with the traveler's task |

Working knowledge:

- **Phone checks need device emulation.** Resizing the Chrome window stops at about 500px
  and hid four defects that showed at 360px. Verify at 360px.
- **A stale dev server can look like a design bug.** Changes to `tailwind.config.ts` and,
  at times, message catalogs need a `pnpm dev:front` restart. Check the computed style
  before changing code.
- **Tailwind generates only classes it scans.** `src/libs/` was missing from `content`, so a
  `ring-*` color used only there fell back to default blue. It is scanned now; check the
  list when adding a source folder. (Boilerplate-owned file: carry the line upstream.)
- **Mixed-language values:** use `<bdi>`, not `dir="auto"` on a block. `dir="auto"` moves
  Latin names to the opposite edge of a Persian page.
- **Measure contrast, do not estimate it.** On `surface-soft`, `slate-500` is 4.28:1
  (fails), `slate-600` 6.81:1, `primary-600` 4.13:1 (fails as small text), `primary-700`
  6.11:1. `slate-400` on white is 2.56:1: icons only.
- **Mock tours:** `NEXT_PUBLIC_MOCK_TOURS=true` in `apps/pwa/.env.local`, then restart. They
  cover bookable, sold-out, stale, no-price and no-photo tours in both languages. Every
  import of `tours.mock.ts` needs an inline `NODE_ENV` check to stay out of production.
- **English checks:** every visitor gets Persian, so run the frontend with
  `LOCALE_OVERRIDE=en` to see English. It saves a `NEXT_LOCALE` cookie shared by every
  localhost port.

Settled afterwards:

- The destination row is titled "مقصدها" / "Destinations". It ranks by number of listed
  tours, which is not evidence of popularity.
- The tour disclaimer follows the tour: bookable tours say they can be booked on monno.
- A tour is shown only in its own language; in the other locale it is a 404
  (`docs/engine/localization.md` §"Crawled content").

## Storefront theme presets

Partner storefronts (`app/[locale]/s/`) carry the partner's brand through one of fourteen
presets or their own brand color (`custom`). Light bands: `meadow`, `turquoise`, `sky`,
`lavender`, `saffron`, `sand`, `clay`; bold bands: `forest`, `harbor`, `ocean`, `indigo`,
`plum`, `night`, `sunflower`. No preset is coral or red: coral is monno's action color.
Values live in `src/libs/storefront/storefront.theme.ts`.

- **A brand color is one input, never a text color.** `deriveTheme()` uses it as-is for
  the hero band, picks white or a near-black ink for the text on it, and derives `ink`,
  `accent` and `tint` from its hue, darkening each until every pairing below passes.
  Black always passes, so any `#rrggbb` yields a legible theme. The six newer presets
  are derived the same way from a seed color. Partners still supply no font or CSS.
- Change `deriveTheme()` only with a contrast sweep over random colors (every pairing
  below at 4.5:1 or more).

- The storefront shell sets six variables per preset — `--sf-ink`, `--sf-accent`,
  `--sf-hero`, `--sf-hero-ink`, `--sf-hero-muted`, `--sf-tint` — and Tailwind exposes them
  as `storefront-*` colors (`tailwind.config.ts`).
- The `storefront-*` colors are legal only inside the storefront shell, where the
  variables are defined. Elsewhere they resolve to nothing.
- Each preset only recolors headings, accents, the hero band, quiet panels, the partner's
  avatar, and the filter count and current page number (white on `accent`). Body text,
  borders, cards, focus rings and status tones keep the shared tokens, so a preset cannot
  change state meaning. Coral appears only on the action that leaves for monno.
- Every text pairing passes 4.5:1: `ink` and `accent` on white, canvas and `tint`; white on
  `accent`;
  `hero-ink` and `hero-muted` on `hero`; slate-700 body text on `tint`. Re-measure all of
  them when adding or changing a value.
- A Hero with a cover photo ignores the preset's hero colors: its text is white over a
  uniform black scrim of at least 55%, which leaves even a pure white photo at #737373 and
  white text at 4.5:1 or more. Do not lighten the scrim or make it a gradient: a long
  title can reach the top of the band.

Storefront layout (redesigned 2026-12-02), in the public visual style:

- **The partner comes first.** The header carries the partner's logo, or their initial on
  the theme color. A partner card (bio and channels) sits beside "who does what" at the end
  of every page, after Airbnb's "Meet your host"; the home page drops it when the partner
  added a PartnerProfile block.
- **The hero is short and centred.** Tours must start on the first phone screen.
- **Filters** are one pill bar from `md` and collapse behind a "Filters" button with an
  active count on phones. Phone inputs are 16px, or iOS zooms on focus.
- **Tour cards** drop the "bookable on monno" badge: every storefront tour is bookable.
- **The editor draws the same markup.** Change blocks in `storefront.component.blocks.tsx`,
  and keep the editor's `PreviewRoot` in step with `StorefrontShell`.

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
  navigation bar capped at `BOTTOM_NAV_LIMIT` destinations. Both follow the active
  workspace — never render a destination the reader cannot open.
- Navigation items: `rounded-lg`, icon + label, `gap-2`, `p-2`.
  - Active: `bg-primary-50 text-primary-700 font-semibold` — **status: revised**, the
    shell uses orange today.
  - Rest: `text-slate-700`, hover `bg-canvas`.
- The switcher sits at the top of the menu and states the active workspace, or the agency's
  name in the agency workspace. Keep it visible; a reader with several workspaces must
  always be able to see which one is active. The menu, the bottom bar and the page always
  belong to the same workspace.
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
  saturated action competing with the primary action. `Button` carries four non-primary
  variants: `secondary` (neutral fill), `outline` (line border, transparent),
  `white` (line border, white fill), and `ghost` (transparent, canvas hover).
- **Destructive action:** red family, always behind a confirmation for irreversible
  effects, and never the default focus target in a dialog.
- **Input/search:** white surface, `line` border, clear label or accessible name, visible
  focus, meaningful placeholder, and inline error that does not move unrelated content.
- **Floating surface:** white surface, `line` border where appropriate, and at most
  `shadow-lift`. Keep modal focus trapping, dismissal, and reduced-motion behavior intact.
- **Async collection:** loading, empty, error, and results share one content position.
- **Tabs:** one variant per surface. The `underline` variant uses `border-primary
  text-primary-700` when active; `pills` uses `bg-primary-50 text-primary-700`
  (`Tabs`) or filled `bg-primary text-primary-ink` (`TabPanel`).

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
  Dashboard strings live under `dashboard.*` and are never hardcoded in a component.

# Drift register

Known deviations between this document and the code. Each is a convergence target for the
next approved task on that surface, not a reason for a speculative sweep. Remove a row
when it is resolved.

**The dashboard shell (`src/components/dashboard/`) and the shared primitives
(`src/ui/`) have been migrated and are now the reference implementations.** Read those
files first when you need an example of a rule in practice. Domain pages under
`src/app/[locale]/dashboard/` have not been migrated.

| Location | Deviation | Target |
| --- | --- | --- |
| Dashboard pages (~168 uses) | Borders use `border-slate-100/200/300` | `border-line` |
| Dashboard pages (~93 uses) | `bg-slate-50` used as a panel surface | `bg-white` panels on the `canvas` page background; `slate-50` only as a nested inset or hover |
| Dashboard pages (~26 uses) | `rounded-3xl` on list shells beside `rounded-2xl` panels | `rounded-2xl` |
| Dashboard pages (~24 uses) | `shadow-sm` / `shadow-lg` / arbitrary `shadow-[...]` | Flat panels, `shadow-lift` for real elevation |
| Dashboard pages (~42 uses) | `rose` used for failure states alongside `red` | `red` family |
| Dashboard pages (~15 uses) | Stray `gray-*` and `blue-*` utilities | `slate` for ink, the semantic tone set for status |
| Homepage search, chips, destination tiles; navbar pills | `shadow-sm` and arbitrary `shadow-[...]` | One named soft-shadow token, or `shadow-lift` |
| Tour card | `text-[11px]` badges, agency name and freshness | `text-xs`, as on the tour detail page |
| `/about`, `/for-agencies`, `/for-partners`, tour error and not-found pages | Still `canvas`, `rounded-lg` buttons and `rounded-2xl` bordered panels | Public visual style |
| `tours/`, `planner/` (3 uses) | Residual `orange-*` gradient stops | Primary ramp or a neutral surface |

# Do / don't review gallery

1. Do use `primary-ink` (white) on a primary button; don't put dark text on primary.
2. Do reserve the brand accent for intent, action, and selection; don't wash pages in it
   and don't use it for status.
3. Do use `border-line` for every structural border; don't reach for `border-slate-200`.
4. Do use `slate` for text ink; don't use it for borders or panel surfaces.
5. Do use the five semantic tones for status; don't invent a per-domain color.
6. Do keep the status tone map in the domain's `*.types.ts`; don't inline tone strings at
   each call site.
7. Do keep panels flat (`border-line`, or a `surface-soft` tile on public pages); don't add
   a shadow to every card.
8. Do use `shadow-lift` for real elevation; don't stack custom shadow recipes.
9. Do keep one radius per component family; don't mix `rounded-lg`, `xl`, `2xl`, and
   `3xl` within the same role.
10. Do use the dense tier on dashboard rows and chips; don't use it on public pages or
    below `text-[11px]`.
11. Do use pill buttons on public traveler pages only; in the dashboard reserve pills for
    compact status and metadata.
12. Do let tour photography provide public emotion; don't add decorative gradients or
    generic SaaS illustration, and don't decorate the dashboard.
13. Do expose one dominant action per page and per row; don't give every link
    primary-button emphasis.
14. Do use Tabler icons with consistent size and stroke; don't use emoji or mixed icon
    families as UI chrome.
15. Do use logical layout utilities; don't hard-code left/right or rely on
    `space-x-reverse` for new UI.
16. Do wrap phone numbers in `dir="ltr"` and source text of unknown language in `<bdi>`;
    don't let them reorder or realign inside Persian text.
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
  Persian as the default language for every visitor, light theme, role-filtered dashboard navigation, and current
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
