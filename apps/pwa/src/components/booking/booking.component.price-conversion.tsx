'use client';

import { priceText } from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { useFormatter, useTranslations } from 'next-intl';
import type { TourOrderPricing } from './booking.types';

/**
 * Where a toman amount came from when the agency priced the tour in a foreign
 * or mixed currency ("990 دلار + 149,900,000 تومان"): the listed price, and
 * the rate each foreign part was converted at. Renders nothing for a plain
 * toman price, which needs no explaining.
 */
export function PriceConversion({
  pricing,
  className,
}: {
  pricing: TourOrderPricing;
  className?: string;
}) {
  const t = useTranslations('booking.pricing');
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const { listedPrice, exchangeRates } = pricing;
  if (!listedPrice || !exchangeRates.length) return null;

  const listed = priceText(listedPrice, {
    amount: (value) => format.number(value, 'integer'),
    currency: currencyName,
  });

  return (
    <div className={cn('space-y-0.5 text-[12px] leading-5 text-slate-600', className)}>
      <p>{t('listed', { price: listed })}</p>
      {exchangeRates.map((rate) => (
        <p key={rate.currency}>
          {t('rate', {
            currency: currencyName(rate.currency),
            rate: format.number(rate.tomanRate, { maximumFractionDigits: 2 }),
            when: format.dateTime(new Date(rate.observedAt), {
              dateStyle: 'medium',
              timeStyle: 'short',
            }),
          })}
        </p>
      ))}
    </div>
  );
}
