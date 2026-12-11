import { ROOT_CLIENT_NAMESPACES } from '@/i18n/i18n.config';
import pick from 'lodash/pick';
import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';

/** A signed-in step, not a landing page: never indexed. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Widens the tours segment's catalog with the booking strings, the policy
 * text, API error copy and the embedded sign-in step's `login` strings (a
 * guest signs in inside the page). A nested provider replaces the inherited
 * messages, so the root and `tours` namespaces are re-sent with them.
 */
export default async function TourBookingLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const messages = await getMessages();
  return (
    <NextIntlClientProvider
      messages={pick(messages, [
        ...ROOT_CLIENT_NAMESPACES,
        'tours',
        'booking',
        'partnerOffer',
        'errors',
        'login',
      ])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
