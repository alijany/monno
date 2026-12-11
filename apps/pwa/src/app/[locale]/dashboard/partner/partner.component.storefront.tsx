'use client';

import { clientStorefrontParentHost } from '@/config/storefront.config';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import {
  IconCopy,
  IconExternalLink,
  IconLink,
  IconPalette,
  IconShare,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { toast } from 'react-toastify';
import { markLinkShared } from './partner.store.shared-link';

/**
 * The approved partner's storefront address and per-tour links (E10-4).
 *
 * The host comes from configuration (`NEXT_PUBLIC_STOREFRONT_PARENT_HOST`),
 * never from the dashboard's own address. The scheme is the dashboard's: the
 * storefront is served alongside it, so an `https` panel shares `https` links.
 * When storefronts are not configured no link renders, rather than handing the
 * partner an address that does not resolve.
 */

/** `<slug>.<parent>`, or null when storefronts are not configured. */
export function storefrontHost(slug: string): string | null {
  return clientStorefrontParentHost
    ? `${slug}.${clientStorefrontParentHost}`
    : null;
}

/** An absolute storefront URL, built at click time from the page's scheme. */
function storefrontLink(host: string, path = ''): string {
  return `${globalThis.location.protocol}//${host}${path}`;
}

async function copy(text: string, success: string, failure: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(success);
    return true;
  } catch {
    toast.error(failure);
    return false;
  }
}

/**
 * Whether a link is handed to the device's share sheet rather than copied.
 * Phones only: partners post from their phones to Telegram and Instagram,
 * while desktop share dialogs are a detour for someone who wants a link to
 * paste. Read after hydration, so the server and first render agree on "copy".
 */
const SHARE_QUERY = '(pointer: coarse)';

function canShareNatively(): boolean {
  return (
    typeof navigator.share === 'function' &&
    window.matchMedia(SHARE_QUERY).matches
  );
}

function useCanShare(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(SHARE_QUERY);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    canShareNatively,
    () => false,
  );
}

/**
 * Opens the share sheet where {@link useCanShare} allows it, otherwise
 * copies. Dismissing the sheet is a choice, not a failure; any other refusal
 * falls back to copying so the partner still leaves with the link. A link
 * that left the page ticks the start guide's share step for this partner.
 */
async function shareOrCopy(
  slug: string,
  link: { url: string; title: string },
  copied: string,
  failed: string,
) {
  if (canShareNatively()) {
    try {
      await navigator.share(link);
      markLinkShared(slug);
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  if (await copy(link.url, copied, failed)) markLinkShared(slug);
}

/**
 * Shares — or, off a phone, copies — the storefront address. The page header
 * fills it as the page's primary action; the start guide uses it quietly.
 */
export function ShareStorefrontButton({
  slug,
  displayName,
  variant = 'primary',
  size,
  className,
}: {
  slug: string;
  displayName: string;
  variant?: 'primary' | 'outline';
  size?: 'sm' | 'md';
  className?: string;
}) {
  const t = useTranslations('partner.storefront');
  const canShare = useCanShare();
  const host = storefrontHost(slug);
  if (!host) return null;
  const Icon = canShare ? IconShare : IconCopy;

  return (
    <Button
      variant={variant}
      size={size}
      className={cn('gap-1.5 whitespace-nowrap text-[13px] font-semibold', className)}
      onClick={() =>
        void shareOrCopy(
          slug,
          { url: storefrontLink(host), title: displayName },
          t('copied'),
          t('copyFailed'),
        )
      }
    >
      <Icon className="size-4" aria-hidden />
      {canShare ? t('share') : t('copy')}
    </Button>
  );
}

const secondaryLinkClass =
  'flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-white px-4 text-[13px] font-semibold text-slate-700 transition-colors duration-200 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:flex-none';

/**
 * An approved partner's page header: the page title, the storefront address
 * and its actions. Sharing the address is the primary action — a partner earns
 * only from links they post. The secondary action leads to the design page
 * from elsewhere, and opens the live storefront on the design page itself.
 */
export function StorefrontHeader({
  slug,
  displayName,
  title,
  secondary,
}: {
  slug: string;
  displayName: string;
  title: string;
  secondary: 'design' | 'view';
}) {
  const t = useTranslations('partner.storefront');
  const tDesign = useTranslations('partner.design');
  const host = storefrontHost(slug);

  return (
    <header className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:items-end sm:justify-between lg:p-5">
      <div className="min-w-0">
        <h1 dir="auto" className="text-xl font-bold text-slate-900 lg:text-2xl">
          {title}
        </h1>
        {host && (
          <>
            <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
            <p className="mt-2 flex min-w-0 items-center gap-2 text-sm font-semibold text-primary-700">
              <IconLink className="size-4 shrink-0" aria-hidden />
              <span dir="ltr" className="truncate">
                {host}
              </span>
            </p>
          </>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <ShareStorefrontButton
          slug={slug}
          displayName={displayName}
          className="min-h-11 flex-1 sm:flex-none"
        />
        {secondary === 'design' ? (
          <Link href="/dashboard/partner/storefront" className={secondaryLinkClass}>
            <IconPalette className="size-4" aria-hidden />
            {t('design')}
          </Link>
        ) : (
          host && (
            <a
              href={storefrontLink(host)}
              target="_blank"
              rel="noopener"
              className={secondaryLinkClass}
            >
              <IconExternalLink className="size-4" aria-hidden />
              {tDesign('viewLive')}
            </a>
          )
        )}
      </div>
    </header>
  );
}

/**
 * Shares — or, off a phone, copies — `<storefront>/tours/<id>` for a tour on
 * the partner's storefront. A tour not on it has no storefront page, so
 * callers render this only for selected, available tours.
 */
export function ShareTourButton({
  slug,
  tourId,
  tourLabel,
  variant = 'outline',
  className,
}: {
  slug: string;
  tourId: number;
  tourLabel: string;
  variant?: 'primary' | 'outline';
  className?: string;
}) {
  const t = useTranslations('partner.storefront');
  const canShare = useCanShare();
  const host = storefrontHost(slug);
  if (!host) return null;
  const Icon = canShare ? IconShare : IconCopy;

  return (
    <Button
      variant={variant}
      className={cn('min-h-11 gap-1.5', className)}
      aria-label={
        canShare
          ? t('shareTourAria', { tour: tourLabel })
          : t('copyTourAria', { tour: tourLabel })
      }
      onClick={() =>
        void shareOrCopy(
          slug,
          { url: storefrontLink(host, `/tours/${tourId}`), title: tourLabel },
          t('tourCopied'),
          t('copyFailed'),
        )
      }
    >
      <Icon className="size-4" aria-hidden />
      {canShare ? t('shareTour') : t('copyTour')}
    </Button>
  );
}
