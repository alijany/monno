import { normalizeNumbers } from 'src/libs/utils/pipe.normalizeNumbers';

/**
 * Persian prefixes that appear in extracted destination text but carry no
 * identifying information — "تور کیش" and "جزیره کیش" both mean Kish.
 *
 * Market-specific hardening, deliberately kept in one enumerated list rather
 * than spread across recipes — same rationale as the transform library
 * (docs/engine/e1-extraction-engine.md §3). Order matters: longest first, so
 * "تور جزیره کیش" strips both.
 */
const STRIPPED_PREFIXES = ['تور ', 'جزیره ', 'شهر ', 'کشور ', 'استان '];

/**
 * Canonical lookup form for a place name (docs/engine/tour-destination-resolution.md §3).
 *
 * Same lexical rules as `normalizePart` in tour.fingerprint.ts — ASCII digits,
 * Arabic ye/kaf unified to Persian, zero-width characters collapsed,
 * whitespace collapsed, lowercased — plus the prefix strip above.
 *
 * Both the alias index and every lookup run through this, so the two can never
 * disagree about what "the same name" means.
 */
export function normalizeLocationName(value?: string | null): string {
  if (!value) return '';

  let normalized = normalizeNumbers(String(value))
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[‌‏‎]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  // Repeat until stable: "تور جزیره کیش" needs two passes.
  let stripped = true;
  while (stripped) {
    stripped = false;
    for (const prefix of STRIPPED_PREFIXES) {
      if (normalized.startsWith(prefix)) {
        normalized = normalized.slice(prefix.length).trim();
        stripped = true;
      }
    }
  }

  return normalized;
}
