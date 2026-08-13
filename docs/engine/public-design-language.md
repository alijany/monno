# Public design language

**Scope:** Veravoy's traveler-facing public pages and the shared public navbar/footer.
The dashboard may adopt these foundations later, but this document does not require a
dashboard redesign.

The public experience is a light, compact, information-led travel product. It uses the
precision of premium SaaS interfaces without turning the traveler homepage into a SaaS
marketing page. The homepage remains the tour directory; `/for-agencies` remains the
separate agency pitch.

## Principles

1. **Calm clarity** — one dominant action and hierarchy through weight, color, and
   spacing → forbids competing calls to action, oversized decoration, and multiple
   saturated accents.
2. **Precision before personality** — product information and predictable controls
   carry the experience → forbids novelty navigation, decorative UI metaphors, and
   clever labels.
3. **Borders before elevation** — surfaces separate through fine borders and tonal
   contrast → forbids stacked glass panels, permanent heavy shadows, and glow effects.
4. **Compact, not crowded** — decision-relevant facts stay visible in a tight rhythm →
   forbids both low-information oversized cards and dense walls without grouping.
5. **Green signals intent** — `#84C82B` identifies actions, selection, focus, and
   meaningful highlights → forbids green-washed pages and white text on the primary
   green.
6. **Imagery carries emotion** — real tour photography supplies warmth while the UI
   remains restrained → forbids generic SaaS illustration, decorative gradients, and
   unrelated stock imagery.
7. **Quiet motion, immediate feedback** — short motion explains interaction and state →
   forbids parallax, autoplay spectacle, long reveals, and layout-shifting hover effects.
8. **Bilingual by construction** — Persian and English receive equal typographic and
   directional care → forbids Latin-first geometry, physical left/right assumptions,
   and translated-sounding Persian.

## Foundations

### Color roles

| Role | Token | Value | Usage |
| --- | --- | --- | --- |
| Brand/action | `primary` | `#84C82B` | Filled actions, selected controls, focus, small highlights |
| On-primary ink | `primary-ink` | `#17320B` | Text and icons on the primary color |
| Brand ink | `brand-ink` | `#00382F` | Brand name and highest-emphasis display text |
| Canvas | `canvas` | `#F7F8F4` | Public-page background |
| Surface | white | `#FFFFFF` | Controls and content surfaces |
| Divider | `line` | `#E2E7DE` | Default borders and separators |
| Text accent | `primary-700` | `#4D7F1C` | Green text and icons on light surfaces |

`#84C82B` is the primary brand color, not the default text color. White on this green
has insufficient contrast for ordinary button labels; filled primary controls use
`primary-ink`. Green text on white uses `primary-700`.

### Typography

- Persian uses Yekan Bakh and English uses Inter through the locale layout.
- Display headings use heavy weight and restrained size; hierarchy does not depend on
  billboard-scale type.
- Interface labels use medium or semibold weight at compact sizes.
- Body copy stays muted, short, and comfortably line-spaced.
- Tracking changes should remain subtle and must be checked in both scripts.

### Spacing and density

- The page shell is airy; the information inside filters and cards is compact.
- Use the existing Tailwind 4px spacing scale. Prefer gaps of `2–4` within components,
  `5–8` between component groups, and `10–16` between page sections.
- Keep the public content width at `max-w-6xl` unless the content has a demonstrated
  need for a narrower reading measure.

### Geometry and elevation

- Controls: `rounded-lg` or `rounded-xl`.
- Content cards and grouped filters: `rounded-2xl`.
- Pills are reserved for status, tags, and short metadata—not containers or actions.
- Use `line` borders as the normal separation mechanism.
- `shadow-lift` is the only standard raised treatment and should appear on interactive
  or temporarily elevated surfaces, not every card.

### Motion and focus

- Standard color and border transitions use about 200ms.
- Image hover scaling is subtle and must not move surrounding layout.
- All interactive elements need a visible primary focus ring and offset on light
  surfaces.
- Reduced-motion preferences remove non-essential animation.

## Public-page composition

- Keep the shared navbar compact and visually subordinate to the page's primary job.
- On `/`, destination and departure-window search remain above results with no
  marketing detour.
- Tour photography is the strongest visual element. Card chrome stays neutral.
- Preserve explicit unknown price, date, and capacity states; visual polish must never
  imply certainty the data does not provide.
- The entire tour card remains the link, while its action label serves as an affordance.
- Empty, loading, and error states remain in the same content position as results to
  avoid a new interaction model.

## Localization and RTL

- Use logical positioning and spacing utilities (`start`, `end`, `ms`, `me`, `ps`,
  `pe`).
- Directional arrows need an explicit `ltr:` or `rtl:` treatment; transforms do not
  mirror automatically.
- Verify every public change in both `/` and `/en`, including mixed Latin names,
  numbers, dates, prices, and image overlays.
- Persian is the message-key type source. Add Persian strings before English strings.
