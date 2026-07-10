import { createHash } from 'crypto';
import { normalizeNumbers } from 'src/libs/utils/pipe.normalizeNumbers';

/** Fields that identify "the same market tour" across agencies (E1-8). */
export interface TourFingerprintInput {
  destination?: string | null;
  hotelName?: string | null;
  departureDate?: Date | null;
  returnDate?: Date | null;
  nights?: number | null;
  flightType?: string | null;
}

/**
 * Normalize a value for fingerprinting: digits to ASCII, Arabic ye/kaf to
 * Persian, collapsed whitespace, lowercased. Deterministic and pure.
 */
function normalizePart(value?: string | number | Date | null): string {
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

/**
 * Canonical cross-agency identity of a tour. Computed and stored from the
 * first crawl so dedup (E1-8, Phase 2) is a query, not a migration.
 * Returns undefined when too little is known to be meaningful.
 */
export function computeTourFingerprint(
  input: TourFingerprintInput,
): string | undefined {
  if (!input.destination || !input.departureDate) return undefined;
  const key = [
    input.destination,
    input.hotelName,
    input.departureDate,
    input.returnDate,
    input.nights,
    input.flightType,
  ]
    .map(normalizePart)
    .join('|');
  return createHash('sha256').update(key).digest('hex').slice(0, 32);
}
