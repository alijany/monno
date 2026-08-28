import { RootLayout } from '@/components/layout/layout.component.root';
import { Link } from '@/i18n/i18n.navigation';
import { Button } from '@/ui/atoms';
import { IconMapOff } from '@tabler/icons-react';
import { getTranslations } from 'next-intl/server';

/**
 * What a removed, departed or never-existing tour URL renders — under a real
 * `404`, which is the part that matters.
 *
 * Google's guidance for a page whose content is gone with no replacement is a
 * genuine 404, not a redirect to the homepage or to a "similar" tour: there is
 * no verified equivalent for this departure, and sending a traveler to a
 * different one would be a soft 404 for a crawler and a bait-and-switch for a
 * person. So the page is honest about what happened and links to the tours
 * that do exist.
 *
 * This is the same explanation the client page used to render under a `200`;
 * it moved here so the status and the message finally agree.
 *
 * ⚠️ Measured on Next.js 16.3: a segment-level `not-found.tsx` reaches the
 * browser in the RSC payload rather than in the initial HTML, so this markup
 * hydrates in rather than arriving pre-rendered. Verified to be the framework's
 * behaviour and not this component's — a bare `<h1>` with no data, no
 * translations and no layout behaves identically, and calling `notFound()` from
 * `generateMetadata` before the render does not change it. What search engines
 * read is correct regardless: the response is a real `404` carrying Next's
 * `<meta name="robots" content="noindex">`. Re-check this if the recovery copy
 * ever needs to be crawlable.
 */
export default async function TourNotFound() {
  const t = await getTranslations('tours.detail');

  return (
    <RootLayout>
      <div className="container mx-auto max-w-2xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col items-center rounded-2xl border border-line bg-white p-8 text-center sm:p-10">
          <span className="flex size-12 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
            <IconMapOff className="size-6" stroke={1.5} />
          </span>
          <h1 className="mt-4 text-lg font-bold text-brand-ink">
            {t('unavailableTitle')}
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-500">
            {t('unavailableDescription')}
          </p>
          <Link href="/" className="mt-6">
            <Button variant="primary" size="lg">
              {t('viewActiveTours')}
            </Button>
          </Link>
        </div>
      </div>
    </RootLayout>
  );
}
