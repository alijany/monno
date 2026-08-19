'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { IconPlane } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

/**
 * Tour photography, hotlinked from the agency's own site — so it is often
 * missing and sometimes blocked. The fallback is designed rather than
 * defaulted: a broken-image icon on a public listing reads as "this platform
 * is half-built", which is exactly the impression the page exists to fix.
 *
 * The placeholder's hue is derived from the destination, so a grid of
 * image-less tours still looks varied and intentional.
 */
export function TourImage({
  src,
  destination,
  toneKey,
  alt,
  className,
  iconClassName,
}: {
  src?: string;
  /** Localized destination label — used for `alt` text only. */
  destination?: string;
  /**
   * Locale-independent key the placeholder hue is derived from. Must NOT be
   * the localized label: "Istanbul" and "استانبول" hash differently, which
   * would repaint the same tour when the language changes. Callers pass the
   * resolved place's canonical name, falling back to the raw source text.
   */
  toneKey?: string;
  alt?: string;
  className?: string;
  iconClassName?: string;
}) {
  const t = useTranslations('tours.card');
  const [failed, setFailed] = useState(false);

  // A new tour (different src) deserves a fresh attempt at loading.
  useEffect(() => setFailed(false), [src]);

  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt ?? destination ?? t('tour')}
        loading="lazy"
        onError={() => setFailed(true)}
        className={cn('h-full w-full object-cover', className)}
      />
    );
  }

  return (
    <div
      className={cn(
        'relative flex h-full w-full items-center justify-center overflow-hidden',
        placeholderTone(toneKey ?? destination),
        className,
      )}
    >
      <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(circle_at_20%_20%,white_1px,transparent_1px)] [background-size:14px_14px]" />
      <IconPlane
        className={cn(
          'relative size-10 -rotate-45 text-white/70 drop-shadow',
          iconClassName,
        )}
        stroke={1.25}
      />
    </div>
  );
}

const PLACEHOLDER_TONES = [
  'bg-gradient-to-br from-sky-500 to-indigo-600',
  'bg-gradient-to-br from-rose-400 to-orange-500',
  'bg-gradient-to-br from-emerald-500 to-teal-600',
  'bg-gradient-to-br from-violet-500 to-fuchsia-600',
  'bg-gradient-to-br from-amber-400 to-rose-500',
  'bg-gradient-to-br from-cyan-500 to-blue-600',
];

/**
 * Stable per place, so the same city always looks the same — including across
 * locales, which is why callers pass a locale-independent key.
 */
function placeholderTone(key?: string): string {
  if (!key) return PLACEHOLDER_TONES[0];
  let hash = 0;
  for (const char of key) {
    hash = (hash * 31 + char.charCodeAt(0)) % 100_000;
  }
  return PLACEHOLDER_TONES[hash % PLACEHOLDER_TONES.length];
}
