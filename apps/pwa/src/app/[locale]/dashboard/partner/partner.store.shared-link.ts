'use client';

import { useSyncExternalStore } from 'react';

/**
 * Whether this partner has shared or copied a storefront link on this device:
 * the start guide's "share your link" step (brief 053). A device-local hint
 * for a guide, not a record — nothing is sent, and a new device simply asks
 * again. Keyed by slug so a second partner account on the same browser starts
 * its own guide.
 */
const storageKey = (slug: string) => `partner-shared:${slug}`;
const listeners = new Set<() => void>();

function read(slug: string): boolean {
  try {
    return localStorage.getItem(storageKey(slug)) === '1';
  } catch {
    return false;
  }
}

export function markLinkShared(slug: string) {
  try {
    localStorage.setItem(storageKey(slug), '1');
  } catch {
    // Storage refused (private mode, quota): the guide just asks again.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLinkShared(slug: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => read(slug),
    () => false,
  );
}
