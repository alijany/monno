import { brand } from '@/config/brand.config';
import { absoluteSiteUrl } from '@/config/site.config';
import { getPathname, Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { IconMapRoute, IconShieldCheck, IconUserHeart } from '@tabler/icons-react';
import { getLocale, getTranslations } from 'next-intl/server';
import Image from 'next/image';
import { storefrontThemeStyle } from '@/libs/storefront/storefront.theme';
import {
  ChannelLinks,
  PartnerAvatar,
  PartnerIdentity,
} from './storefront.component.blocks';
import type { PublicStorefront } from './storefront.types';

/**
 * The frame of a partner storefront: the partner's name in the header and
 * Monno's terms, privacy and support in the footer — and none of the main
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
      className="flex min-h-screen flex-col bg-white"
      style={storefrontThemeStyle(
        storefront.page.root.props.theme,
        storefront.page.root.props.brandColor,
      )}
    >
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur-xl">
        <div className="container mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 md:px-8">
          <Link
            href="/"
            className="min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <PartnerIdentity
              displayName={storefront.displayName}
              logoUrl={storefront.logoUrl}
              byline={t('byline')}
            />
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
          className="container mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-6 text-[13px] sm:px-6 md:px-8"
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
          <span className="ms-auto font-bold text-slate-600">
            {brand.name}
          </span>
        </nav>
      </footer>
    </div>
  );
}

/**
 * Who runs the tour, who handles the booking, and who the storefront's owner
 * is — stated on every storefront page, before the traveler acts. Beside it,
 * the partner's own card (Airbnb's "Meet your host"), so a page without a
 * PartnerProfile block still says whose recommendations these are.
 */
export async function StorefrontDisclosure({
  storefront,
  showProfile = true,
}: {
  storefront: PublicStorefront;
  /** Off when the page already has a PartnerProfile block. */
  showProfile?: boolean;
}) {
  const t = await getTranslations('storefront');
  const { displayName, bio, channels } = storefront;
  // Isolated: a Latin name inside a Persian sentence must not reorder it.
  const name = `\u2068${displayName}\u2069`;
  const facts = [
    { icon: IconMapRoute, text: t('disclosure.agency') },
    { icon: IconShieldCheck, text: t('disclosure.veravoy') },
    { icon: IconUserHeart, text: t('disclosure.partner', { name }) },
  ];

  return (
    <div
      className={cn(
        'grid gap-8 border-t border-line pt-10',
        showProfile && 'lg:grid-cols-2 lg:gap-12',
      )}
    >
      {showProfile && (
        <section
          aria-labelledby="storefront-partner"
          className="flex flex-col gap-4 rounded-3xl bg-storefront-tint p-6 sm:flex-row sm:gap-5"
        >
          <PartnerAvatar displayName={displayName} large />
          <div className="min-w-0">
            <h2
              id="storefront-partner"
              className="text-xl font-extrabold tracking-[-0.02em] text-storefront-ink"
            >
              {t('disclosure.about', { name })}
            </h2>
            {bio && (
              <p className="mb-4 mt-1.5 whitespace-pre-line text-sm leading-6 text-slate-700">
                <bdi>{bio}</bdi>
              </p>
            )}
            <ChannelLinks
              channels={channels}
              aria={t('profile.channelsAria')}
              label={(key) => t(`profile.channels.${key}`)}
            />
          </div>
        </section>
      )}

      <section aria-labelledby="storefront-disclosure">
        <h2
          id="storefront-disclosure"
          className="text-xl font-extrabold tracking-[-0.02em] text-storefront-ink"
        >
          {t('disclosure.title')}
        </h2>
        <ul className="mt-4 flex flex-col gap-3.5 text-sm leading-6 text-slate-700">
          {facts.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3">
              <Icon
                size={20}
                stroke={1.8}
                aria-hidden
                className="mt-0.5 shrink-0 text-storefront-accent"
              />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
