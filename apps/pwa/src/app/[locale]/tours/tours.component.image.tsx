'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { IconPlane } from '@tabler/icons-react';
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
  alt,
  className,
  iconClassName,
}: {
  src?: string;
  destination?: string;
  alt?: string;
  className?: string;
  iconClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  // A new tour (different src) deserves a fresh attempt at loading.
  useEffect(() => setFailed(false), [src]);

  if (src && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt ?? destination ?? 'تور'}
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
        placeholderTone(destination),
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

/** Stable per destination, so the same city always looks the same. */
function placeholderTone(destination?: string): string {
  if (!destination) return PLACEHOLDER_TONES[0];
  let hash = 0;
  for (const char of destination) {
    hash = (hash * 31 + char.charCodeAt(0)) % 100_000;
  }
  return PLACEHOLDER_TONES[hash % PLACEHOLDER_TONES.length];
}
