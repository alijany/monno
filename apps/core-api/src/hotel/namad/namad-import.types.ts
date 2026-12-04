import type {
  HotelPinEvidence,
  NamadOfficial,
  NamadReview,
  Point,
} from './namad-import.schema';
import type { AdminHotel, AdminHotelCity } from '../dtos/hotel-admin.dto';

export type NamadRowStatus =
  | 'new'
  | 'updated'
  | 'unchanged'
  | 'invalid'
  | 'pending';

export interface NamadImportRow {
  index: number;
  code?: string;
  sourceRowId?: string;
  official?: NamadOfficial;
  category: NamadRowStatus;
  reasons: string[];
  invalidFields?: string[];
  revision: string;
  countryId?: number;
  provinceId?: number;
  city?: AdminHotelCity;
  candidates: AdminHotelCity[];
  hotel?: AdminHotel;
  duplicateIds: number[];
  point?: Point;
  pinEvidence?: HotelPinEvidence;
  decision?: NamadReview;
  appliedHotelId?: number;
}

export function namadCounts(rows: NamadImportRow[]) {
  const counts = {
    new: 0,
    updated: 0,
    unchanged: 0,
    invalid: 0,
    pending: 0,
    processed: 0,
  };
  for (const row of rows) {
    counts[row.category]++;
    if (row.appliedHotelId) counts.processed++;
  }
  return counts;
}

export function isEligible(row: NamadImportRow) {
  return (
    row.category !== 'invalid' &&
    row.category !== 'pending' &&
    !row.appliedHotelId
  );
}
