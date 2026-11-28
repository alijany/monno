import type { Locale } from '@/i18n/i18n.config';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getStorefront, getStorefrontTours } from '../storefront.api.server';
import { StorefrontToursBrowser } from '../storefront.component.browser';
import {
  StorefrontDisclosure,
  StorefrontShell,
} from '../storefront.component.shell';
import { storefrontUrl } from '../storefront.util';

/**
 * A partner's storefront home (E10-4): their name and introduction, the tours
 * they selected — filterable — and who does what.
 *
 * A Server Component for the same reason as the public tour page: an unknown,
 * reserved, pending or suspended storefront must answer a real 404, decided
 * before anything streams, so there is no `loading.tsx` in this segment. The
 * first page of tours is rendered here too; filters then run in the browser.
 */

type StorefrontPageProps = {
  params: Promise<{ locale: Locale; slug: string }>;
};

export async function generateMetadata({
  params,
}: StorefrontPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const storefront = await getStorefront(slug);
  if (!storefront) notFound();

  const t = await getTranslations({ locale, namespace: 'storefront.meta' });
  const title = t('title', { name: storefront.displayName });
  const description =
    storefront.bio?.trim() || t('description', { name: storefront.displayName });
  // The storefront's own address. Replaces the root layout's homepage
  // canonical and its language map.
  const canonical = storefrontUrl(slug, locale) ?? undefined;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { type: 'website', url: canonical, title, description },
  };
}

export default async function StorefrontPage({ params }: StorefrontPageProps) {
  const { locale, slug } = await params;
  const storefront = await getStorefront(slug);
  if (!storefront) notFound();

  const tours = await getStorefrontTours(slug, locale);
  // The storefront answered a moment ago; a 404 now means it just closed.
  if (!tours) notFound();

  const t = await getTranslations('storefront');

  return (
    <StorefrontShell storefront={storefront}>
      <div className="container mx-auto flex max-w-6xl flex-col gap-6 px-4 pb-14 pt-7 sm:px-6 sm:pt-10 md:px-8">
        <header className="max-w-3xl">
          {/* `bdi`, not `dir="auto"` on the block: a Latin name keeps its own
              order but the heading still aligns with the page's direction. */}
          <h1 className="text-[2rem] font-black leading-[1.2] tracking-[-0.035em] text-brand-ink sm:text-[2.5rem]">
            <bdi>{storefront.displayName}</bdi>
          </h1>
          {storefront.bio && (
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">
              <bdi>{storefront.bio}</bdi>
            </p>
          )}
        </header>

        <section
          aria-labelledby="storefront-tours"
          className="flex flex-col gap-4"
        >
          <h2
            id="storefront-tours"
            className="text-xl font-black tracking-[-0.02em] text-brand-ink sm:text-[1.75rem]"
          >
            {t('toursHeading')}
          </h2>
          <StorefrontToursBrowser
            slug={slug}
            displayName={storefront.displayName}
            initial={tours}
          />
        </section>

        <StorefrontDisclosure displayName={storefront.displayName} />
      </div>
    </StorefrontShell>
  );
}
