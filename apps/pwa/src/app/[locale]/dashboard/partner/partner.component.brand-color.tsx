'use client';

import { BRAND_COLOR_PATTERN } from '@/libs/storefront/storefront.theme';
import { cn } from '@/libs/style/style.util.helpers';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

/** `#` added and spaces dropped, so a pasted `1d4ed8` still counts. */
function normalize(input: string): string {
  const value = input.replace(/\s/g, '');
  return value && !value.startsWith('#') ? `#${value}` : value;
}

/**
 * A brand color, picked with the platform's color picker or typed as a code.
 * `onChange` only ever receives a valid `#RRGGBB`; a half-typed code stays in
 * the text field until it is one. Used by the design settings and the editor.
 */
export function BrandColorInput({
  value,
  onChange,
  disabled,
  fallback = '#1D4ED8',
}: {
  value: string | undefined;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** What the picker opens on while there is no color yet. */
  fallback?: string;
}) {
  const t = useTranslations('partner.design.brand');
  const [draft, setDraft] = useState(value ?? '');
  // Follow a value changed from outside (the picker, another field).
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDraft(value ?? '');
  }
  const invalid = draft !== '' && !BRAND_COLOR_PATTERN.test(draft);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <label
          className={cn(
            'relative size-11 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-line focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2',
            disabled && 'pointer-events-none opacity-60',
          )}
          style={{ background: value ?? fallback }}
        >
          <input
            type="color"
            value={(value ?? fallback).toLowerCase()}
            disabled={disabled}
            aria-label={t('picker')}
            onChange={(event) => onChange(event.target.value.toUpperCase())}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
        <input
          type="text"
          dir="ltr"
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          value={draft}
          placeholder={fallback}
          disabled={disabled}
          aria-label={t('hex')}
          aria-invalid={invalid}
          onChange={(event) => {
            const next = normalize(event.target.value);
            setDraft(next);
            if (BRAND_COLOR_PATTERN.test(next)) onChange(next.toUpperCase());
          }}
          className={cn(
            'min-h-11 w-32 rounded-lg border bg-white px-3 font-mono text-sm uppercase text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60',
            invalid ? 'border-red-300' : 'border-line',
          )}
        />
      </div>
      {invalid && (
        <p role="alert" className="text-xs text-red-700">
          {t('invalid')}
        </p>
      )}
    </div>
  );
}
