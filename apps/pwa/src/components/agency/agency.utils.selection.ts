'use client';

/**
 * Which agency the panel is acting for, as `X-Agency-Id` on every API call.
 *
 * Module-level accessors over localStorage, mirroring `auth.utils.tokens.ts`
 * and for the same reason: `fetcher` is not a hook and cannot read React state,
 * yet it is the one place the header can be attached without every domain
 * remembering to.
 *
 * The value is only ever an agency id the profile says the user is an accepted
 * member of — `AuthProvider` resolves it from those rows. It is never typed,
 * never read from a query string, and never guessed.
 */
const SELECTED_AGENCY_KEY = 'selected-agency';

export function getSelectedAgencyId(): number | null {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem(SELECTED_AGENCY_KEY);
  if (!stored) return null;
  const id = Number(stored);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function setSelectedAgencyId(id: number): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SELECTED_AGENCY_KEY, id.toString());
}

export function clearSelectedAgencyId(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(SELECTED_AGENCY_KEY);
}
