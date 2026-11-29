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

export function HeroBlock({
  title,
  subtitle,
  heading,
}: StorefrontBlockProps['Hero'] & { heading: HeadingLevel }) {
  const Heading = heading;
  return (
    <section className="rounded-2xl bg-storefront-hero px-5 py-8 sm:px-10 sm:py-12">
      {/* `bdi`: a Latin title keeps its own order inside an RTL page. */}
      <Heading className="max-w-3xl text-[2rem] font-black leading-[1.2] tracking-[-0.035em] text-storefront-hero-ink sm:text-[2.5rem]">
        <bdi>{title}</bdi>
      </Heading>
      {subtitle && (
        <p className="mt-3 max-w-2xl whitespace-pre-line text-sm leading-6 text-storefront-hero-muted sm:text-base sm:leading-7">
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
    <section className="rounded-2xl bg-storefront-tint p-5 sm:p-8">
      <Heading className="text-[2rem] font-black leading-[1.2] tracking-[-0.035em] text-storefront-ink sm:text-[2.5rem]">
        <bdi>{displayName}</bdi>
      </Heading>
      {bio && (
        <p className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-6 text-slate-700">
          <bdi>{bio}</bdi>
        </p>
      )}
      {channels.length > 0 && (
        <ul aria-label={channelsAria} className="mt-4 flex flex-wrap gap-2">
          {channels.map((channel) => (
            <li key={channel.url}>
              <a
                href={channel.url}
                rel="nofollow noopener noreferrer"
                className="flex min-h-11 items-center rounded-lg border border-line bg-white px-3 text-[13px] font-semibold text-storefront-accent transition-colors duration-200 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {channelLabel(channelKey(channel.type))}
              </a>
            </li>
          ))}
        </ul>
      )}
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
          className="text-xl font-black tracking-[-0.02em] text-storefront-ink sm:text-[1.75rem]"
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
        className="text-xl font-black tracking-[-0.02em] text-storefront-ink sm:text-[1.75rem]"
      >
        {title}
      </h2>
      <div className="divide-y divide-line rounded-2xl border border-line bg-white">
        {items.map((item, index) => (
          <details key={index} className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-5 [&::-webkit-details-marker]:hidden">
              <bdi>{item.question}</bdi>
              <span
                aria-hidden
                className="shrink-0 text-lg leading-none text-storefront-accent transition-transform duration-200 group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="whitespace-pre-line px-4 pb-4 text-sm leading-6 text-slate-700 sm:px-5">
              <bdi>{item.answer}</bdi>
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
