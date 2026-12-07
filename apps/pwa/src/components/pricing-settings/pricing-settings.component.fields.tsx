'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { ToggleSwitch } from '@/ui/atoms';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { toast } from 'react-toastify';
import {
  PricingSettings,
  priceBasisValues,
  TourPriceBasis,
} from './pricing-settings.types';

/**
 * The default price basis and instant checkout of one agency, as its owner and
 * as staff edit them. Each change saves at once, like the crawl-consent switch.
 */
export function PricingSettingsFields({
  value,
  onSave,
  isSaving,
  readOnly = false,
}: {
  value: PricingSettings;
  onSave: (next: PricingSettings) => Promise<unknown>;
  isSaving: boolean;
  readOnly?: boolean;
}) {
  const t = useTranslations('dashboard.pricingSettings');
  const tBasis = useTranslations('dashboard.myTours.priceBasis');
  const errorMessage = useApiErrorMessage();
  const id = useId();
  const disabled = readOnly || isSaving;

  const save = async (patch: Partial<PricingSettings>) => {
    try {
      await onSave({
        defaultPriceBasis: value.defaultPriceBasis,
        instantCheckout: value.instantCheckout,
        ...patch,
      });
      toast.success(t('saved'));
    } catch (error) {
      toast.error(errorMessage(error, t('saveError')));
    }
  };

  return (
    <div className="space-y-3">
      <div>
        <label
          htmlFor={`${id}-basis`}
          className="text-sm font-semibold text-slate-800"
        >
          {t('basisLabel')}
        </label>
        <p id={`${id}-basis-hint`} className="mt-0.5 text-xs leading-5 text-slate-500">
          {t('basisHint')}
        </p>
        <select
          id={`${id}-basis`}
          aria-describedby={`${id}-basis-hint`}
          value={value.defaultPriceBasis}
          disabled={disabled}
          onChange={(event) =>
            save({ defaultPriceBasis: event.target.value as TourPriceBasis })
          }
          className="mt-2 min-h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60 sm:max-w-xs"
        >
          {priceBasisValues.map((basis) => (
            <option key={basis} value={basis}>
              {tBasis(basis)}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-start justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3.5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-800">
            {t('instantTitle')}
          </p>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">
            {value.instantCheckout ? t('instantOn') : t('instantOff')}
          </p>
        </div>
        <ToggleSwitch
          checked={value.instantCheckout}
          onChange={(instantCheckout) => save({ instantCheckout })}
          disabled={disabled}
          onColor="bg-emerald-500"
          aria-label={t('instantTitle')}
        />
      </div>
    </div>
  );
}
