import { createHash } from 'crypto';
import { normalizeNumbers } from 'src/libs/utils/pipe.normalizeNumbers';

/**
 * Fields identifying "the same market *trip*" across agencies — product-level,
 * hotel-agnostic (M2.5). Groups the same destination+dates+flight so a price
 * *range* can be compared ("این مسیر از X تا Y").
 */
export interface TourFingerprintInput {
  destination?: string | null;
  /**
   * Structured destination, when it resolved. Preferred over the raw string —
   * see {@link destinationKey}.
   */
  destinationCity?: {
    geonameId?: number | null;
    manualKey?: string | null;
  } | null;
  destinationCountry?: { geonameId: number } | null;
  departureDate?: Date | null;
  returnDate?: Date | null;
  nights?: number | null;
  flightType?: string | null;
}

/**
 * Fields identifying "the same market *SKU*" across agencies — the trip plus
 * the specific hotel (M2.5). This is what E1-8 dedup actually compares:
 * "agency A and agency B selling the same Kish 5★ Dariush, 4 nights, 23 مرداد."
 */
export interface VariantFingerprintInput extends TourFingerprintInput {
  hotelName?: string | null;
}

/**
 * Normalize a value for fingerprinting: digits to ASCII, Arabic ye/kaf to
 * Persian, collapsed whitespace, lowercased. Deterministic and pure.
 */
export function normalizePart(value?: string | number | Date | null): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return normalizeNumbers(String(value))
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[‌‏‎]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function hash(parts: (string | number | Date | null | undefined)[]): string {
  const key = parts.map(normalizePart).join('|');
  return createHash('sha256').update(key).digest('hex').slice(0, 32);
}

/**
 * The destination's identity for dedup purposes
 * (docs/engine/tour-destination-resolution.md §5).
 *
 * A resolved destination keys off the *place*, so "کیش", "جزیره کیش" and
 * "Kish" — three strings that hash differently under {@link normalizePart} —
 * finally group as one market trip. That is the point of the whole exercise.
 *
 * Keys use GeoNames' `geonameId` (or a manual city's `manualKey`, under its own
 * prefix so the two can never collide), never the local row id: row ids come from a
 * serial sequence and are not stable across a database rebuild or re-import,
 * so hashing them would silently invalidate every stored fingerprint the next
 * time someone reseeds.
 *
 * Unresolved destinations fall back to the normalized string — today's
 * behavior, unchanged. A resolved and an unresolved copy of the same tour
 * therefore won't group until both resolve; that is the accepted transition
 * cost, and it shrinks as alias coverage grows.
 */
function destinationKey(input: TourFingerprintInput): string | undefined {
  const city = input.destinationCity;
  if (city?.manualKey) return `manual-city:${city.manualKey}`;
  if (city) return `city:${city.geonameId}`;
  if (input.destinationCountry) {
    return `country:${input.destinationCountry.geonameId}`;
  }
  if (input.destination) return `text:${normalizePart(input.destination)}`;
  return undefined;
}

/**
 * Canonical cross-agency identity of a *tour* (the trip, without hotel).
 * Computed and stored from the first crawl so dedup (E1-8, Phase 2) is a
 * query, not a migration. Returns undefined when too little is known.
 */
export function computeTourFingerprint(
  input: TourFingerprintInput,
): string | undefined {
  const destination = destinationKey(input);
  if (!destination || !input.departureDate) return undefined;
  return hash([
    destination,
    input.departureDate,
    input.returnDate,
    input.nights,
    input.flightType,
  ]);
}

/**
 * Canonical cross-agency identity of a *variant* (the trip + its hotel) —
 * the SKU-level fingerprint E1-8 dedup compares. Undefined guard matches the
 * tour fingerprint; hotel may be absent (single-hotel tour).
 */
export function computeVariantFingerprint(
  input: VariantFingerprintInput,
): string | undefined {
  const destination = destinationKey(input);
  if (!destination || !input.departureDate) return undefined;
  return hash([
    destination,
    input.hotelName,
    input.departureDate,
    input.returnDate,
    input.nights,
    input.flightType,
  ]);
}
