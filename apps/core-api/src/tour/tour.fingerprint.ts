import { createHash } from 'crypto';
import { normalizeNumbers } from 'src/libs/utils/pipe.normalizeNumbers';

/**
 * Fields identifying "the same market *trip*" across agencies — product-level,
 * hotel-agnostic (M2.5). Groups the same destination+dates+flight so a price
 * *range* can be compared ("این مسیر از X تا Y").
 */
export interface TourFingerprintInput {
  destination?: string | null;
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
 * Canonical cross-agency identity of a *tour* (the trip, without hotel).
 * Computed and stored from the first crawl so dedup (E1-8, Phase 2) is a
 * query, not a migration. Returns undefined when too little is known.
 */
export function computeTourFingerprint(
  input: TourFingerprintInput,
): string | undefined {
  if (!input.destination || !input.departureDate) return undefined;
  return hash([
    input.destination,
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
  if (!input.destination || !input.departureDate) return undefined;
  return hash([
    input.destination,
    input.hotelName,
    input.departureDate,
    input.returnDate,
    input.nights,
    input.flightType,
  ]);
}
