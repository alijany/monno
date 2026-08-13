# Public design language

This is the visual source of truth for Veravoy's traveler-facing pages and the shared
public navbar, footer, and authentication surfaces. The dashboard may adopt these
foundations through an approved redesign, but this document does not authorize changing
dashboard structure or styling.

The public experience is a light-first, compact, information-led travel product. It
borrows the precision of premium SaaS interfaces without turning the traveler homepage
into a SaaS marketing page. The homepage remains the tour directory; `/for-agencies`
remains the separate agency pitch.

## Authority and implementation sources

- Use this document for visual decisions and review criteria on public surfaces.
- Use `tailwind.config.ts` and `src/app/globals.css` for runtime token values.
- Reuse primitives in `src/ui/` and established patterns in `src/components/` before
  creating a new variant.
- Use the locale layout for Yekan Bakh and Inter; never assign both fonts in a component.
- Preserve approved UX, behavior, and content. Route structural, interaction, or copy
  changes through the UX process before applying visual work.
- Treat disagreement between this document and code as design-system drift. Call it out
  and reconcile both sources in one approved change rather than inventing a local value.

## Settled visual decisions

| Tension | Decision | Why | Revisit when |
| --- | --- | --- | --- |
| Light / dark first | Light first | Travel imagery and fast public browsing lead | A dark theme becomes product scope |
| Airy / dense | Airy shell, compact information | Keeps the page calm without hiding tour facts | Research shows a different browsing need |
| Expressive / quiet chrome | Quiet chrome, expressive photography | Content supplies emotion; UI supplies trust | A new brand direction is approved |
| Borders / shadows | Borders by default | Produces crisp grouping without floating-card noise | A surface must visually float |
| Marketing / directory homepage | Directory | The primary public job is finding tours | Product scope changes |

Do not average these decisions with a contradictory reference product. Record and approve
a new decision when the product context changes.

## Principles

1. **Calm clarity** — create one dominant action and hierarchy through weight, color,
   and spacing → forbid competing calls to action, oversized decoration, and multiple
   saturated accents. Review: can a first-time visitor identify the next action quickly?
2. **Precision before personality** — let product information and predictable controls
   carry the experience → forbid novelty navigation, decorative UI metaphors, and clever
   labels. Review: does every visual treatment improve scanning, action, or trust?
3. **Borders before elevation** — separate surfaces through fine borders and tonal
   contrast → forbid stacked glass panels, permanent heavy shadows, and glow effects.
   Review: is every shadow attached to a surface that actually floats or lifts?
4. **Compact, not crowded** — keep decision-relevant facts visible in a tight rhythm →
   forbid low-information oversized cards and dense walls without grouping. Review: can
   users compare tours without losing meaningful whitespace?
5. **Green signals intent** — reserve primary green for actions, selection, focus, and
   meaningful highlights → forbid green-washed pages and white labels on primary green.
   Review: does every green element communicate a state or action?
6. **Imagery carries emotion** — use real tour photography for warmth while keeping UI
   restrained → forbid generic SaaS illustration, decorative gradients, and unrelated
   stock imagery. Review: would the page still feel coherent if the photos changed?
7. **Quiet motion, immediate feedback** — use short motion to explain interaction and
   state → forbid parallax, autoplay spectacle, long reveals, and layout-shifting hover
   effects. Review: does motion clarify what changed?
8. **Bilingual by construction** — give Persian and English equal typographic and
   directional care → forbid Latin-first geometry, physical left/right assumptions, and
   translated-sounding Persian. Review: was the rendered result checked in both locales?

## Tokens and usage rules

### Color

| Role | Tailwind token | Value | Use when | Never use for |
| --- | --- | --- | --- | --- |
| Brand/action | `primary` | `#84C82B` | Filled actions, selected controls, focus, small intent highlights | Body text, large backgrounds, or decoration |
| On-primary ink | `primary-ink` | `#17320B` | Text and icons on `primary` | Text on neutral or dark surfaces |
| Brand ink | `brand-ink` | `#00382F` | Brand name and highest-emphasis display text | Every heading or paragraph |
| Canvas | `canvas` | `#F7F8F4` | Public-page background and subtle hover fill | Raised controls that need surface contrast |
| Surface | `white` | `#FFFFFF` | Controls, cards, menus, and modal surfaces | Page-wide background or white-on-primary text |
| Divider | `line` | `#E2E7DE` | Default borders and separators | Text or prominent interactive boundaries |
| Text accent | `primary-700` | `#4D7F1C` | Green text/icons on light surfaces | Filled-control backgrounds |
| Primary hover | `primary-400` | `#9BD045` | Hover for primary filled controls | A second accent color |
| Primary soft | `primary-50` / `primary-200` | `#F5FBEA` / `#D7EDAA` | Selected rows, quiet callouts, and primary-tinted borders | Large decorative panels |

