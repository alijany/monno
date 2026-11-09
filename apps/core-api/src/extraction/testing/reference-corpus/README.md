# Crawler reference corpus

Two small, hand-written agency catalogues for the shared HTTP pipeline (task 017,
`docs/engine/e1-extraction-engine.md` §Existing HTTP pipeline correctness). They are
**synthetic**: no page here is a capture of a live site, and passing them says nothing
about any real source's current content or reachability.

| Source | Represents | What it exercises |
|---|---|---|
| `iranian-persian/` | A Persian-language Iranian agency site | Relative links, a trailing-slash redirect, Persian/Arabic digits and separators, Jalali dates (one impossible), IRT/IRR, JSON-LD fallback, hotel options, a price range, a wrap-around pager |
| `foreign-english/` | An English-language agency site hosted abroad | Canonical trailing-slash redirects on every page, a moved page, `../` links, Gregorian dates (one impossible), USD decimal, AED options, an unsupported European amount, selector-then-URL identity |

Each source has `site.json` (routes, redirects and image bodies a local server serves),
the pages, and the `recipe.json` that reads them. Expected items are stated as literals
in `executor/recipe-pipeline.spec.ts`, reviewed by hand against these pages rather than
derived from the transforms under test.
