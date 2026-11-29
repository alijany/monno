'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import {
  STOREFRONT_THEME_IDS,
  STOREFRONT_THEMES,
  StorefrontTheme,
} from '@/libs/storefront/storefront.theme';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconExternalLink,
  IconLayoutDashboard,
  IconPencil,
  IconPhoto,
  IconTrash,
} from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import {
  changeStorefrontPage,
  StorefrontPageChange,
  useMyStorefrontPage,
} from './partner.api';
import { storefrontHost } from './partner.component.storefront';
import {
  MyPartner,
  MyStorefrontPage,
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

/**
 * Storefront design for an approved partner (E10-6): the way into the page
 * editor, and the starting template, theme preset and logo. Each change
 * publishes at once, or joins the draft while one exists — the page says
 * which — and the answer becomes the cached state.
 */
export function StorefrontDesign({ partner }: { partner: MyPartner }) {
  const t = useTranslations('partner.design');
  const locale = useLocale();
  const { data, error, isLoading, refresh, mutate } =
    useMyStorefrontPage(locale);
  const errorMessage = useApiErrorMessage();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<StorefrontTemplateId | null>(
    null,
  );
  const host = storefrontHost(partner.slug);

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

  const BackIcon = locale === 'fa' ? IconArrowRight : IconArrowLeft;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:items-start sm:justify-between lg:p-5">
        <div className="min-w-0">
          <Link
            href="/dashboard/partner"
            className="mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg text-[13px] font-medium text-slate-500 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <BackIcon className="size-4" aria-hidden />
            {t('back')}
          </Link>
          <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
            {t('title')}
          </h1>
          <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
        </div>
        {host && (
          <a
            href={`${globalThis.location?.protocol ?? 'https:'}//${host}`}
            target="_blank"
            rel="noopener"
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-white px-4 text-[13px] font-semibold text-slate-700 transition-colors duration-200 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <IconExternalLink className="size-4" aria-hidden />
            {t('viewLive')}
          </a>
        )}
      </header>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        onRetry={refresh}
        className="flex flex-col gap-4"
      >
        {data && (
          <>
            <EditorSection hasDraft={!!data.draftData} />
            <TemplateSection
              current={currentTemplate(data)}
              busy={busy}
              onPick={pickTemplate}
            />
            <ThemeSection
              theme={editedPage(data).root.props.theme}
              busy={busy}
              onPick={(theme) =>
                void apply(
                  {
                    action: 'theme',
                    theme,
                    logoAssetKey: editedPage(data).root.props.logoAssetKey,
                  },
                  t('theme.failed'),
                )
              }
            />
            <LogoSection
              logoUrl={data.draftData ? data.draftLogoUrl : data.logoUrl}
              busy={busy}
              onPick={pickLogo}
              onRemove={() =>
                void apply(
                  { action: 'theme', theme: editedPage(data).root.props.theme },
                  t('logo.failed'),
                )
              }
            />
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
    </div>
  );
}

function EditorSection({ hasDraft }: { hasDraft: boolean }) {
  const t = useTranslations('partner.design');

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between lg:p-5">
      <div className="min-w-0">
        <h2 className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-slate-900">
          {t('edit')}
          {hasDraft && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-100">
              <IconPencil className="size-3.5" aria-hidden />
              {t('unpublished')}
            </span>
          )}
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">{t('editHint')}</p>
      </div>
      <Link
        href="/dashboard/partner/storefront/edit"
        className="flex min-h-11 shrink-0 items-center gap-1.5 self-start rounded-lg bg-primary px-4 text-[13px] font-semibold text-primary-ink transition-colors duration-200 hover:bg-primary-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:self-auto"
      >
        <IconLayoutDashboard className="size-4" aria-hidden />
        {t('edit')}
      </Link>
    </section>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">{hint}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function TemplateSection({
  current,
  busy,
  onPick,
}: {
  current: StorefrontTemplateId | null;
  busy: boolean;
  onPick: (id: StorefrontTemplateId) => void;
}) {
  const t = useTranslations('partner.design.template');

  return (
    <Section title={t('title')} hint={t('hint')}>
      <ul className="grid gap-3 md:grid-cols-2">
        {TEMPLATE_IDS.map((id) => {
          const active = current === id;
          return (
            <li
              key={id}
              className={cn(
                'flex flex-col gap-3 rounded-2xl border p-4',
                active ? 'border-primary-200 bg-primary-50' : 'border-line',
              )}
            >
              <div>
                <h3 className="flex items-center gap-2 text-[15px] font-bold text-slate-900">
                  {t(`${id}.name`)}
                  {active && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-100">
                      <IconCheck className="size-3.5" aria-hidden />
                      {t('inUse')}
                    </span>
                  )}
                </h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  {t(`${id}.description`)}
                </p>
              </div>
              {!active && (
                <Button
                  variant="outline"
                  className="min-h-11 self-start"
                  disabled={busy}
                  onClick={() => onPick(id)}
                >
                  {t('use')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function ThemeSection({
  theme,
  busy,
  onPick,
}: {
  theme: StorefrontTheme;
  busy: boolean;
  onPick: (theme: StorefrontTheme) => void;
}) {
  const t = useTranslations('partner.design.theme');

  return (
    <Section title={t('title')} hint={t('hint')}>
      <div role="radiogroup" aria-label={t('title')} className="grid gap-3 sm:grid-cols-3">
        {STOREFRONT_THEME_IDS.map((id) => {
          const values = STOREFRONT_THEMES[id];
          const selected = theme === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={busy}
              onClick={() => !selected && onPick(id)}
              className={cn(
                'flex min-h-11 flex-col gap-3 rounded-2xl border p-3 text-start transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60',
                selected
                  ? 'border-primary bg-primary-50'
                  : 'border-line hover:border-slate-300',
              )}
            >
              <span
                aria-hidden
                className="flex h-14 items-end overflow-hidden rounded-xl border border-line"
                style={{ background: values.hero }}
              >
                <span
                  className="m-2 text-[15px] font-black"
                  style={{ color: values.heroInk }}
                >
                  Aa
                </span>
                <span
                  className="mb-3 ms-auto me-2 h-2 w-8 rounded-full"
                  style={{ background: values.accent }}
                />
              </span>
              <span className="flex items-center justify-between gap-2 text-[13px] font-semibold text-slate-800">
                {t(id)}
                {selected && (
                  <IconCheck className="size-4 text-primary-700" aria-hidden />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function LogoSection({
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
    <Section title={t('title')} hint={t('hint', { size: 1 })}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-16 w-40 items-center justify-center rounded-xl border border-line bg-slate-50 p-2">
          {logoUrl ? (
            // A stored object on Veravoy's asset host, like tour photos.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={t('alt')} className="max-h-full max-w-full object-contain" />
          ) : (
            <IconPhoto className="size-6 text-slate-300" aria-hidden />
          )}
        </div>
        <label
          className={cn(
            'flex min-h-11 cursor-pointer items-center rounded-lg border border-line bg-white px-4 text-[13px] font-semibold text-slate-700 transition-colors duration-200 hover:border-slate-300 focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2',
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
          {logoUrl ? t('replace') : t('upload')}
        </label>
        {logoUrl && (
          <Button
            variant="ghost"
            className="min-h-11 gap-1.5 text-red-700"
            disabled={busy}
            onClick={onRemove}
          >
            <IconTrash className="size-4" aria-hidden />
            {t('remove')}
          </Button>
        )}
      </div>
    </Section>
  );
}
