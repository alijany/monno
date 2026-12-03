import { LocationCountry } from './locations.types';

/**
 * Resolves the display string for the active URL locale. The API always
 * returns both `nameEn`/`nameFa`; `nameFa` can still be missing for a place
 * the alternate-names import pass found no Persian name for, so `fa` falls
 * back to `nameEn` rather than showing an empty label.
 */
export function locationDisplayName(
  item: Pick<LocationCountry, 'nameEn' | 'nameFa'>,
  locale: string,
): string {
  if (locale === 'fa') return item.nameFa || item.nameEn;
  return item.nameEn;
}
