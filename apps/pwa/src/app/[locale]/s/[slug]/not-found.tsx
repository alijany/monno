import { absoluteSiteUrl } from '@/config/site.config';
import { getPathname } from '@/i18n/i18n.navigation';
import { IconMapOff } from '@tabler/icons-react';
import { getLocale, getTranslations } from 'next-intl/server';

/**
 * What an unknown, closed or not-yet-approved storefront — or a tour that is
 * not on it — renders, under a real 404. There is no partner to frame the
 * page with, so it points to Veravoy's own directory, absolutely: relative to
 * a storefront host, `/` is this storefront again.
 */
export default async function StorefrontNotFound() {
  const t = await getTranslations('storefront.notFound');
  const locale = await getLocale();

  return (
    <div className="flex min-h-screen items-center bg-canvas">
      <div className="container mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="flex flex-col items-center rounded-2xl border border-line bg-white p-8 text-center sm:p-10">
          <span className="flex size-12 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
            <IconMapOff className="size-6" stroke={1.5} aria-hidden />
          </span>
          <h1 className="mt-4 text-[15px] font-bold text-brand-ink">
            {t('title')}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {t('description')}
          </p>
          <a
            href={absoluteSiteUrl(getPathname({ href: '/', locale }))}
            className="mt-6 flex min-h-11 items-center rounded-lg bg-primary px-5 text-[13px] font-semibold text-primary-ink transition-colors duration-200 hover:bg-primary-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t('cta')}
          </a>
        </div>
      </div>
    </div>
  );
}
