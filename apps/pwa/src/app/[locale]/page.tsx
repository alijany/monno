import { ROOT_CLIENT_NAMESPACES, type LocalePageProps } from '@/i18n/i18n.config';
import pick from 'lodash/pick';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { ToursDirectoryPage } from './tours/tours.component.browser';

/**
 * The traveler entry point is the product itself: search the public directory,
 * inspect a tour, then contact its agency. Explanatory content lives on
 * `/about`, where it does not delay this primary job.
 */
export default async function HomePage({ params }: LocalePageProps) {
  const { locale } = await params;
  const messages = await getMessages({ locale });

  return (
    <NextIntlClientProvider
      messages={pick(messages, [...ROOT_CLIENT_NAMESPACES, 'tours'])}
    >
      <ToursDirectoryPage />
    </NextIntlClientProvider>
  );
}
