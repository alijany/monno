import { registerDecorator, ValidationOptions } from 'class-validator';

/**
 * A public, dotted hostname. IDNs (ایران.ir) arrive already punycoded from
 * `new URL()`, so an ASCII pattern is enough. It also rejects bare IP literals
 * for free — `192.168.1.1` has no alphabetic TLD, `[::1]` has no dot.
 */
const PUBLIC_HOSTNAME =
  /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Names that resolve inside a network rather than on the public internet. */
const INTERNAL_SUFFIX = /\.(local|internal|localdomain|home|lan)$/i;

/** `AgencyChannelEntity.address` is a varchar(255); refuse rather than truncate. */
const MAX_LENGTH = 255;

/**
 * Normalize what an agency owner actually types into a storable site address,
 * or `null` if it isn't one.
 *
 * Two jobs. The first is kindness: a non-technical owner types `example.com`,
 * `WWW.Example.COM/`, or pastes a link with a tracking query, and none of that
 * should be an error message. The second is containment — this value is later
 * handed to a crawl target (E4-9), so anything that could aim our crawler at an
 * internal host is rejected at the boundary where it enters the system, not at
 * the boundary where it would be fetched.
 */
export function normalizeWebsiteUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Agencies type a domain far more often than a full URL.
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  // Credentials in a URL are never a site address, and would be stored in clear.
  if (url.username || url.password) return null;

  const host = url.hostname.toLowerCase();
  if (!PUBLIC_HOSTNAME.test(host) || INTERNAL_SUFFIX.test(host)) return null;

  // Query and fragment are session state, not an address. The path is kept:
  // an agency pasting `/tours` is telling us where their tours live.
  const port = url.port ? `:${url.port}` : '';
  const path = url.pathname.replace(/\/+$/, '');
  const normalized = `${url.protocol}//${host}${port}${path}`;

  return normalized.length <= MAX_LENGTH ? normalized : null;
}

/** Validates the raw input; the service stores {@link normalizeWebsiteUrl}'s output. */
export function IsWebsiteUrl(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isWebsiteUrl',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate: (value: unknown) => normalizeWebsiteUrl(value) !== null,
      },
    });
  };
}