Use the full `primary-50`–`primary-950` ramp only through `tailwind.config.ts`.
`#84C82B` is the brand color, not a readable text color on white. White does not provide
sufficient contrast as ordinary text on primary green; use `primary-ink` instead. Use
Tailwind red, amber, and emerald semantic families for error, warning, and success, and
pair color with text or an icon rather than relying on color alone.

### Typography

| Role | Classes | Use when | Never use for |
| --- | --- | --- | --- |
| Page display | `text-[2rem] sm:text-[2.5rem] font-black leading-[1.2] tracking-[-0.035em]` | One public-page title | Card titles or repeated headings |
| Section heading | `text-xl sm:text-[1.75rem] font-black tracking-[-0.02em]` | Major page sections | Small component groups |
| Component heading | `text-[15px] font-bold` | Card and panel titles | Body copy |
| Body | `text-sm leading-6` | Explanations and descriptive content | Compact metadata |
| Interface label | `text-[13px] font-medium` or `font-semibold` | Buttons, inputs, filters, and actions | Long prose |
| Metadata | `text-xs` with a deliberate text color | Dates, prices, tags, and supporting facts | Primary instructions or actions |

Use Yekan Bakh for Persian and Inter for English through the locale layout. Keep display
tracking subtle and inspect Persian joins and mixed-script labels before accepting it.
Avoid adding a new type size when an existing role fits.

### Spacing and layout

- Use the Tailwind 4px scale. Prefer `gap-2`–`gap-4` within a component, `gap-5`–`gap-8`
  between groups, and `gap-10`–`gap-16` between page sections.
- Keep public shells at `max-w-6xl` with `px-4 sm:px-6 md:px-8` unless content has an
  evidenced need for a narrower reading measure.
- Keep page shells airy and information inside filters and cards compact.
- Use grid or flex `gap-*`; do not use physical or reversal-dependent spacing utilities.
- Preserve a useful tap target for touch actions. Do not achieve visual compactness by
  making the target depend on tiny text alone.

### Geometry and elevation

| Token | Value | Use when | Never use for |
| --- | --- | --- | --- |
| `rounded-lg` | 8px | Buttons and compact controls | Large grouped surfaces |
| `rounded-xl` | 12px | Inputs, menus, and medium controls | Mixing radii within one control family |
| `rounded-2xl` | 16px | Cards, grouped filters, modals | Every nested container |
| `rounded-full` | 9999px | Avatars, status dots, true tags | Default buttons or containers |
| `border-line` | 1px `#E2E7DE` | Normal surface separation | Emphasizing a destructive or selected state |
| `shadow-lift` | `0 16px 36px -28px rgb(0 56 47 / 0.38)` | Menus, raised search, interactive cards, temporary elevation | Every static card or nested shadow stacks |

### Motion, focus, and icons

- Use `duration-200` with `ease-out` for color, border, opacity, and small transforms.
  Existing modal entry may use 300ms and exit 200ms.
- Animate opacity and transform; do not animate layout dimensions when it causes content
  shift. Keep image hover scaling subtle and clipped by its frame.
- Remove non-essential animation under `prefers-reduced-motion`; the global stylesheet
  supplies the baseline fallback.
- Give every interactive element a visible `focus-visible:ring-2 ring-primary
  ring-offset-2` or an equivalent treatment with equal visibility.
- Use `@tabler/icons-react` for interface icons. Default to 16px in compact controls and
  20px for standalone actions, with a consistent stroke near 1.8 when explicitly set.
- Mark decorative icons `aria-hidden`; label icon-only actions. Do not use emoji as
  interface icons or mix icon families on one surface.

