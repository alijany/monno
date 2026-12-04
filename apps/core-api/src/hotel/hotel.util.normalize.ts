import { normalizeNumbers } from 'src/libs/utils/pipe.normalizeNumbers';

/** A leading or trailing "hotel" names the kind of place, not the place. */
const HOTEL_WORD = /^(?:هتل|hotel)\s+|\s+(?:هتل|hotel)$/g;

/**
 * Lookup form of a hotel name or alias, used by both the alias index and every
 * search, so the two never disagree about what "the same name" means.
 *
 * The lexical rules match `normalizeLocationName` — ASCII digits, Arabic ye/kaf
 * unified to Persian, zero-width characters and whitespace collapsed,
 * lowercased — and a leading or trailing "هتل"/"hotel" is dropped, so
 * "هتل ترنج", "Toranj Hotel" and "ترنج" compare by the name alone. Place-name
 * prefixes are deliberately kept: in "هتل جزیره" the second word is the name.
 */
export function normalizeHotelName(value?: string | null): string {
  if (!value) return '';
  const normalized = normalizeNumbers(String(value))
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[‌‏‎]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  // A name that is only the word keeps it rather than becoming empty.
  return normalized.replace(HOTEL_WORD, '').trim() || normalized;
}
