'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { RootLayout } from '@/components/layout/layout.component.root';
import { Link } from '@/i18n/i18n.navigation';
import { Button, Card, CardContent } from '@/ui/atoms';
import { Spinner } from '@/ui/atoms/ui.atoms.spinner';
import { DataView } from '@/ui/molecules';
import {
  IconCircleCheck,
  IconCircleX,
  IconClockHour4,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { use } from 'react';
import { usePaymentAttempt } from '../../payments.api';
import { PaymentAttempt } from '../../payments.types';

/**
 * Where the payer lands after the provider (via `GET /payments/return/:id`).
 * It shows only what the API says about the attempt, polling while the
 * outcome is unknown; query parameters on this URL are never read.
 */
export default function PaymentAttemptPage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const { publicId } = use(params);
  return (
    <ProtectedRoute>
      <RootLayout>
        {/* RootLayout already provides the page's <main>. */}
        <div className="container mx-auto flex min-h-[60vh] max-w-lg items-center px-4 py-16">
          <AttemptStatus publicId={publicId} />
        </div>
      </RootLayout>
    </ProtectedRoute>
  );
}

function AttemptStatus({ publicId }: { publicId: string }) {
  const t = useTranslations('payments.attempt');
  const { data, error, isLoading, refresh } = usePaymentAttempt(publicId);

  return (
    <DataView
      data={data}
      error={error}
      isLoading={isLoading}
      onRetry={refresh}
      errorTitle={t('loadErrorTitle')}
      errorMessage={t('loadErrorMessage')}
      className="w-full"
    >
      {data && <AttemptCard attempt={data} />}
    </DataView>
  );
}

function AttemptCard({ attempt }: { attempt: PaymentAttempt }) {
  const t = useTranslations('payments.attempt');
  const format = useFormatter();
  const { payable } = attempt;
  const amount = format.number(
    payable.amountMinor / 10 ** payable.currencyExponent,
    { maximumFractionDigits: payable.currencyExponent },
  );
  // A currency the catalog does not name yet still shows, as its code.
  const currencyKey = `currency.${payable.currencyCode}` as 'currency.IRT';
  const currency = t.has(currencyKey) ? t(currencyKey) : payable.currencyCode;

  const view = (() => {
    switch (attempt.status) {
      case 'succeeded':
        return {
          icon: <IconCircleCheck className="size-12 text-green-600" aria-hidden />,
          title: t('succeeded.title'),
          body: t('succeeded.body'),
        };
      case 'failed':
      case 'canceled':
      case 'expired':
        return {
          icon: <IconCircleX className="size-12 text-red-600" aria-hidden />,
          title: t(`${attempt.status}.title`),
          body: t(`${attempt.status}.body`),
        };
      case 'requires_action':
        return {
          icon: <IconClockHour4 className="size-12 text-amber-600" aria-hidden />,
          title: t('requiresAction.title'),
          body: t('requiresAction.body'),
        };
      default:
        return {
          icon: <Spinner size="lg" />,
          title: t('confirming.title'),
          body: t('confirming.body'),
        };
    }
  })();

  return (
    <Card className="w-full text-center">
      <CardContent className="flex flex-col items-center gap-4 py-10">
        {view.icon}
        <h1 className="text-xl font-bold" aria-live="polite">
          {view.title}
        </h1>
        <p className="text-slate-600">{view.body}</p>

        <dl className="w-full rounded-lg bg-slate-50 p-4 text-start text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">{t('for')}</dt>
            <dd className="font-medium">{payable.description}</dd>
          </div>
          <div className="mt-2 flex justify-between gap-4">
            <dt className="text-slate-500">{t('amount')}</dt>
            <dd className="font-medium">
              {t('amountValue', { amount, currency })}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap justify-center gap-2">
          {attempt.status === 'requires_action' && attempt.redirectUrl && (
            <a href={attempt.redirectUrl}>
              <Button>{t('continueToPayment')}</Button>
            </a>
          )}
          <Link href={payable.returnPath}>
            <Button variant={attempt.status === 'succeeded' ? 'primary' : 'outline'}>
              {attempt.status === 'succeeded' ? t('continue') : t('back')}
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
