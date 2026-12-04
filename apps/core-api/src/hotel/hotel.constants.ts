/**
 * Who may select a hotel (docs/engine/tour-variants-and-pricing.md §Shared
 * hotel catalog). Every admin-entered hotel is shared as soon as it is saved.
 */
export enum HotelStatus {
  /** Shared with every agency. */
  APPROVED = 'approved',
  /** An agency's proposal: selectable by that agency alone until reviewed. */
  PENDING = 'pending',
  /**
   * A proposal an admin confirmed is an existing hotel (`linkedTo`). Its id
   * stays reserved; options that used it were moved to the survivor.
   */
  LINKED = 'linked',
}

/** Where a hotel record came from. */
export enum HotelOrigin {
  /** Entered by a platform admin on the Hotels page. */
  MANUAL = 'manual',
  /** Proposed by an agency while entering a tour. */
  AGENCY = 'agency',
  NAMAD = 'namad',
}

/**
 * Who owns an alias row. `name` rows mirror the hotel's own name fields and
 * are rewritten whenever those change; `reviewed` rows are the extra spellings
 * an admin added and checked.
 */
export enum HotelAliasSource {
  NAME = 'name',
  REVIEWED = 'reviewed',
}

/**
 * Hotel values an admin can supply or correct. `location` is the pin as a
 * latitude/longitude pair, which is only ever set or cleared together.
 */
export const HOTEL_ADMIN_FIELDS = [
  'name',
  'nameFa',
  'nameEn',
  'city',
  'address',
  'website',
  'stars',
  'location',
] as const;

export type HotelAdminField = (typeof HOTEL_ADMIN_FIELDS)[number];

export const HOTEL_STARS_MIN = 1;
export const HOTEL_STARS_MAX = 5;

/** The most possible duplicates one check reports. */
export const HOTEL_DUPLICATE_LIMIT = 10;

/** The most hotels one picker search returns. */
export const HOTEL_SEARCH_LIMIT = 20;
