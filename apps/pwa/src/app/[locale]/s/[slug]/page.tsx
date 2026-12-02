import type { Locale } from '@/i18n/i18n.config';
import { Render } from '@puckeditor/core/rsc';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getStorefront } from '../storefront.api.server';
import {
  StorefrontDisclosure,
  StorefrontShell,
} from '../storefront.component.shell';
import {
  storefrontRenderConfig,
  StorefrontRenderMetadata,
} from '../storefront.page.config';
import { storefrontUrl } from '../storefront.util';

/**
 * A partner's storefront home (E10-4): the partner's page document (E10-6)
 * rendered inside the fixed shell, then who does what.
 *
 * The page is the partner's published Puck document, or the default template
 * filled with their name; Puck's server `Render` draws it with the blocks in
 * `storefront.page.config.tsx`, and the tour grid reads live tour data as it
 * renders. No Puck stylesheet is imported: the blocks are styled here.
 *
 * A Server Component for the same reason as the public tour page: an unknown,
 * reserved, pending or suspended storefront must answer a real 404, decided
 * before anything streams, so there is no `loading.tsx` in this segment.
 */

type StorefrontPageProps = {
  params: Promise<{ locale: Locale; slug: string }>;
};

export async function generateMetadata({
  params,
}: StorefrontPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const storefront = await getStorefront(slug, locale);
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
  const storefront = await getStorefront(slug, locale);
  if (!storefront) notFound();

  const { page } = storefront;
  const headingBlock = page.content.find(
    (block) => block.type === 'Hero' || block.type === 'PartnerProfile',
  );
  const metadata: StorefrontRenderMetadata = {
    storefront,
    locale,
    headingBlockId: headingBlock?.props.id ?? null,
  };

  return (
    <StorefrontShell storefront={storefront}>
      <div className="container mx-auto flex max-w-6xl flex-col gap-10 px-4 pb-16 pt-5 sm:gap-14 sm:px-6 sm:pt-7 md:px-8">
        {!headingBlock && (
          <h1 className="sr-only">
            <bdi>{storefront.displayName}</bdi>
          </h1>
        )}
        <Render
          config={storefrontRenderConfig}
          data={page}
          metadata={metadata as unknown as Record<string, unknown>}
        />
        <StorefrontDisclosure
          storefront={storefront}
          showProfile={!page.content.some((b) => b.type === 'PartnerProfile')}
        />
      </div>
    </StorefrontShell>
  );
}
