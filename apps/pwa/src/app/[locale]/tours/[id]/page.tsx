import { RootLayout } from '@/components/layout/layout.component.root';
import type { Locale } from '@/i18n/i18n.config';
import type { Metadata } from 'next';
import { getFormatter, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getPublicTour } from '../tours.api.server';
import { TourDetail } from '../tours.component.detail';
import {
  leadDepartures,
  PublicTour,
  tourDestinationLabel,
} from '../tours.types';
import { tourCanonicalUrl } from '../tours.util.canonical';

/**
 * The tour decision page — a Server Component, deliberately.
 *
 * A tour's URL exists exactly as long as the tour passes the public
 * visibility rule, and that is an HTTP-level fact: a confirmed-removed or
 * departed tour has to answer `404`, not a `200` carrying an apology. A client
 * fetch discovers the API's 404 only after hydration, under a document that
 * already returned `200` — a textbook soft 404, and the reason this route
 * moved to the server (`docs/engine/e7-public-site.md` §2, E7-8).
 *
 * The existence check is therefore awaited *before* any JSX is returned and
 * there is no `loading.tsx` in this segment. Next.js can only send a real 404
 * status while nothing has streamed yet; putting the check behind a Suspense
 * boundary would silently turn it back into a 200.
 *
 * `TourDetail` stays a Client Component — it owns the gallery's selected
 * image and the freshness stamp — but it now receives server-fetched data, so
 * the H1, the facts and the contact links are in the initial HTML.
 */

type TourPageProps = {
  params: Promise<{ locale: Locale; id: string }>;
};

/**
 * The first image we can actually hand to a social crawler. Agency images are
 * hotlinked and occasionally relative or broken, and a share card pointing at
 * a non-URL is worse than none.
 */
function firstAbsoluteImage(tour: PublicTour): string | undefined {
  return tour.images?.find((image) => /^https?:\/\//i.test(image));
}

export async function generateMetadata({
  params,
}: TourPageProps): Promise<Metadata> {
  const { locale: pageLocale, id } = await params;
  const tour = await getPublicTour(id);

  // Resolved here as well as in the page body so the 404 is decided before
  // anything renders. Returning metadata for a tour that does not exist would
  // be dead code either way: on a 404 response Next.js discards the page's
  // metadata and emits its own `noindex`.
  if (!tour || tour.contentLanguage !== pageLocale) notFound();

  // Metadata always describes the tour's *own* language copy, because that is
  // the only copy that exists. Crawled text is never translated, so there is
  // no sibling to point a language alternate at.
  const locale = tour.contentLanguage;
  const t = await getTranslations({ locale, namespace: 'tours.detail.meta' });
  const format = await getFormatter({ locale });

  const destination = tourDestinationLabel(tour, locale);
  const agency = tour.agency.name;
  // Every value below is a stated fact or is left out. A tour with no
  // destination gets generic wording rather than an inferred place, and a tour
  // with no departure date says nothing about when it leaves.
  const departureDate = leadDepartures(tour)[0]?.departureDate;
  const departure = departureDate
    ? t('departure', {
        date: format.dateTime(new Date(departureDate), 'full'),
      })
    : '';

  const title = destination
    ? t('titleWithDestination', { destination, agency })
    : tour.title
      ? t('titleWithTitle', { title: tour.title, agency })
      : t('titleFallback', { agency });

  const description = destination
    ? t('description', { destination, agency, departure })
    : t('descriptionFallback', { agency, departure });

  const canonical = tourCanonicalUrl(tour);
  const image = firstAbsoluteImage(tour);

  return {
    title,
    description,
    // Replaces the root layout's homepage canonical *and* its fa/en language
    // map — metadata is merged shallowly, so naming `alternates` here is what
    // stops this page claiming a translation it does not have.
    alternates: { canonical },
    openGraph: {
      type: 'website',
      url: canonical,
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function PublicTourDetailPage({ params }: TourPageProps) {
  const { locale, id } = await params;
  const tour = await getPublicTour(id);

  // Only a 404 from the public API lands here. A 500 or a timeout throws out
  // of `getPublicTour` into `error.tsx`, because "we cannot reach the API" and
  // "this tour is gone" must never produce the same answer to a crawler.
  if (!tour) notFound();

  // A tour exists only in the language it was published in: to a visitor of
  // the other locale it is not available, like the listing that never showed it
  // (docs/engine/localization.md §"Crawled content"). Never redirect to the
  // tour's own locale here: the proxy sends an English visitor straight back
  // to `/en`, and the two loop forever.
  if (tour.contentLanguage !== locale) notFound();

  return (
    <RootLayout>
      <div className="bg-white">
        <TourDetail tour={tour} />
      </div>
    </RootLayout>
  );
}
