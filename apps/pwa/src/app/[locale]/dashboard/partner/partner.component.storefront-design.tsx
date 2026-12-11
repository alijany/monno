'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import {
  deriveTheme,
  STOREFRONT_PRESET_IDS,
  STOREFRONT_THEMES,
  StorefrontTheme,
  themeColors,
  ThemeValues,
} from '@/libs/storefront/storefront.theme';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconCheck,
  IconLayoutDashboard,
  IconPencil,
  IconPhoto,
  IconPlus,
  IconTrash,
  IconUpload,
} from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import type { StorefrontPageRoot } from '../../s/storefront.types';
import { BrandColorInput } from './partner.component.brand-color';
import {
  changeStorefrontPage,
  StorefrontPageChange,
  useMyStorefrontPage,
} from './partner.api';
import {
  MyStorefrontPage,
  STOREFRONT_HERO_IMAGE_MAX_BYTES,
  STOREFRONT_LOGO_MAX_BYTES,
  STOREFRONT_LOGO_TYPES,
  STOREFRONT_TEMPLATE_BLOCKS,
  StorefrontTemplateId,
} from './partner.types';

const TEMPLATE_IDS = Object.keys(
  STOREFRONT_TEMPLATE_BLOCKS,
) as StorefrontTemplateId[];

/** The template a page still matches block for block, if any. */
function currentTemplate(state: MyStorefrontPage): StorefrontTemplateId | null {
  const types = editedPage(state).content.map((block) => block.type).join();
  return (
    TEMPLATE_IDS.find((id) => STOREFRONT_TEMPLATE_BLOCKS[id].join() === types) ??
    null
  );
}

/**
 * What these settings edit: the editor's draft while one exists (brief 031),
 * otherwise the live page. The API makes the same choice.
 */
function editedPage(state: MyStorefrontPage) {
  return state.draftData ?? state.page;
}

/** The block the cover photo setting edits: the page's first Hero. */
function firstHero(state: MyStorefrontPage) {
  for (const block of editedPage(state).content) {
    if (block.type === 'Hero') return block.props;
  }
  return null;
}

/** The public URL of a stored hero photo key, when the page state knows it. */
function heroImageUrl(state: MyStorefrontPage): string | null {
  const key = firstHero(state)?.imageAssetKey;
  return (key && state.imageUrls?.[key]) || null;
}

/**
 * Storefront design for an approved partner (E10-6): the way into the page
 * editor, and the starting template, theme preset and logo — the second
 * section of the storefront page. Each change publishes at once, or joins the
 * draft while one exists — the section says which — and the answer becomes
 * the cached state.
 */
