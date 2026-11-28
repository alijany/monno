import { absoluteSiteUrl } from '@/config/site.config';
import { getPathname } from '@/i18n/i18n.navigation';
import type { PublicTour } from './tours.types';

/**
 * Absolute canonical URL of a tour: one address on Veravoy, in its own
 * language. Shared by the Veravoy tour page and a partner storefront's copy of
 * it, which names this same address as canonical so the two never compete.
 */
export function tourCanonicalUrl(
  tour: Pick<PublicTour, 'id' | 'contentLanguage'>,
): string {
  return absoluteSiteUrl(
    getPathname({ href: `/tours/${tour.id}`, locale: tour.contentLanguage }),
  );
}
