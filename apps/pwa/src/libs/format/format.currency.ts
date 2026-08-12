/**
 * Returns a localized currency name for display.
 *
 * IRT is a market convention rather than an ISO 4217 currency, so Intl cannot
 * translate it. All standard currency codes are delegated to Intl.DisplayNames;
 * invalid or unknown codes remain visible instead of being guessed.
 */
export function formatCurrency(
  code: string | null | undefined,
  locale: string,
  tomanLabel: string,
): string {
  const normalizedCode = code?.trim().toUpperCase() || 'IRT';

  if (normalizedCode === 'IRT') return tomanLabel;

  try {
    return (
      new Intl.DisplayNames(locale, {
        type: 'currency',
        fallback: 'code',
      }).of(normalizedCode) ?? normalizedCode
    );
  } catch {
    return normalizedCode;
  }
}
