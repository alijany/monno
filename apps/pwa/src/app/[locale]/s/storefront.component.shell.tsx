import { brand } from '@/config/brand.config';
import { absoluteSiteUrl } from '@/config/site.config';
import { getPathname, Link } from '@/i18n/i18n.navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import Image from 'next/image';
import { storefrontThemeStyle } from '@/libs/storefront/storefront.theme';
import type { PublicStorefront } from './storefront.types';

/**
 * The frame of a partner storefront: the partner's name in the header and
 * Veravoy's terms, privacy and support in the footer — and none of the main
 * site's navigation, which on this host would lead into routes that do not
 * exist here.
 *
 * Footer links are absolute on the configured public site. Relative to a
 * storefront host they would resolve to the storefront itself.
 *
 * The partner's theme preset and logo (E10-6) apply here, so the home and
 * tour pages share them; the header, footer and disclosure themselves are
 * fixed and never part of page data.
 */
export async function StorefrontShell({
  storefront,
  children,
}: {
  storefront: PublicStorefront;
  children: React.ReactNode;
}) {
  const t = await getTranslations('storefront');
  const locale = await getLocale();
  const siteUrl = (href: string) =>
    absoluteSiteUrl(getPathname({ href, locale }));

  return (
    <div
      className="flex min-h-screen flex-col bg-canvas"
      style={storefrontThemeStyle(storefront.page.root.props.theme)}
    >
      <header className="border-b border-t-4 border-b-line border-t-storefront-accent bg-white">
        <div className="container mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 md:px-8">
          <Link
            href="/"
            className="min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {storefront.logoUrl ? (
              // A partner upload on Veravoy's own asset host, like tour
              // photos (`tours.component.image.tsx`).
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={storefront.logoUrl}
                alt={storefront.displayName}
                className="block h-9 w-auto max-w-[10rem] object-contain ltr:object-left rtl:object-right"
              />
            ) : (
              <span className="block truncate text-[15px] font-bold text-storefront-ink">
                <bdi>{storefront.displayName}</bdi>
              </span>
            )}
            <span className="block text-xs text-slate-500">{t('byline')}</span>
          </Link>
          <Image
            src="/images/logo.svg"
            alt={brand.name}
            width={32}
            height={24}
            className="h-6 w-auto shrink-0"
          />
        </div>
      </header>

      <main className="grow">{children}</main>

      <footer className="border-t border-line bg-white">
        <nav
          aria-label={t('footer.aria')}
          className="container mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-6 text-xs sm:px-6 md:px-8"
        >
          <a
            href={siteUrl('/terms')}
            className="font-medium text-slate-600 transition-colors hover:text-primary-700"
          >
            {t('footer.terms')}
          </a>
          <a
            href={siteUrl('/privacy')}
            className="font-medium text-slate-600 transition-colors hover:text-primary-700"
          >
            {t('footer.privacy')}
          </a>
          <a
            href={`mailto:${brand.contact.email}`}
            className="font-medium text-slate-600 transition-colors hover:text-primary-700"
          >
            {t('footer.support')}
          </a>
          <span className="ms-auto text-slate-400" dir="ltr">
            {brand.name}
          </span>
        </nav>
      </footer>
    </div>
  );
}

/**
 * Who runs the tour, who handles the booking, and who the storefront's owner
 * is — stated on every storefront page, before the traveler acts.
 */
export async function StorefrontDisclosure({
  displayName,
}: {
  displayName: string;
}) {
  const t = await getTranslations('storefront.disclosure');

  return (
    <section
      aria-labelledby="storefront-disclosure"
      className="rounded-2xl border border-line bg-white p-4 sm:p-5"
    >
      <h2
        id="storefront-disclosure"
        className="text-[15px] font-bold text-brand-ink"
      >
        {t('title')}
      </h2>
      <ul className="mt-2 flex flex-col gap-1.5 text-sm leading-6 text-slate-700">
        <li>{t('agency')}</li>
        <li>{t('veravoy')}</li>
        {/* Isolated: a Latin name inside a Persian sentence must not reorder it. */}
        <li>{t('partner', { name: `\u2068${displayName}\u2069` })}</li>
      </ul>
    </section>
  );
}
