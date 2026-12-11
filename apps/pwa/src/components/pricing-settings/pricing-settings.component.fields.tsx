'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { toast } from 'react-toastify';
import {
  PricingSettings,
  priceBasisValues,
  TourPriceBasis,
} from './pricing-settings.types';

/**
 * The agency's default price basis, as its owner (website page) and staff
 * (agency review) edit it. Saves on change, like the crawl-consent switch.
 */
export function PriceBasisField({
  value,
  onSave,
  isSaving,
  readOnly = false,
}: {
  value: TourPriceBasis;
  onSave: (next: Pick<PricingSettings, 'defaultPriceBasis'>) => Promise<unknown>;
  isSaving: boolean;
  readOnly?: boolean;
}) {
  const t = useTranslations('dashboard.pricingSettings');
  const tBasis = useTranslations('dashboard.myTours.priceBasis');
  const errorMessage = useApiErrorMessage();
  const id = useId();

  const save = async (defaultPriceBasis: TourPriceBasis) => {
    try {
      await onSave({ defaultPriceBasis });
      toast.success(t('saved'));
    } catch (error) {
      toast.error(errorMessage(error, t('saveError')));
    }
  };

  return (
    <div>
      <label htmlFor={`${id}-basis`} className="text-sm font-semibold text-slate-800">
        {t('basisLabel')}
      </label>
      <p id={`${id}-basis-hint`} className="mt-0.5 text-xs leading-5 text-slate-500">
        {t('basisHint')}
      </p>
      <select
        id={`${id}-basis`}
        aria-describedby={`${id}-basis-hint`}
        value={value}
        disabled={readOnly || isSaving}
        onChange={(event) => save(event.target.value as TourPriceBasis)}
        className="mt-2 min-h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60 sm:max-w-xs"
      >
        {priceBasisValues.map((basis) => (
          <option key={basis} value={basis}>
            {tBasis(basis)}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * The agency's default for how new bookings arrive: paid at once (instant
 * checkout) or quoted first. Each offered tour may override it on its own
 * page. Saves on change.
 */
export function InstantCheckoutField({
  value,
  onSave,
  isSaving,
  readOnly = false,
}: {
  value: boolean;
  onSave: (next: Pick<PricingSettings, 'instantCheckout'>) => Promise<unknown>;
  isSaving: boolean;
  readOnly?: boolean;
}) {
  const t = useTranslations('dashboard.bookingSettings');
  const errorMessage = useApiErrorMessage();

  const save = async (instantCheckout: boolean) => {
    try {
      await onSave({ instantCheckout });
      toast.success(t('saved'));
    } catch (error) {
      toast.error(errorMessage(error, t('saveError')));
    }
  };

  return (
    <ChoiceCards
      legend={t('legend')}
      value={value ? 'instant' : 'quote'}
      disabled={readOnly || isSaving}
      onChange={(next) => save(next === 'instant')}
      options={(['instant', 'quote'] as const).map((key) => ({
        value: key,
        title: t(`options.${key}.title`),
        body: t(`options.${key}.body`),
      }))}
    />
  );
}

/**
 * A short list of radio cards, a title and a line each. Shared by the
 * instant-checkout default and a tour's own choice.
 */
export function ChoiceCards<T extends string>({
  legend,
  value,
  options,
  onChange,
  disabled = false,
  className,
}: {
  legend: string;
  value: T;
  options: { value: T; title: string; body?: string }[];
  onChange: (next: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  const name = useId();

  return (
    <fieldset className={cn('min-w-0', className)} disabled={disabled}>
      <legend className="mb-2 text-xs font-semibold text-slate-500">{legend}</legend>
      <div className="grid gap-2">
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <label
              key={option.value}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 transition-colors duration-200 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary has-[:disabled]:cursor-not-allowed',
                checked
                  ? 'border-primary bg-primary-50'
                  : 'border-line hover:bg-canvas has-[:disabled]:hover:bg-transparent',
                disabled && !checked && 'opacity-60',
              )}
            >
              <input
                type="radio"
                name={name}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="mt-1 accent-primary"
              />
              <span className="min-w-0">
                <span
                  className={cn(
                    'block text-sm font-semibold',
                    checked ? 'text-primary-700' : 'text-slate-800',
                  )}
                >
                  {option.title}
                </span>
                {option.body && (
                  <span className="mt-0.5 block text-xs leading-5 text-slate-600">
                    {option.body}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
