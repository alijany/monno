'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useLocale, useTranslations } from 'next-intl';
import { usePublicTours } from './tours.api';
import { PublicTour, tourDestinationLabel } from './tours.types';

/**
 * Where a traveler goes from a full tour (docs/engine/e7-public-site.md §6):
 * the directory, filtered to the same destination the way its own search
 * would. It names the destination only once another open tour there is known,
 * so it never opens a list holding nothing but the tour they came from; until
 * then, and otherwise, it leads to the whole directory.
 */
export function OtherToursLink({
  tour,
  className,
}: {
  tour: PublicTour;
  className?: string;
}) {
  const t = useTranslations('tours.detail');
  const locale = useLocale();
  const destination = tourDestinationLabel(tour, locale);
  const { cityId, countryId } = tour.place ?? {};
  const place =
    cityId != null
      ? { destinationCityId: cityId }
      : countryId != null
        ? { destinationCountryId: countryId }
        : undefined;

  // Full tours sort last, so the first one answers for the whole list.
  const { data } = usePublicTours({
    ...(place ?? { destination }),
    limit: 1,
  });
  const hasOthers = !!destination && !!data?.items.some((item) => !item.soldOut);

  return (
    <Link
      href={
        hasOthers
          ? { pathname: '/', query: { destination, ...place } }
          : '/'
      }
      className={className}
    >
      {hasOthers ? t('otherTours', { destination }) : t('otherToursAny')}
    </Link>
  );
}
