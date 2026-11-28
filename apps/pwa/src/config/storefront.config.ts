import { publicSiteOrigin } from './site.config';

// ─── Partner storefront hosts ──────────────────────────────────────────────
// Each approved sales partner's storefront lives at `<slug>.<parent host>`
// (docs/engine/partner-sales.md §Storefront hosting and pages). The parent
// host is configuration, never the request's `Host` header, for the same
// reason `publicSiteOrigin()` is: a URL built from a header is whatever the
// caller claimed.

/** The partner slug format (E10-1), mirrored from `partner.types.ts`. */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_MIN = 3;
const SLUG_MAX = 30;

/** A bare `host[:port]`, lower-cased. Anything else is treated as unset. */
function normalizeParentHost(value: string | undefined): string | null {
  const host = value?.trim().toLowerCase();
  if (!host || !/^[a-z0-9.-]+(:\d{1,5})?$/.test(host)) return null;
  return host;
}

/**
 * The storefront parent host for the server side (`proxy.ts`, metadata).
 *
 * `STOREFRONT_PARENT_HOST` is read at runtime; under Docker, Compose sets it
 * to `DOMAIN`, the name the wildcard router serves. Unset means storefront
 * routing is off: no host is a storefront and the internal `/s/` routes answer
 * 404 everywhere.
 */
export function storefrontParentHost(): string | null {
  return normalizeParentHost(process.env.STOREFRONT_PARENT_HOST);
}

/**
 * The same value for client components, inlined at build time. Under Docker
 * both come from `DOMAIN` (see docker-compose.yml), so the two halves cannot
 * be configured apart.
 *
 * The `process.env` reference must stay literal for Next.js to inline it.
 */
export const clientStorefrontParentHost = normalizeParentHost(
  process.env.NEXT_PUBLIC_STOREFRONT_PARENT_HOST,
);

/** Whether `label` could be a partner slug at all — format only, no lookup. */
export function isStorefrontLabel(label: string): boolean {
  return (
    label.length >= SLUG_MIN &&
    label.length <= SLUG_MAX &&
    SLUG_PATTERN.test(label)
  );
}

/**
 * The slug a request host names, or null when the host is not a storefront:
 * it must be exactly one valid label directly under `parent`. Reserved and
 * unknown slugs still pass — the storefront API answers those with a 404.
 */
export function storefrontSlugFromHost(
  host: string | null,
  parent: string | null,
): string | null {
  if (!host || !parent) return null;
  const normalized = host.trim().toLowerCase();
  const suffix = `.${parent}`;
  if (!normalized.endsWith(suffix)) return null;
  const label = normalized.slice(0, -suffix.length);
  return isStorefrontLabel(label) ? label : null;
}

/**
 * The storefront's absolute origin for crawler-facing URLs: the scheme of the
 * configured public site, the configured parent host. Null when storefronts
 * are off.
 */
export function storefrontOrigin(slug: string): string | null {
  const parent = storefrontParentHost();
  if (!parent) return null;
  const { protocol } = new URL(publicSiteOrigin());
  return `${protocol}//${slug}.${parent}`;
}
