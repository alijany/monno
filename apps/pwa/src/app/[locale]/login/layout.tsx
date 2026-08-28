import { ROOT_CLIENT_NAMESPACES } from '@/i18n/i18n.config';
import pick from 'lodash/pick';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';

export default async function LoginLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const messages = await getMessages();

  return (
    <NextIntlClientProvider
      // `errors` too: the panel renders the API's coded refusal reason for a
      // Google round trip it could not start (`useApiErrorMessage`).
      messages={pick(messages, [...ROOT_CLIENT_NAMESPACES, 'login', 'errors'])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
