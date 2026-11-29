import { absoluteSiteUrl } from '@/config/site.config';
import type { Locale } from '@/i18n/i18n.config';
import { redirect } from '@/i18n/i18n.navigation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { TourDetail } from '../../../../tours/tours.component.detail';
import { tourDestinationLabel } from '../../../../tours/tours.types';
import { tourCanonicalUrl } from '../../../../tours/tours.util.canonical';
import { getStorefront, getStorefrontTour } from '../../../storefront.api.server';
import {
  StorefrontDisclosure,
  StorefrontShell,
} from '../../../storefront.component.shell';

/**
 * A selected tour on a partner storefront (E10-4): the full tour facts, the
 * disclosure, and one action that continues to the tour on Veravoy.
 *
 * Like `tours/[id]`, the 404 is decided on the server before anything
 * renders: a tour that is not a listed selection of this partner — never
 * selected, or its offer closed — is not a page here.
 *
 * Canonical is the Veravoy tour page, so a storefront copy never competes with
 * the original in search. The action is not that page but the attribution
 * claim on the main site, which records this partner and then redirects there
 * (E10-5). The token is signed on each uncached read, so it is never older
 * than the page. No language alternates: tour text is never
 * translated (docs/engine/localization.md §"Crawled content").
 */

/** The main-site claim that turns this storefront's hand-off into attribution. */
function handoffUrl(token: string): string {
  return absoluteSiteUrl(
    `/api/v1/public/partner-attribution/claim?t=${encodeURIComponent(token)}`,
  );
}

type StorefrontTourPageProps = {
  params: Promise<{ locale: Locale; slug: string; id: string }>;
};

export async function generateMetadata({
  params,
}: StorefrontTourPageProps): Promise<Metadata> {
  const { locale: pageLocale, slug, id } = await params;
  const [storefront, tour] = await Promise.all([
    getStorefront(slug, pageLocale),
    getStorefrontTour(slug, id),
  ]);
  if (!storefront || !tour) notFound();

  const locale = tour.contentLanguage;
  const t = await getTranslations({ locale, namespace: 'tours.detail' });
  const destination = tourDestinationLabel(tour, locale);
  const heading = destination
    ? t('tourWithDestination', { destination })
    : (tour.title ?? t('tour'));
  const title = `${heading} | ${storefront.displayName}`;
  const canonical = tourCanonicalUrl(tour);

  return {
    title,
    alternates: { canonical },
    openGraph: { type: 'website', url: canonical, title },
  };
}

export default async function StorefrontTourPage({
  params,
}: StorefrontTourPageProps) {
  const { locale, slug, id } = await params;
  const [storefront, tour] = await Promise.all([
    getStorefront(slug, locale),
    getStorefrontTour(slug, id),
  ]);
  if (!storefront || !tour) notFound();

  // One tour, one language: move the reader to the locale it is written in.
  // The target is the storefront host's own path — never `/s/<slug>/...`,
  // which the proxy would nest a second time.
  if (tour.contentLanguage !== locale) {
    redirect({ href: `/tours/${tour.id}`, locale: tour.contentLanguage });
  }

  return (
    <StorefrontShell storefront={storefront}>
      <TourDetail tour={tour} storefrontHref={handoffUrl(tour.handoffToken)} />
      <div className="container mx-auto max-w-6xl px-4 pb-32 sm:px-6 md:px-8 lg:pb-16">
        <StorefrontDisclosure displayName={storefront.displayName} />
      </div>
    </StorefrontShell>
  );
}
