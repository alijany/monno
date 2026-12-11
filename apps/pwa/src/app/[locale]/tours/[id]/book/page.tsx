import { RootLayout } from '@/components/layout/layout.component.root';
import type { Locale } from '@/i18n/i18n.config';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { storefrontUrl } from '../../../s/storefront.util';
import {
  getBookingIntroducer,
  getPublicTour,
  PARTNER_ATTRIBUTION_COOKIE,
} from '../../tours.api.server';
import { TourBookingForm } from '../../tours.component.book-form';

type BookingPageProps = {
  params: Promise<{ locale: Locale; id: string }>;
};

export async function generateMetadata({
  params,
}: BookingPageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'booking.form' });
  return { title: t('metaTitle'), alternates: { canonical: null } };
}

/**
 * The booking form for one public tour (E10-7). The tour is read on the
 * server like its detail page, so a tour that left the public site is a real
 * 404 here too; whether it is still bookable the form shows, and the API
 * decides again on submit.
 *
 * A partner storefront's "Book on monno" lands here directly (E10-5). The
 * attribution cookie is `HttpOnly`, so the server reads it and asks the API
 * which partner sent this traveler to this tour, for the form to say so.
 */
export default async function TourBookingPage({ params }: BookingPageProps) {
  const { locale, id } = await params;
  const tour = await getPublicTour(id);
  // Same language rule as the detail page.
  if (!tour || tour.contentLanguage !== locale) notFound();

  const attributionKey = (await cookies()).get(PARTNER_ATTRIBUTION_COOKIE)?.value;
  const partner = await getBookingIntroducer(tour.id, attributionKey);
  const introducer = partner
    ? {
        name: partner.displayName,
        href: storefrontUrl(partner.slug, locale, `/tours/${tour.id}`),
      }
    : undefined;

  return (
    <RootLayout>
      <TourBookingForm tour={tour} introducer={introducer} />
    </RootLayout>
  );
}
