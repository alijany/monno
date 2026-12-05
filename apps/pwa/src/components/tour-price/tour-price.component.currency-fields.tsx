'use client';

import { useCurrencyFormatter } from '@/libs/format/format.util';
import { cn } from '@/libs/style/style.util.helpers';
import { CurrencyInput } from '@/ui/atoms';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';

/**
 * The currencies a hand-entered price may be stated in: the ones the server
 * can convert to toman (core-api `CONVERTIBLE_CURRENCIES`, less IRR, which no
 * agency prices a tour in). Any other currency could not be sold online.
 */
export const TOUR_PRICE_CURRENCIES = ['IRT', 'USD', 'EUR', 'AED'] as const;

/** The second part of a mixed price; `currency: null` means there is none. */
export interface PriceAddOn {
  amount: number | null;
  currency: string | null;
}

export const NO_ADD_ON: PriceAddOn = { amount: null, currency: null };

/** The add-on as the API takes it: both parts, or null for both. */
export const addOnPayload = (addOn: PriceAddOn) =>
  addOn.amount != null && addOn.currency
    ? { priceAddOnAmount: addOn.amount, priceAddOnCurrency: addOn.currency }
    : { priceAddOnAmount: null, priceAddOnCurrency: null };

/** A sensible second currency: toman beside a foreign price, else dollars. */
const otherCurrency = (main: string) => (main === 'IRT' ? 'USD' : 'IRT');

const selectClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500';

/**
 * The currency a price is stated in, and an optional second amount in another
 * currency paid together with it — "990 دلار + 149,900,000 تومان"
 * (docs/engine/tour-variants-and-pricing.md §9). The amount itself stays with
 * the caller's own price field; this only says what it is in.
 *
 * The add-on can never share the main currency: that would just be a bigger
 * price, and the server refuses it, so the choice is never offered.
 */
export function PriceCurrencyFields({
  idPrefix,
  currency,
  addOn,
  onChange,
  addOnHint,
  className,
}: {
  idPrefix: string;
  currency: string;
  addOn: PriceAddOn;
  onChange: (next: { currency: string; addOn: PriceAddOn }) => void;
  /** Extra context under the add-on, e.g. that it applies to every option. */
  addOnHint?: string;
  className?: string;
}) {
  const t = useTranslations('tourPrice');
  const currencyName = useCurrencyFormatter();
  const choices = TOUR_PRICE_CURRENCIES.includes(
    currency as (typeof TOUR_PRICE_CURRENCIES)[number],
  )
    ? [...TOUR_PRICE_CURRENCIES]
    : [currency, ...TOUR_PRICE_CURRENCIES];

  const chooseCurrency = (next: string) =>
    onChange({
      currency: next,
      addOn:
        addOn.currency === next
          ? { ...addOn, currency: otherCurrency(next) }
          : addOn,
    });

  return (
    <div className={cn('space-y-2', className)}>
      <div>
        <label
          htmlFor={`${idPrefix}-currency`}
          className="mb-2 block font-medium text-slate-700"
        >
          {t('currency')}
        </label>
        <select
          id={`${idPrefix}-currency`}
          className={selectClass}
          value={currency}
          onChange={(event) => chooseCurrency(event.target.value)}
        >
          {choices.map((code) => (
            <option key={code} value={code}>
              {currencyName(code)}
            </option>
          ))}
        </select>
      </div>

      {addOn.currency == null ? (
        <button
          type="button"
          onClick={() =>
            onChange({
              currency,
              addOn: { amount: null, currency: otherCurrency(currency) },
            })
          }
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <IconPlus className="size-3.5" />
          {t('addAddOn')}
        </button>
      ) : (
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <CurrencyInput
              packageId={`${idPrefix}-add-on-amount`}
              label={t('addOnAmount')}
              value={addOn.amount}
              onValueChange={(amount) =>
                onChange({ currency, addOn: { ...addOn, amount } })
              }
            />
            <div>
              <label
                htmlFor={`${idPrefix}-add-on-currency`}
                className="mb-2 block font-medium text-slate-700"
              >
                {t('addOnCurrency')}
              </label>
              <select
                id={`${idPrefix}-add-on-currency`}
                className={selectClass}
                value={addOn.currency}
                onChange={(event) =>
                  onChange({
                    currency,
                    addOn: { ...addOn, currency: event.target.value },
                  })
                }
              >
                {TOUR_PRICE_CURRENCIES.filter((code) => code !== currency).map(
                  (code) => (
                    <option key={code} value={code}>
                      {currencyName(code)}
                    </option>
                  ),
                )}
              </select>
            </div>
            <button
              type="button"
              onClick={() => onChange({ currency, addOn: NO_ADD_ON })}
              aria-label={t('removeAddOn')}
              className="mb-1 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
            >
              <IconTrash className="size-4" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-6 text-slate-500">
            {addOnHint ?? t('addOnHint')}
          </p>
        </div>
      )}
    </div>
  );
}
