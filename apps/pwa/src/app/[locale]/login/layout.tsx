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
      messages={pick(messages, [...ROOT_CLIENT_NAMESPACES, 'login'])}
    >
      {children}
    </NextIntlClientProvider>
  );
}
