import {
  IconBrandInstagram,
  IconBrandTelegram,
  IconBrandYoutube,
  IconLink,
  IconPlus,
  IconWorld,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { StorefrontRichText } from './storefront.component.rich-text';
import type { RichTextNode, StorefrontBlockProps } from './storefront.types';

/**
 * The markup of the storefront's page blocks (E10-6), shared by the server
 * render config (`storefront.page.config.tsx`) and the editor's client config
 * (brief 031), so the editor previews exactly what visitors see. Neither a
 * server nor a client module: translated strings arrive as props, and each
 * caller reads them its own way.
 *
 * Every value is a React text child; nothing here parses or injects HTML.
 */

export type HeadingLevel = 'h1' | 'h2';

const SECTION_HEADING =
  'text-[1.375rem] font-extrabold tracking-[-0.02em] text-storefront-ink sm:text-2xl';

/** The partner's initial on their theme color; there is no photo in the data. */
export function PartnerAvatar({
  displayName,
  large,
}: {
  displayName: string;
  large?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full bg-storefront-accent font-black text-white ${
        large ? 'size-16 text-2xl' : 'size-11 text-lg'
      }`}
    >
      {[...displayName.trim()][0] ?? ''}
    </span>
  );
}

/** Who the storefront belongs to, in the header of every page of it. */
export function PartnerIdentity({
  displayName,
  logoUrl,
  byline,
}: {
  displayName: string;
  logoUrl: string | null | undefined;
  byline: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      {!logoUrl && <PartnerAvatar displayName={displayName} />}
      <span className="min-w-0">
        {logoUrl ? (
          // A partner upload on monno's own asset host, like tour photos
          // (`tours.component.image.tsx`).
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt={displayName}
            className="block h-9 w-auto max-w-[10rem] object-contain ltr:object-left rtl:object-right"
          />
        ) : (
          <span className="block truncate text-base font-extrabold text-storefront-ink">
            <bdi>{displayName}</bdi>
          </span>
        )}
        <span className="block text-xs text-slate-600">{byline}</span>
      </span>
    </span>
  );
}

export function HeroBlock({
  title,
  subtitle,
  heading,
  imageUrl,
}: Omit<StorefrontBlockProps['Hero'], 'imageAssetKey'> & {
  heading: HeadingLevel;
  /** The public URL of the block's photo, when it has one. */
  imageUrl?: string | null;
}) {
  const Heading = heading;
  if (imageUrl) {
    return (
      <section className="relative isolate flex min-h-64 flex-col items-center justify-end overflow-hidden rounded-3xl px-5 py-8 text-center sm:min-h-80 sm:px-10 sm:py-11">
        {/* Decorative: the title over it says what the page is. A stored
            object on monno's asset host, like the logo. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt=""
          fetchPriority="high"
          className="absolute inset-0 -z-10 size-full object-cover"
        />
        {/* The scrim keeps white text at 4.5:1 or more on any photo, even a
            pure white one: black at 55% over white is #737373. */}
        <span aria-hidden className="absolute inset-0 -z-10 bg-black/55" />
        <Heading className="mx-auto max-w-3xl text-[1.75rem] font-black leading-tight tracking-[-0.03em] text-white sm:text-[2.25rem]">
          <bdi>{title}</bdi>
        </Heading>
        {subtitle && (
          <p className="mx-auto mt-2 max-w-2xl whitespace-pre-line text-sm leading-6 text-white sm:text-base sm:leading-7">
            <bdi>{subtitle}</bdi>
          </p>
        )}
      </section>
    );
  }
  return (
    // Short on purpose: the tours below it are what the visitor came for.
    <section className="rounded-3xl bg-storefront-hero px-5 py-8 text-center sm:px-10 sm:py-11">
      {/* `bdi`: a Latin title keeps its own order inside an RTL page. */}
      <Heading className="mx-auto max-w-3xl text-[1.75rem] font-black leading-tight tracking-[-0.03em] text-storefront-hero-ink sm:text-[2.25rem]">
        <bdi>{title}</bdi>
      </Heading>
      {subtitle && (
        <p className="mx-auto mt-2 max-w-2xl whitespace-pre-line text-sm leading-6 text-storefront-hero-muted sm:text-base sm:leading-7">
          <bdi>{subtitle}</bdi>
        </p>
      )}
    </section>
  );
}

const CHANNEL_KEYS = ['website', 'instagram', 'telegram', 'youtube', 'other'] as const;
export type ChannelKey = (typeof CHANNEL_KEYS)[number];

export function channelKey(type: string): ChannelKey {
  return (CHANNEL_KEYS as readonly string[]).includes(type)
    ? (type as ChannelKey)
    : 'other';
}

const CHANNEL_ICONS: Record<ChannelKey, typeof IconLink> = {
  website: IconWorld,
  instagram: IconBrandInstagram,
  telegram: IconBrandTelegram,
  youtube: IconBrandYoutube,
  other: IconLink,
};

export function ChannelLinks({
  channels,
  aria,
  label,
}: {
  channels: { type: string; url: string }[];
  aria: string;
  label: (key: ChannelKey) => string;
}) {
  if (!channels.length) return null;
  return (
    <ul aria-label={aria} className="flex flex-wrap gap-2">
      {channels.map((channel) => {
        const key = channelKey(channel.type);
        const Icon = CHANNEL_ICONS[key];
        return (
          <li key={channel.url}>
            <a
              href={channel.url}
              rel="nofollow noopener noreferrer"
              className="flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-bold text-storefront-accent ring-1 ring-line transition-shadow duration-200 hover:ring-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <Icon size={18} stroke={1.8} aria-hidden />
              {label(key)}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export function ProfileBlock({
  displayName,
  bio,
  channels,
  heading,
  channelsAria,
  channelLabel,
}: {
  displayName: string;
  bio?: string | null;
  channels: { type: string; url: string }[];
  heading: HeadingLevel;
  channelsAria: string;
  channelLabel: (key: ChannelKey) => string;
}) {
  const Heading = heading;
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-storefront-tint p-6 sm:flex-row sm:gap-6 sm:p-8">
      <PartnerAvatar displayName={displayName} large />
      <div className="min-w-0">
        <Heading className="text-[1.75rem] font-black leading-tight tracking-[-0.03em] text-storefront-ink sm:text-[2.25rem]">
          <bdi>{displayName}</bdi>
        </Heading>
        {bio && (
          <p className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-6 text-slate-700 sm:text-base sm:leading-7">
            <bdi>{bio}</bdi>
          </p>
        )}
        {/* Spaced on its own, so it clears the name when there is no bio. */}
        <div className="mt-4 empty:hidden">
          <ChannelLinks
            channels={channels}
            aria={channelsAria}
            label={channelLabel}
          />
        </div>
      </div>
    </section>
  );
}

/** The grid's frame; the tours themselves are the caller's. */
export function TourGridBlock({
  id,
  heading,
  children,
}: {
  id: string;
  heading: string;
  children: ReactNode;
}) {
  const headingId = `storefront-tours-${id}`;
  return (
    <section
      aria-labelledby={heading ? headingId : undefined}
      className="flex flex-col gap-4"
    >
      {heading && (
        <h2
          id={headingId}
          className={SECTION_HEADING}
        >
          <bdi>{heading}</bdi>
        </h2>
      )}
      {children}
    </section>
  );
}

export function RichTextBlock({ doc }: { doc: RichTextNode }) {
  return (
    <section className="max-w-3xl">
      <StorefrontRichText doc={doc} />
    </section>
  );
}

export function FaqBlock({
  id,
  items,
  title,
}: StorefrontBlockProps['Faq'] & { id: string; title: string }) {
  const headingId = `storefront-faq-${id}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2
        id={headingId}
        className={SECTION_HEADING}
      >
        {title}
      </h2>
      <div className="divide-y divide-line rounded-3xl border border-line bg-white px-5 sm:px-6">
        {items.map((item, index) => (
          <details key={index} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl py-3 text-[15px] font-bold text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
              <bdi>{item.question}</bdi>
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-storefront-tint text-storefront-accent transition-transform duration-200 group-open:rotate-45"
              >
                <IconPlus size={16} stroke={2.4} />
              </span>
            </summary>
            <p className="max-w-3xl whitespace-pre-line pb-5 text-sm leading-6 text-slate-700">
              <bdi>{item.answer}</bdi>
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
