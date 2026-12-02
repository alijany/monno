'use client';

import { clientStorefrontParentHost } from '@/config/storefront.config';
import { Link } from '@/i18n/i18n.navigation';
import { Button } from '@/ui/atoms';
import { IconCopy, IconLink, IconPalette } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { toast } from 'react-toastify';

/**
 * The approved partner's storefront address and per-tour links (E10-4).
 *
 * The host comes from configuration (`NEXT_PUBLIC_STOREFRONT_PARENT_HOST`),
 * never from the dashboard's own address. The scheme is the dashboard's: the
 * storefront is served alongside it, so an `https` panel shares `https` links.
 * When storefronts are not configured nothing here renders, rather than
 * handing the partner an address that does not resolve.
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
  } catch {
    toast.error(failure);
  }
}

export function StorefrontAddressPanel({ slug }: { slug: string }) {
  const t = useTranslations('partner.storefront');
  const host = storefrontHost(slug);
  if (!host) return null;

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between lg:p-5">
      <div className="min-w-0">
        <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
        <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-primary-700">
          <IconLink className="size-4 shrink-0" aria-hidden />
          <span dir="ltr" className="truncate">
            {host}
          </span>
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Link
          href="/dashboard/partner/storefront"
          className="flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-semibold text-primary-ink transition-colors duration-200 hover:bg-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <IconPalette className="size-4" aria-hidden />
          {t('design')}
        </Link>
        <Button
          variant="outline"
          className="min-h-11 gap-1.5"
          onClick={() =>
            void copy(storefrontLink(host), t('copied'), t('copyFailed'))
          }
        >
          <IconCopy className="size-4" aria-hidden />
          {t('copy')}
        </Button>
      </div>
    </section>
  );
}

/** Copies `<storefront>/tours/<id>` for one available selection. */
export function CopyTourLinkButton({
  slug,
  tourId,
  tourLabel,
}: {
  slug: string;
  tourId: number;
  tourLabel: string;
}) {
  const t = useTranslations('partner.storefront');
  const host = storefrontHost(slug);
  if (!host) return null;

  return (
    <Button
      variant="outline"
      className="min-h-11 gap-1.5"
      aria-label={t('copyTourAria', { tour: tourLabel })}
      onClick={() =>
        void copy(
          storefrontLink(host, `/tours/${tourId}`),
          t('tourCopied'),
          t('copyFailed'),
        )
      }
    >
      <IconCopy className="size-4" aria-hidden />
      {t('copyTour')}
    </Button>
  );
}
