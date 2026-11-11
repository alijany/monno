'use client';

import { useSyncExternalStore } from 'react';
import { BUSINESS_TIME_ZONE } from '@/i18n/i18n.config';

/** The zone never changes for the life of the page, so nothing ever fires. */
function subscribe() {
  return () => {};
}

function clientTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || BUSINESS_TIME_ZONE;
}

function serverTimeZone(): string {
  return BUSINESS_TIME_ZONE;
}

/**
 * The viewer's own zone — what the planner composes in and where lead
 * follow-up days begin and end.
 *
 * `useSyncExternalStore` rather than `useState` + `useEffect` on purpose: it
 * takes a separate server snapshot, so the hydration pass matches the server
 * HTML exactly and React swaps to the real zone afterwards. Reading
 * `Intl…resolvedOptions()` during render instead would make the first client
 * render disagree with the server HTML on every date on the page.
 *
 * The server cannot know the viewer's zone — no HTTP header carries it (see
 * `docs/engine/localization.md`) — so `BUSINESS_TIME_ZONE` is the honest
 * server-side answer and also the fallback when `Intl` reports nothing.
 */
export function useViewerTimeZone(): string {
  return useSyncExternalStore(subscribe, clientTimeZone, serverTimeZone);
}
