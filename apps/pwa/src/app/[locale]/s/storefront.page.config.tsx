import type { Locale } from '@/i18n/i18n.config';
import type { Config } from '@puckeditor/core';
import { getTranslations } from 'next-intl/server';
import { getStorefrontTours } from './storefront.api.server';
import {
  FaqBlock,
  HeroBlock,
  ProfileBlock,
  RichTextBlock,
  TourGridBlock,
} from './storefront.component.blocks';
import { StorefrontToursBrowser } from './storefront.component.browser';
import type {
  PublicStorefront,
  StorefrontBlockProps,
  StorefrontBlockType,
} from './storefront.types';

/**
 * The server render config of a storefront page (E10-6), passed to Puck's
 * `Render` from `@puckeditor/core/rsc`. One component per block of the closed
 * v1 set; the keys are typed against `storefront.page.manifest.json`, so a
 * block the API accepts cannot be missing here. Puck skips a type it does not
 * know.
 *
 * Fields are not declared here: `Render` does not read them, and the API —
 * not a field definition — decides what a value may be. The editor's client
 * config (`dashboard/partner/storefront/edit/`) declares fields typed by the
 * same `StorefrontBlockProps`, and draws its previews with the same markup
 * from `storefront.component.blocks.tsx`.
 *
 * Every value is rendered as a React text child. No block parses or injects
 * HTML, and tour facts are never in page data: `TourGrid` reads them live.
 */

/** What every block may read besides its own props. */
export interface StorefrontRenderMetadata {
  storefront: PublicStorefront;
  locale: Locale;
  /**
   * The one block that carries the page's `h1` — the first Hero or
   * PartnerProfile. Without one, the page renders the name as a hidden `h1`.
   */
  headingBlockId: string | null;
}

type BlockRenderProps<Type extends StorefrontBlockType> =
  StorefrontBlockProps[Type] & {
    id: string;
    puck: { metadata: Record<string, unknown> };
  };

function meta(props: { puck: { metadata: Record<string, unknown> } }) {
  return props.puck.metadata as unknown as StorefrontRenderMetadata;
}

// --- blocks -----------------------------------------------------------------
// The markup lives in `storefront.component.blocks.tsx`, shared with the
// editor; these wrappers add what only the server can read.

function Hero(props: BlockRenderProps<'Hero'>) {
  const { storefront, headingBlockId } = meta(props);
  return (
    <HeroBlock
      title={props.title}
      subtitle={props.subtitle}
      imageUrl={
        props.imageAssetKey ? storefront.imageUrls?.[props.imageAssetKey] : null
      }
      heading={headingBlockId === props.id ? 'h1' : 'h2'}
    />
  );
}

async function PartnerProfile(props: BlockRenderProps<'PartnerProfile'>) {
  const { storefront, headingBlockId } = meta(props);
  const t = await getTranslations('storefront.profile');
  return (
    <ProfileBlock
      displayName={storefront.displayName}
      bio={storefront.bio}
      channels={storefront.channels}
      heading={headingBlockId === props.id ? 'h1' : 'h2'}
      channelsAria={t('channelsAria')}
      channelLabel={(key) => t(`channels.${key}`)}
    />
  );
}

/**
 * The partner's selected tours, read when the page renders. Its first page is
 * server-rendered; filters and paging then run in the browser.
 */
async function TourGrid(props: BlockRenderProps<'TourGrid'>) {
  const { storefront, locale } = meta(props);
  const tours = await getStorefrontTours(storefront.slug, locale, props.maxItems);
  // The storefront answered a moment ago; a 404 now means it just closed.
  if (!tours) return null;

  return (
    <TourGridBlock id={props.id} heading={props.heading}>
      <StorefrontToursBrowser
        slug={storefront.slug}
        displayName={storefront.displayName}
        initial={tours}
        pageSize={props.maxItems}
        showFilters={props.showFilters}
      />
    </TourGridBlock>
  );
}

function RichText(props: BlockRenderProps<'RichText'>) {
  return <RichTextBlock doc={props.doc} />;
}

async function Faq(props: BlockRenderProps<'Faq'>) {
  const t = await getTranslations('storefront.faq');
  return <FaqBlock id={props.id} items={props.items} title={t('title')} />;
}

// --- config -----------------------------------------------------------------

type StorefrontComponents = {
  [Type in StorefrontBlockType]: StorefrontBlockProps[Type];
};

export const storefrontRenderConfig: Config<StorefrontComponents> = {
  root: {
    render: ({ children }) => (
      <div className="flex flex-col gap-10 sm:gap-14">{children}</div>
    ),
  },
  components: {
    Hero: { render: (props) => <Hero {...(props as BlockRenderProps<'Hero'>)} /> },
    PartnerProfile: {
      render: (props) => (
        <PartnerProfile {...(props as BlockRenderProps<'PartnerProfile'>)} />
      ),
    },
    TourGrid: {
      render: (props) => (
        <TourGrid {...(props as BlockRenderProps<'TourGrid'>)} />
      ),
    },
    RichText: {
      render: (props) => (
        <RichText {...(props as BlockRenderProps<'RichText'>)} />
      ),
    },
    Faq: { render: (props) => <Faq {...(props as BlockRenderProps<'Faq'>)} /> },
  },
};