## Component and state contracts

- **Primary action:** `bg-primary text-primary-ink`; use `primary-400` on hover, a visible
  focus ring, and reduced opacity plus blocked interaction when disabled.
- **Secondary action:** use a neutral surface or line border. Do not create a second
  saturated action competing with the primary action.
- **Input/search:** use a white surface, `line` or neutral border, clear label or
  accessible name, visible focus, meaningful placeholder, and inline error that does not
  move unrelated content.
- **Tour card:** keep the entire card as the link, photography dominant, metadata
  scannable, and the action label an affordance rather than a nested competing action.
- **Floating surface:** use a white surface, line border where appropriate, and at most
  `shadow-lift`. Keep modal focus, dismissal, and reduced-motion behavior intact.
- **Async collection:** keep loading, empty, error, and results in the same content
  position. Preserve explicit unknown price, date, and capacity states; polish must not
  imply certainty the data does not provide.

Design only applicable states, but never omit relevant hover, focus-visible, active,
selected, disabled, loading, empty, error, success, destructive confirmation, or recovery
states.

## Public-page composition

- Keep the shared navbar compact and visually subordinate to the page's primary job.
- Keep destination and departure-window search above homepage results with no marketing
  detour.
- Let tour photography be the strongest visual element and keep card chrome neutral.
- Keep one dominant action per decision area.
- Use `/for-agencies` for the agency pitch instead of inserting a marketing hero into
  the traveler directory.

## Localization, RTL, and responsiveness

- Use logical positioning and spacing utilities: `start`, `end`, `ms`, `me`, `ps`, and
  `pe`.
- Give directional arrows an explicit `ltr:` or `rtl:` treatment; transforms do not
  mirror automatically.
- Treat narrow layouts as a priority and reflow problem, not a scaled-down desktop.
  Keep the primary action and decision facts visible before secondary detail.
- Verify public changes in both `/` and `/en`, including mixed Latin names, long labels,
  numbers, dates, prices, image overlays, and empty/error copy.
- Add Persian message keys before English because Persian is the catalog type source.

## Do / don't review gallery

1. Do use `primary-ink` on a primary button; don't use white text on primary green.
2. Do reserve green for intent and state; don't wash whole pages in brand green.
3. Do separate static surfaces with `border-line`; don't add a shadow to every card.
4. Do use `shadow-lift` for real elevation; don't stack custom shadow recipes.
5. Do keep one radius per component family; don't mix `rounded-lg`, `xl`, and `2xl`
   within the same control.
6. Do reserve pills for compact status and metadata; don't make every button or panel a
   pill.
7. Do let tour photography provide emotion; don't add decorative gradients or generic
   SaaS illustration.
8. Do expose one dominant action; don't give every link primary-button emphasis.
9. Do use Tabler icons with consistent size and stroke; don't use emoji or mixed icon
   families as UI chrome.
10. Do use logical layout utilities; don't hard-code left/right or rely on
    `space-x-reverse` for new UI.
11. Do keep async states in the result region; don't replace the page with unrelated
    loading, empty, or error layouts.
12. Do preserve honest unknown-data states; don't use polish to imply unavailable facts.
13. Do design visible keyboard focus; don't remove outlines without an equivalent.
14. Do use short functional motion; don't add autoplay, parallax, or layout-shifting
    hover effects.
15. Do verify Persian and English at narrow and wide widths; don't approve from one LTR
    desktop screenshot.

## Provenance and review

- **Existing product constraint:** homepage as directory, separate agency pitch,
  automatic locales, public light theme, and current tour-card behavior.
- **Implemented design-system decision:** token values, font loading, `shadow-lift`,
  Tailwind spacing/radius scales, and Tabler icons.
- **Approved visual preference:** restrained premium-SaaS precision, border-first
  surfaces, compact information, quiet motion, and photography-led warmth.
- **Accessibility/platform requirement:** contrast, visible focus, keyboard access,
  reduced motion, responsive reflow, and correct RTL behavior.

Before handoff, verify the rendered public surface at narrow and wide widths in Persian
and English, exercise applicable interaction and async states, inspect the accessibility
snapshot and screenshot, and run the scoped PWA lint command. Do not call the result
accessible or user-tested without corresponding evidence.
