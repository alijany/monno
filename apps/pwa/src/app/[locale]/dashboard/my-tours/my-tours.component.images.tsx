'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { IconPhoto, IconPhotoOff, IconPlus, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  TOUR_IMAGE_MAX_BYTES,
  TOUR_IMAGE_MAX_COUNT,
  TOUR_IMAGE_TYPES,
} from './my-tours.types';

/**
 * A tour photo, or a quiet gap where one would be.
 *
 * Deliberately *not* the public listing's `TourImage`: that component's whole
 * point is a designed gradient placeholder, because a broken image on a public
 * page reads as "this platform is half-built". In the panel the opposite is
 * true — a decorative placeholder on a tour with no photo would look like a
 * photo, and the agency needs to see at a glance which tours are still bare.
 */
export function TourThumb({
  src,
  alt,
  className,
}: {
  src?: string;
  alt?: string;
  className?: string;
}) {
  const t = useTranslations('dashboard.myTours.form.images');
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center bg-slate-100 text-slate-300',
          className,
        )}
      >
        <IconPhotoOff className="size-5" />
      </div>
    );
  }

  return (
    // A stored object or the agency's own site — both outside next/image's
    // configured loaders, and neither benefits from optimisation at this size.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt ?? t('alt')}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn('object-cover', className)}
    />
  );
}

/** One picked-but-not-yet-uploaded file and the blob URL previewing it. */
export interface PendingImage {
  file: File;
  previewUrl: string;
}

/**
 * The photo strip inside the tour form.
 *
 * Presentational and controlled: the modal owns both lists because the two
 * halves of this screen behave differently on purpose. Editing an existing tour
 * uploads on pick and deletes on click — each is its own act against a row that
 * exists. Creating one has nowhere to upload to yet, so files wait in `pending`
 * until the tour is saved. Folding those into one state would mean either
 * inventing a draft tour or pretending an upload happened.
 */
export function TourImageManager({
  images,
  pending,
  isBusy,
  onPick,
  onRemoveImage,
  onRemovePending,
}: {
  /** Already stored, in gallery order. */
  images: string[];
  pending: PendingImage[];
  isBusy: boolean;
  onPick: (files: FileList | null) => void;
  onRemoveImage: (url: string) => void;
  onRemovePending: (previewUrl: string) => void;
}) {
  const t = useTranslations('dashboard.myTours.form.images');
  const total = images.length + pending.length;
  const isFull = total >= TOUR_IMAGE_MAX_COUNT;

  return (
    <div>
      <label className="mb-2 block font-medium text-slate-700">
        {t('label')}
      </label>

      <div className="flex flex-wrap gap-2">
        {images.map((url, index) => (
          <Tile
            key={url}
            src={url}
            badge={index === 0 ? t('cover') : undefined}
            disabled={isBusy}
            onRemove={() => onRemoveImage(url)}
          />
        ))}

        {pending.map((item) => (
          <Tile
            key={item.previewUrl}
            src={item.previewUrl}
            badge={
              images.length === 0 && pending[0] === item ? t('cover') : undefined
            }
            hint={t('pendingHint')}
            disabled={isBusy}
            onRemove={() => onRemovePending(item.previewUrl)}
          />
        ))}

        {!isFull && (
          <label
            className={cn(
              'flex size-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400 transition hover:border-slate-300 hover:text-slate-500',
              isBusy && 'pointer-events-none opacity-60',
            )}
          >
            <input
              type="file"
              accept={TOUR_IMAGE_TYPES.join(',')}
              multiple
              className="hidden"
              disabled={isBusy}
              onChange={(event) => {
                onPick(event.target.files);
                // Let the same file be picked again after a failure.
                event.target.value = '';
              }}
            />
            {isBusy ? (
              <IconPhoto className="size-6 animate-pulse" />
            ) : (
              <IconPlus className="size-6" />
            )}
            <span className="text-[11px]">
              {isBusy ? t('uploading') : t('add')}
            </span>
          </label>
        )}
      </div>

      <p className="mt-2 text-xs leading-6 text-slate-500">
        {total === 0
          ? t('emptyHint')
          : t('hint', {
              count: TOUR_IMAGE_MAX_COUNT,
              size: TOUR_IMAGE_MAX_BYTES / (1024 * 1024),
            })}
      </p>
    </div>
  );
}

function Tile({
  src,
  badge,
  hint,
  disabled,
  onRemove,
}: {
  src: string;
  badge?: string;
  hint?: string;
  disabled: boolean;
  onRemove: () => void;
}) {
  const removeLabel = useTranslations('dashboard.myTours.form.images')('remove');

  return (
    <div className="group relative size-24 overflow-hidden rounded-2xl border border-slate-200">
      <TourThumb src={src} className="size-full" />

      {badge && (
        <span className="absolute inset-x-0 bottom-0 bg-slate-900/60 py-0.5 text-center text-[10px] text-white">
          {badge}
        </span>
      )}

      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        title={hint ?? removeLabel}
        aria-label={removeLabel}
        className="absolute top-1 left-1 rounded-full bg-slate-900/60 p-1 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100 disabled:opacity-0"
      >
        <IconX className="size-3.5" />
      </button>
    </div>
  );
}