export function StorefrontDesign() {
  const t = useTranslations('partner.design');
  const locale = useLocale();
  const { data, error, isLoading, refresh, mutate } =
    useMyStorefrontPage(locale);
  const errorMessage = useApiErrorMessage();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<StorefrontTemplateId | null>(
    null,
  );

  const apply = async (change: StorefrontPageChange, failure: string) => {
    setBusy(true);
    try {
      const next = await changeStorefrontPage(locale, change);
      await mutate(next, { revalidate: false });
      toast.success(next.draftData ? t('draftSaved') : t('published'));
    } catch (caught) {
      toast.error(errorMessage(caught, failure));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Root props travel together (`PATCH theme` replaces them all), so a change
   * to one sends the others as they are.
   */
  const saveRoot = (
    state: MyStorefrontPage,
    change: Partial<StorefrontPageRoot>,
    failure: string,
  ) => {
    const root = { ...editedPage(state).root.props, ...change };
    void apply(
      {
        action: 'theme',
        theme: root.theme,
        logoAssetKey: root.logoAssetKey,
        brandColor: root.brandColor,
      },
      failure,
    );
  };

  const pickTemplate = (id: StorefrontTemplateId) => {
    // Replacing a saved page loses its content; the default page is nothing
    // the partner made, so it needs no confirmation.
    if (data?.saved) setConfirming(id);
    else void apply({ action: 'template', templateId: id }, t('template.failed'));
  };

  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    if (!STOREFRONT_LOGO_TYPES.includes(file.type)) {
      toast.error(t('logo.badType'));
      return;
    }
    if (file.size > STOREFRONT_LOGO_MAX_BYTES) {
      toast.error(t('logo.tooLarge', { size: 1 }));
      return;
    }
    void apply({ action: 'logo', file }, t('logo.failed'));
  };

  const pickCover = (blockId: string, file: File | undefined) => {
    if (!file) return;
    if (!STOREFRONT_LOGO_TYPES.includes(file.type)) {
      toast.error(t('cover.badType'));
      return;
    }
    if (file.size > STOREFRONT_HERO_IMAGE_MAX_BYTES) {
      toast.error(t('cover.tooLarge', { size: 3 }));
      return;
    }
    void apply({ action: 'heroImage', blockId, file }, t('cover.failed'));
  };

  return (
    <section aria-labelledby="storefront-design-title" className="flex flex-col gap-3">
      <div className="px-1">
        <h2 id="storefront-design-title" className="text-base font-bold text-slate-900">
          {t('title')}
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
      </div>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        onRetry={refresh}
        className="flex flex-col gap-3"
      >
        {data && (
          <>
            {data.draftData && <DraftNotice />}
            <div className="divide-y divide-line rounded-2xl border border-line bg-white">
              <EditorRow />
              <ThemeRow
                theme={editedPage(data).root.props.theme}
                brandColor={editedPage(data).root.props.brandColor}
                busy={busy}
                onPick={(theme, brandColor) =>
                  saveRoot(
                    data,
                    brandColor ? { theme, brandColor } : { theme },
                    t('theme.failed'),
                  )
                }
              />
              <LogoRow
                logoUrl={data.draftData ? data.draftLogoUrl : data.logoUrl}
                busy={busy}
                onPick={pickLogo}
                onRemove={() =>
                  saveRoot(data, { logoAssetKey: undefined }, t('logo.failed'))
                }
              />
              <CoverRow
                heroId={firstHero(data)?.id ?? null}
                imageUrl={heroImageUrl(data)}
                busy={busy}
                onPick={pickCover}
                onRemove={(blockId) =>
                  void apply(
                    { action: 'removeHeroImage', blockId },
                    t('cover.failed'),
                  )
                }
              />
              <TemplateRow
                current={currentTemplate(data)}
                theme={editedPage(data).root.props.theme}
                brandColor={editedPage(data).root.props.brandColor}
                logoUrl={data.draftData ? data.draftLogoUrl : data.logoUrl}
                heroImageUrl={heroImageUrl(data)}
                busy={busy}
                onPick={pickTemplate}
              />
            </div>
          </>
        )}
      </DataView>

      <ConfirmModal
        isOpen={confirming !== null}
        onClose={() => setConfirming(null)}
        onConfirm={() => {
          const id = confirming;
          setConfirming(null);
          if (id) void apply({ action: 'template', templateId: id }, t('template.failed'));
        }}
        title={t('template.confirmTitle')}
        message={t('template.confirmMessage')}
        confirmButtonText={t('template.confirm')}
      />
    </section>
  );
}

const EDITOR_HREF = '/dashboard/partner/storefront/edit';

/**
 * Shown only while an editor draft exists: changes here join it rather than
 * going live, which the partner needs to know before picking anything.
 */
function DraftNotice() {
  const t = useTranslations('partner.design');

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex gap-2">
        <IconPencil className="mt-1 size-4 shrink-0" aria-hidden />
        {t('draftNotice')}
      </p>
      <Link
        href={EDITOR_HREF}
        className="flex min-h-11 shrink-0 items-center self-start rounded-lg px-1 font-semibold text-amber-900 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:self-auto"
      >
        {t('continueEditing')}
      </Link>
    </div>
  );
}

