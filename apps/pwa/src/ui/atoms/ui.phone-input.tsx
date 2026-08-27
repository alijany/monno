'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { IconChevronDown } from '@tabler/icons-react';
import { isValidPhoneNumber } from 'libphonenumber-js';
import { useLocale, useTranslations } from 'next-intl';
import {
  ComponentType,
  InputHTMLAttributes,
  SelectHTMLAttributes,
  useMemo,
  useSyncExternalStore,
} from 'react';
import StandardPhoneInput, {
  Country,
  Labels,
  getCountries,
  getCountryCallingCode,
} from 'react-phone-number-input';
import flags from 'react-phone-number-input/flags';
import englishLabels from 'react-phone-number-input/locale/en';

type PhoneInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'defaultValue' | 'onChange' | 'type'
> & {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  error?: string;
  containerClassName?: string;
};

type CountryOption = {
  value?: Country;
  label: string;
  divider?: boolean;
};

type CompactCountrySelectProps = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'value' | 'onChange'
> & {
  value?: Country;
  onChange: (country?: Country) => void;
  options: CountryOption[];
  readOnly?: boolean;
  iconComponent: ComponentType<{ country?: Country; label: string }>;
};

const COUNTRIES = getCountries();
const FALLBACK_COUNTRY: Record<string, Country> = { fa: 'IR', en: 'US' };
const subscribeToBrowserLocale = () => () => undefined;
const browserLabelsCache = new Map<string, Labels>();

export function normalizePhoneDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

export function isInternationalPhone(value: string) {
  return value.startsWith('+') && isValidPhoneNumber(value);
}

function localCountry(locale: string): Country {
  if (
    typeof Intl !== 'undefined' &&
    Intl.DateTimeFormat().resolvedOptions().timeZone === 'Asia/Tehran'
  ) {
    return 'IR';
  }
  if (typeof navigator !== 'undefined') {
    for (const language of navigator.languages) {
      const region = language.match(/[-_]([A-Z]{2})\\b/i)?.[1]?.toUpperCase();
      if (region && COUNTRIES.includes(region as Country)) return region as Country;
    }
  }
  return FALLBACK_COUNTRY[locale] ?? 'US';
}

function localizedBrowserLabels(
  locale: string,
  countryLabel: string,
  phoneLabel: string,
): Labels {
  const cacheKey = `${locale}:${countryLabel}:${phoneLabel}`;
  const cached = browserLabelsCache.get(cacheKey);
  if (cached) return cached;

  const displayNames = new Intl.DisplayNames([locale], { type: 'region' });
  const labels: Labels = {
    ...englishLabels,
    country: countryLabel,
    phone: phoneLabel,
  };
  for (const country of COUNTRIES) {
    labels[country] = displayNames.of(country) ?? englishLabels[country];
  }
  browserLabelsCache.set(cacheKey, labels);
  return labels;
}

function CompactCountrySelect({
  value,
  onChange,
  options,
  disabled,
  readOnly,
  iconComponent: CountryIcon,
  ...props
}: CompactCountrySelectProps) {
  const selected = options.find((option) => option.value === value);

  return (
    <div className="phone-country-select">
      <select
        {...props}
        value={value ?? 'ZZ'}
        disabled={disabled || readOnly}
        onChange={(event) => {
          const next = event.target.value;
          onChange(next === 'ZZ' ? undefined : (next as Country));
        }}
        className="phone-country-select-native"
      >
        {options.map((option) => (
          <option
            key={option.divider ? 'divider' : (option.value ?? 'ZZ')}
            value={option.divider ? 'divider' : (option.value ?? 'ZZ')}
            disabled={option.divider}
          >
            {option.label}
          </option>
        ))}
      </select>
      {value && selected && (
        <>
          <CountryIcon country={value} label={selected.label} />
          <span className="phone-country-calling-code" dir="ltr">
            +{getCountryCallingCode(value)}
          </span>
        </>
      )}
      <IconChevronDown className="size-3.5 text-slate-400" aria-hidden />
    </div>
  );
}

export function PhoneInput({
  value,
  onChange,
  label,
  error,
  id,
  disabled,
  required,
  className,
  containerClassName,
  ...props
}: PhoneInputProps) {
  const locale = useLocale();
  const t = useTranslations('common.phoneInput');
  const fallback = FALLBACK_COUNTRY[locale] ?? 'US';
  const defaultCountry = useSyncExternalStore(
    subscribeToBrowserLocale,
    () => localCountry(locale),
    () => fallback,
  );
  const inputId = id ?? 'phone';
  const errorId = error ? `${inputId}-error` : undefined;
  const countryLabel = t('countryLabel');
  const phoneLabel = t('placeholder');
  const serverLabels = useMemo<Labels>(
    () => ({ ...englishLabels, country: countryLabel, phone: phoneLabel }),
    [countryLabel, phoneLabel],
  );
  const labels = useSyncExternalStore(
    subscribeToBrowserLocale,
    () => localizedBrowserLabels(locale, countryLabel, phoneLabel),
    () => serverLabels,
  );

  return (
    <div className={cn('w-full', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="mb-2 flex items-center gap-2 text-[13px] font-medium text-slate-700"
        >
          {label}
        </label>
      )}
      <StandardPhoneInput
        {...props}
        id={inputId}
        value={value || undefined}
        onChange={(next) => onChange(next ?? '')}
        defaultCountry={defaultCountry}
        labels={labels}
        flags={flags}
        addInternationalOption={false}
        countrySelectComponent={CompactCountrySelect}
        placeholder={t('placeholder')}
        disabled={disabled}
        required={required}
        autoComplete={props.autoComplete ?? 'tel'}
        aria-invalid={Boolean(error)}
        aria-describedby={errorId ?? props['aria-describedby']}
        className={cn(
          'phone-input-control',
          error && 'phone-input-control--error',
          className,
        )}
      />
      {error && (
        <p id={errorId} className="mt-1 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
