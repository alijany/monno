import { RootLayout } from '@/components/layout/layout.component.root';
import type { Locale } from '@/i18n/i18n.config';
import { redirect } from '@/i18n/i18n.navigation';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getPublicTour } from '../../tours.api.server';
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
 */
export default async function TourBookingPage({ params }: BookingPageProps) {
  const { locale, id } = await params;
  const tour = await getPublicTour(id);
  if (!tour) notFound();

  if (tour.contentLanguage !== locale) {
    redirect({ href: `/tours/${tour.id}/book`, locale: tour.contentLanguage });
  }

  return (
    <RootLayout>
      <TourBookingForm tour={tour} />
    </RootLayout>
  );
}