function Row({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 p-4 lg:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-slate-900">{title}</h3>
          {hint && <p className="mt-0.5 text-sm leading-6 text-slate-600">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function EditorRow() {
  const t = useTranslations('partner.design');

  return (
    <Row
      title={t('editTitle')}
      hint={t('editHint')}
      action={
        <Link
          href={EDITOR_HREF}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-[13px] font-semibold text-primary-ink transition-colors duration-200 hover:bg-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <IconLayoutDashboard className="size-4" aria-hidden />
          {t('edit')}
        </Link>
      }
    />
  );
}

const optionClass = (selected: boolean) =>
  cn(
    'rounded-xl border text-start transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60',
    selected
      ? 'border-primary bg-primary-50 ring-1 ring-primary'
      : 'border-line hover:border-slate-300',
  );

function ThemeRow({
  theme,
  brandColor,
  busy,
  onPick,
}: {
  theme: StorefrontTheme;
  brandColor: string | undefined;
  busy: boolean;
  onPick: (theme: StorefrontTheme, brandColor?: string) => void;
}) {
  const t = useTranslations('partner.design.theme');
  // The brand panel opens with the custom theme on, or when asked for.
  const [panelOpen, setPanelOpen] = useState(false);
  const custom = theme === 'custom';

  return (
    <Row title={t('title')} hint={t('hint')}>
      <div
        role="radiogroup"
        aria-label={t('title')}
        className="grid grid-cols-4 gap-2 sm:grid-cols-5 sm:gap-3"
      >
        {STOREFRONT_PRESET_IDS.map((id) => {
          const selected = theme === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={busy}
              onClick={() => {
                setPanelOpen(false);
                if (!selected) onPick(id);
              }}
              className={cn(optionClass(selected), 'flex min-w-0 flex-col gap-1.5 p-1.5')}
            >
              <ThemeSwatch values={STOREFRONT_THEMES[id]} selected={selected} />
              <span className="line-clamp-2 break-words px-0.5 text-center text-[11px] font-semibold leading-4 text-slate-800 sm:text-xs">
                {t(id)}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={custom}
          disabled={busy}
          onClick={() => setPanelOpen(true)}
          // Two cells on a phone: it fills the last row and reads as different.
          className={cn(
            optionClass(custom),
            'col-span-2 flex min-w-0 flex-col gap-1.5 p-1.5 sm:col-span-1',
          )}
        >
          {brandColor ? (
            <ThemeSwatch values={deriveTheme(brandColor)} selected={custom} />
          ) : (
            <span
              aria-hidden
              className="flex h-14 items-center justify-center rounded-lg ring-1 ring-inset ring-black/5"
              style={{
                background:
                  'conic-gradient(from 90deg, #f59e0b, #10b981, #0ea5e9, #6366f1, #a855f7, #f59e0b)',
              }}
            >
              <span className="flex size-6 items-center justify-center rounded-full bg-white/90 text-slate-700">
                <IconPlus className="size-4" stroke={2.5} />
              </span>
            </span>
          )}
          <span className="line-clamp-2 break-words px-0.5 text-center text-[11px] font-semibold leading-4 text-slate-800 sm:text-xs">
            {t('custom')}
          </span>
        </button>
      </div>
      {(custom || panelOpen) && (
        <BrandColorPanel
          key={brandColor ?? 'new'}
          initial={brandColor}
          active={custom}
          busy={busy}
          onApply={(color) => onPick('custom', color)}
        />
      )}
    </Row>
  );
}

/** A theme's hero band with its heading color, over its accent and ink. */
function ThemeSwatch({ values, selected }: { values: ThemeValues; selected: boolean }) {
  return (
    <span
      aria-hidden
      className="relative flex h-14 flex-col overflow-hidden rounded-lg ring-1 ring-inset ring-black/5"
    >
      <span
        className="flex flex-1 items-center px-1.5 text-sm font-black leading-none"
        style={{ background: values.hero, color: values.heroInk }}
      >
        Aa
      </span>
      <span className="flex h-4 items-center gap-1 bg-white px-1.5">
        <span className="h-1.5 w-4 rounded-full" style={{ background: values.accent }} />
        <span className="h-1.5 w-2 rounded-full" style={{ background: values.ink }} />
      </span>
      {selected && (
        <span className="absolute end-1 top-1 flex size-4 items-center justify-center rounded-full bg-primary text-primary-ink">
          <IconCheck className="size-3" stroke={3} />
        </span>
      )}
    </span>
  );
}

/**
 * A partner's own brand color: picked or typed, previewed as the storefront
 * would draw it, and applied only on request, so dragging through the picker
 * does not publish every shade on the way.
 */
function BrandColorPanel({
  initial,
  active,
  busy,
  onApply,
}: {
  initial: string | undefined;
  /** Whether the custom theme is the one in use. */
  active: boolean;
  busy: boolean;
  onApply: (color: string) => void;
}) {
  const t = useTranslations('partner.design.brand');
  const [color, setColor] = useState<string | undefined>(initial);
  const values = color ? deriveTheme(color) : null;
  const unchanged = active && color === initial;

  return (
    <div
      className="flex flex-col gap-3 rounded-xl border border-line bg-slate-50 p-3 sm:flex-row sm:items-start sm:gap-4"
    >
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-semibold text-slate-800">{t('label')}</span>
        <BrandColorInput value={color} onChange={setColor} disabled={busy} />
      </div>
      {values && (
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span
            aria-hidden
            className="flex flex-col items-center gap-0.5 rounded-lg px-3 py-3 text-center"
            style={{ background: values.hero }}
          >
            <span className="text-sm font-black" style={{ color: values.heroInk }}>
              {t('sampleTitle')}
            </span>
            <span className="text-xs" style={{ color: values.heroMuted }}>
              {t('sampleSubtitle')}
            </span>
          </span>
          <span className="flex items-center gap-2 text-xs" aria-hidden>
            <span className="font-bold" style={{ color: values.ink }}>
              {t('sampleHeading')}
            </span>
            <span className="font-semibold underline" style={{ color: values.accent }}>
              {t('sampleLink')}
            </span>
          </span>
          <p className="text-xs leading-5 text-slate-600">{t('note')}</p>
        </div>
      )}
      <Button
        className="min-h-11 shrink-0 self-start"
        disabled={busy || !color || unchanged}
        onClick={() => color && onApply(color)}
      >
        {active ? t('update') : t('apply')}
      </Button>
    </div>
  );
}

function LogoRow({
  logoUrl,
  busy,
  onPick,
  onRemove,
}: {
  logoUrl: string | null;
  busy: boolean;
  onPick: (file: File | undefined) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('partner.design.logo');

  return (
    <Row title={t('title')} hint={t('hint', { size: 1 })}>
      <div className="flex items-center gap-3">
        <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-line bg-slate-50 p-1.5">
          {logoUrl ? (
            // A stored object on Monno's asset host, like tour photos.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={t('alt')} className="max-h-full max-w-full object-contain" />
          ) : (
            <IconPhoto className="size-6 text-slate-300" aria-hidden />
          )}
        </div>
        <label
          className={cn(
            'flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-4 text-[13px] font-semibold text-slate-700 transition-colors duration-200 hover:border-slate-300 focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2',
            busy && 'pointer-events-none opacity-60',
          )}
        >
          <input
            type="file"
            accept={STOREFRONT_LOGO_TYPES.join(',')}
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              onPick(event.target.files?.[0]);
              // Let the same file be picked again after a failure.
              event.target.value = '';
            }}
          />
          <IconUpload className="size-4" aria-hidden />
          {logoUrl ? t('replace') : t('upload')}
        </label>
        {logoUrl && (
          <Button
            variant="ghost"
            className="min-h-11 min-w-11 px-0 text-red-700"
            disabled={busy}
            onClick={onRemove}
            aria-label={t('remove')}
            title={t('remove')}
          >
            <IconTrash className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    </Row>
  );
}

function CoverRow({
  heroId,
  imageUrl,
  busy,
  onPick,
  onRemove,
}: {
  /** The first Hero block, or null when the page has none. */
  heroId: string | null;
  imageUrl: string | null;
  busy: boolean;
  onPick: (blockId: string, file: File | undefined) => void;
  onRemove: (blockId: string) => void;
}) {
  const t = useTranslations('partner.design.cover');

  if (!heroId) {
    return <Row title={t('title')} hint={t('noHero')} />;
  }

  return (
    <Row title={t('title')} hint={t('hint', { size: 3 })}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-slate-50">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt={t('alt')} className="size-full object-cover" />
          ) : (
            <IconPhoto className="size-6 text-slate-300" aria-hidden />
          )}
        </div>
        <label
          className={cn(
            'flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white px-4 text-[13px] font-semibold text-slate-700 transition-colors duration-200 hover:border-slate-300 focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2',
            busy && 'pointer-events-none opacity-60',
          )}
        >
          <input
            type="file"
            accept={STOREFRONT_LOGO_TYPES.join(',')}
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              onPick(heroId, event.target.files?.[0]);
              // Let the same file be picked again after a failure.
              event.target.value = '';
            }}
          />
          <IconUpload className="size-4" aria-hidden />
          {imageUrl ? t('replace') : t('upload')}
        </label>
        {imageUrl && (
          <Button
            variant="ghost"
            className="min-h-11 min-w-11 px-0 text-red-700"
            disabled={busy}
            onClick={() => onRemove(heroId)}
            aria-label={t('remove')}
            title={t('remove')}
          >
            <IconTrash className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    </Row>
  );
}

function TemplateRow({
  current,
  theme,
  brandColor,
  logoUrl,
  heroImageUrl,
  busy,
  onPick,
}: {
  current: StorefrontTemplateId | null;
  theme: StorefrontTheme;
  brandColor: string | undefined;
  logoUrl: string | null;
  heroImageUrl: string | null;
  busy: boolean;
  onPick: (id: StorefrontTemplateId) => void;
}) {
  const t = useTranslations('partner.design.template');

  return (
    <Row title={t('title')} hint={t('hint')}>
      <div role="radiogroup" aria-label={t('title')} className="grid grid-cols-2 gap-2 sm:gap-3">
        {TEMPLATE_IDS.map((id) => {
          const selected = current === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-describedby={`template-${id}-description`}
              disabled={busy}
              onClick={() => !selected && onPick(id)}
              className={cn(optionClass(selected), 'flex min-w-0 flex-col gap-2 p-2')}
            >
              <TemplatePreview
                blocks={STOREFRONT_TEMPLATE_BLOCKS[id]}
                colors={themeColors(theme, brandColor)}
                logoUrl={logoUrl}
                heroImageUrl={heroImageUrl}
              />
              <span className="flex items-center justify-between gap-1 px-0.5 text-[13px] font-semibold text-slate-800">
                {t(`${id}.name`)}
                {selected && (
                  <IconCheck className="size-4 shrink-0 text-primary-700" aria-hidden />
                )}
              </span>
              <span
                id={`template-${id}-description`}
                className="px-0.5 text-xs leading-5 text-slate-600"
              >
                {t(`${id}.description`)}
              </span>
            </button>
          );
        })}
      </div>
    </Row>
  );
}

/**
 * A miniature of the storefront home a template builds, painted in the
 * partner's current theme, logo and cover photo (which a template switch
 * keeps), so they choose a layout by how their own page would look rather
 * than by a description.
 */
function TemplatePreview({
  blocks,
  colors,
  logoUrl,
  heroImageUrl,
}: {
  blocks: string[];
  colors: ThemeValues;
  logoUrl: string | null;
  heroImageUrl: string | null;
}) {
  return (
    <span
      aria-hidden
      className="pointer-events-none relative block h-40 overflow-hidden rounded-lg bg-canvas ring-1 ring-inset ring-black/5"
    >
      <span className="flex items-center gap-1.5 border-b border-line bg-white px-2 py-1.5">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="h-3.5 max-w-12 object-contain" />
        ) : (
          <span className="size-3.5 rounded-full" style={{ background: colors.accent }} />
        )}
        <span className="h-1.5 w-10 rounded-full bg-slate-200" />
      </span>
      <span className="flex flex-col gap-2 p-2">
        {blocks.map((block) => (
          <BlockPreview
            key={block}
            type={block}
            colors={colors}
            heroImageUrl={heroImageUrl}
          />
        ))}
      </span>
      {/* The page goes on below the frame. */}
      <span className="absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-canvas" />
    </span>
  );
}

function BlockPreview({
  type,
  colors,
  heroImageUrl,
}: {
  type: string;
  colors: ThemeValues;
  heroImageUrl: string | null;
}) {
  switch (type) {
    case 'Hero':
      if (heroImageUrl) {
        return (
          <span
            className="relative flex h-12 shrink-0 flex-col items-center justify-end gap-1 overflow-hidden rounded-md bg-cover bg-center px-2 pb-2"
            style={{ backgroundImage: `url(${JSON.stringify(heroImageUrl)})` }}
          >
            <span className="absolute inset-0 bg-black/55" />
            <span className="relative h-2 w-3/5 rounded-full bg-white" />
            <span className="relative h-1 w-4/5 rounded-full bg-white/80" />
          </span>
        );
      }
      return (
        <span
          className="flex shrink-0 flex-col items-center gap-1 rounded-md px-2 py-3"
          style={{ background: colors.hero }}
        >
          <span className="h-2 w-3/5 rounded-full" style={{ background: colors.heroInk }} />
          <span
            className="h-1 w-4/5 rounded-full opacity-80"
            style={{ background: colors.heroMuted }}
          />
        </span>
      );
    case 'PartnerProfile':
      return (
        <span
          className="flex shrink-0 items-center gap-1.5 rounded-md p-2"
          style={{ background: colors.tint }}
        >
          <span className="size-6 shrink-0 rounded-full" style={{ background: colors.accent }} />
          <span className="flex flex-1 flex-col gap-1">
            <span className="h-1.5 w-3/5 rounded-full" style={{ background: colors.ink }} />
            <span className="h-1 w-4/5 rounded-full bg-slate-300" />
          </span>
        </span>
      );
    case 'RichText':
      return (
        <span className="flex shrink-0 flex-col gap-1 px-0.5">
          <span className="h-1 w-full rounded-full bg-slate-300" />
          <span className="h-1 w-full rounded-full bg-slate-300" />
          <span className="h-1 w-2/3 rounded-full bg-slate-300" />
        </span>
      );
    case 'TourGrid':
      return (
        <span className="flex shrink-0 flex-col gap-1.5">
          <span className="h-1.5 w-2/5 rounded-full" style={{ background: colors.ink }} />
          <span className="grid grid-cols-2 gap-1.5">
            {[0, 1].map((card) => (
              <span
                key={card}
                className="flex flex-col overflow-hidden rounded-md bg-white ring-1 ring-black/5"
              >
                <span className="h-7 bg-slate-200" />
                <span className="flex flex-col gap-1 p-1">
                  <span className="h-1 w-4/5 rounded-full bg-slate-400" />
                  <span className="h-1 w-1/2 rounded-full" style={{ background: colors.accent }} />
                </span>
              </span>
            ))}
          </span>
        </span>
      );
    case 'Faq':
      return (
        <span
          className="flex shrink-0 flex-col gap-1 rounded-md p-2"
          style={{ background: colors.tint }}
        >
          <span className="h-1 w-3/4 rounded-full" style={{ background: colors.ink }} />
          <span className="h-1 w-2/3 rounded-full" style={{ background: colors.ink }} />
        </span>
      );
    default:
      return null;
  }
}
