import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { formatCurrency } from './format.currency';

/**
 * Locale-aware cost formatting.
 *
 * This replaces the previous `toLocaleString('fa-IR')` helpers. Two things
 * changed and both matter:
 *
 *  - the locale is no longer hardcoded, so the same call renders `۱۲٬۵۰۰ ت`
 *    under `fa` and `12,500 T` under `en`;
 *  - the unit is part of the message (`"{amount} ت"`) rather than concatenated
 *    onto the number, because where the unit sits relative to the amount is a
 *    translator's decision, not a developer's.
 *
 * The currency itself is deliberately *not* localised — a tour priced in Toman
 * is priced in Toman whatever language the page is in. Only its presentation
 * changes.
 */
export function useCostFormatter() {
  const format = useFormatter();
  const t = useTranslations('format');

  /** `12500` → `۱۲٬۵۰۰ ت`, nullish → `—`. */
  function formatCost(cost: number | undefined | null): string {
    if (!cost) return t('unknown');
    return t('cost', { amount: format.number(cost, 'integer') });
  }

  /** Same value with the unit spelled out — `۱۲٬۵۰۰ تومان`. */
  function formatCostLong(cost: number | undefined | null): string {
    if (!cost) return t('unknown');
    return t('costLong', { amount: format.number(cost, 'integer') });
  }

  /** Caption under a cost: the unit when there is one, else an explanation. */
  function formatCostSubtext(cost: number | undefined | null): string {
    return cost ? t('unit') : t('noCost');
  }

  return { formatCost, formatCostLong, formatCostSubtext };
}

/** Locale-aware display names for Toman and any ISO 4217 currency code. */
export function useCurrencyFormatter() {
  const locale = useLocale();
  const t = useTranslations('format');

  return (code: string | null | undefined) =>
    formatCurrency(code, locale, t('unit'));
}
