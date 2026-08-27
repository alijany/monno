'use client';

import { brand } from '@/config/brand.config';
import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, ToggleSwitch } from '@/ui/atoms';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconAlertTriangle,
  IconClockPlay,
  IconInfoCircle,
  IconMail,
  IconPencil,
  IconPlaneDeparture,
  IconRefresh,
  IconTrash,
  IconWorldWww,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { AgencyWebsite } from '../agency.types';
import { useRemoveWebsite, useSetWebsite } from './website.api';
import { looksLikeUrl, websiteState, websiteStateTone } from './website.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

/** Reads back an address without the scheme — how an agency says it out loud. */
const displayUrl = (url: string) => url.replace(/^https?:\/\//, '');

export function WebsiteCard({
  website,
  hasAgency,
  onChanged,
}: {
  website?: AgencyWebsite;
  hasAgency: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.website.card');
  const tState = useTranslations('dashboard.websiteStates');
  const errorMessage = useApiErrorMessage();
  const format = useFormatter();
  const [isEditing, setEditing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { submit: save, isLoading: isSaving } = useSetWebsite();
  const { submit: remove, isLoading: isRemoving } = useRemoveWebsite();

  if (!hasAgency) return <AgencyFirstNotice />;

  const persist = async (url: string, crawlConsent: boolean) => {
    await save({ url, crawlConsent });
    onChanged();
  };

  if (!website || isEditing) {
    return (
      <WebsiteForm
        website={website}
        isSaving={isSaving}
        onCancel={website ? () => setEditing(false) : undefined}
        onSubmit={async (url, crawlConsent) => {
          await persist(url, crawlConsent);
          setEditing(false);
          toast.success(website ? t('updated') : t('created'));
        }}
      />
    );
  }

  const state = websiteState(website);

  const handleConsent = async (next: boolean) => {
    try {
      await persist(website.url, next);
      toast.success(next ? t('consentGranted') : t('consentWithdrawn'));
    } catch (error) {
      toast.error(errorMessage(error, t('consentError')));
    }
  };

  const handleRemove = async () => {
    try {
      await remove();
      setConfirmOpen(false);
      onChanged();
      toast.success(t('removed'));
    } catch (error) {
      setConfirmOpen(false);
      toast.error(errorMessage(error, t('removeError')));
    }
  };

  return (
    <>
      <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-2xl',
                state === 'linked'
                  ? 'bg-emerald-50 text-emerald-500'
                  : 'bg-slate-100 text-slate-400',
              )}
            >
              <IconWorldWww className="size-7" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={website.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  dir="ltr"
                  className="truncate font-bold text-slate-900 hover:underline"
                >
                  {displayUrl(website.url)}
                </a>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                    websiteStateTone[state],
                  )}
                >
                  {tState(`${state}.label`)}
                </span>
              </div>
              {website.consentAt && (
                <p className="mt-0.5 text-sm text-slate-500">
                  {t('consentAt', { date: formatDate(format, website.consentAt) })}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditing(true)}
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <IconPencil className="size-4" />
              {t('editAddress')}
            </Button>
            {/* Removal is refused server-side once a crawl is linked — don't offer it. */}
            {!website.linked && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirmOpen(true)}
                className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <IconTrash className="size-4" />
                {t('remove')}
              </Button>
            )}
          </div>
        </div>

        <p className="mt-5 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-600">
          {tState(`${state}.body`)}
        </p>

        {state === 'needs-coordination' && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link href="/dashboard/my-tours">
              <Button size="sm" variant="outline">
                {tState('needs-coordination.manualTours')}
              </Button>
            </Link>
            <a
              href={`mailto:${brand.contact.email}?subject=${encodeURIComponent(
                tState('needs-coordination.supportSubject'),
              )}`}
              rel="noreferrer"
            >
              <Button size="sm" variant="outline" className="gap-1.5">
                <IconMail className="size-4" />
                {tState('needs-coordination.contactSupport')}
              </Button>
            </a>
          </div>
        )}

        {website.linked && <CrawlState website={website} />}

        {/* The consent switch is the agency's stop button, so it stays one tap away. */}
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3.5">
          <div className="min-w-0 grow">
            <p className="text-sm font-semibold text-slate-800">
              {t('consentTitle')}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-slate-500">
              {t('consentBody')}
            </p>
          </div>
          <ToggleSwitch
            checked={website.crawlConsent}
            onChange={handleConsent}
            disabled={isSaving}
            onColor="bg-emerald-500"
            aria-label={t('consentAria')}
          />
        </div>
      </section>

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleRemove}
        title={t('removeTitle')}
        message={
          isRemoving
            ? t('removePending')
            : t('removeMessage', { url: displayUrl(website.url) })
        }
        confirmButtonText={t('removeConfirm')}
      />
    </>
  );
}

/**
 * What being connected has actually produced. Split from the status line
 * because "wired up" and "has read your tours" are different facts, and a card
 * that reports the first as if it were the second is the kind of thing an
 * agency discovers as a bug days later.
 */
function CrawlState({ website }: { website: AgencyWebsite }) {
  const t = useTranslations('dashboard.website.card');
  const format = useFormatter();

  if (!website.lastCrawledAt) {
    return (
      <div className="mt-3 flex items-start gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
        <IconClockPlay className="mt-0.5 size-4 shrink-0 text-slate-400" />
        <span className="leading-6">{t('neverCrawled')}</span>
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-emerald-50/60 px-4 py-3 text-sm text-slate-600">
      <span className="inline-flex items-center gap-1.5">
        <IconRefresh className="size-4 text-emerald-500" />
        {t('lastCrawled', { date: formatDate(format, website.lastCrawledAt) })}
      </span>
      {/* The count is the agency's cue to go look — leaving it as a bare number
          was the whole gap E4-4 closed. */}
      <Link
        href="/dashboard/my-tours"
        className="inline-flex items-center gap-1.5 hover:text-slate-800"
      >
        <IconPlaneDeparture className="size-4 text-emerald-500" />
        <span className="underline decoration-emerald-200 underline-offset-4">
          {t('tourCount', { count: format.number(website.tourCount) })}
        </span>
      </Link>
    </div>
  );
}

/**
 * The add/edit form. Doubles as the empty state, because "introduce your
 * website" is a one-field job and a card that only announces emptiness before
 * revealing the same field wastes the agency's first visit.
 */
function WebsiteForm({
  website,
  isSaving,
  onSubmit,
  onCancel,
}: {
  website?: AgencyWebsite;
  isSaving: boolean;
  onSubmit: (url: string, crawlConsent: boolean) => Promise<void>;
  onCancel?: () => void;
}) {
  const t = useTranslations('dashboard.website.card');
  const errorMessage = useApiErrorMessage();
  const [url, setUrl] = useState(website ? displayUrl(website.url) : '');
  const [consent, setConsent] = useState(website?.crawlConsent ?? true);
  const [error, setError] = useState<string | undefined>();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!url.trim()) {
      setError(t('urlRequired'));
      return;
    }
    if (!looksLikeUrl(url)) {
      setError(t('invalidUrl'));
      return;
    }

    setError(undefined);
    try {
      await onSubmit(url.trim(), consent);
    } catch (submitError) {
      // The server owns URL validity; surface its wording rather than guessing.
      setError(errorMessage(submitError, t('submitError')));
    }
  };

  return (
    <form
      onSubmit={submit}
      className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6"
    >
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <IconWorldWww className="size-7" />
        </span>
        <div className="grow">
          <h2 className="font-bold text-slate-900">
            {website ? t('formEditTitle') : t('formTitle')}
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {t('formBody')}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        <Input
          label={t('urlLabel')}
          placeholder="example.com"
          dir="ltr"
          className="text-left"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          error={error}
          disabled={isSaving}
        />

        <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3.5">
          <div className="min-w-0 grow">
            <p className="text-sm font-semibold text-slate-800">
              {t('consentFormTitle')}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-slate-500">
              {t('consentFormBody')}
            </p>
          </div>
          <ToggleSwitch
            checked={consent}
            onChange={setConsent}
            disabled={isSaving}
            onColor="bg-emerald-500"
            aria-label={t('consentAria')}
          />
        </div>

        {website?.crawlConsent && (
          <p className="flex items-start gap-2 text-xs leading-5 text-amber-700">
            <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
            {t('readdressWarning')}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={isSaving} className="gap-1.5">
            {isSaving ? t('saving') : website ? t('save') : t('submit')}
          </Button>
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isSaving}
              className="border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              {t('cancel')}
            </Button>
          )}
        </div>

        {/* No website is a normal answer, not a failure — say so where it's asked. */}
        {!website && (
          <p className="flex items-start gap-2 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">
            <IconInfoCircle className="mt-0.5 size-4 shrink-0" />
            {t('noWebsiteNote')}
          </p>
        )}
      </div>
    </form>
  );
}

function AgencyFirstNotice() {
  const t = useTranslations('dashboard.website.card');

  return (
    <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <IconWorldWww className="size-7" />
      </span>
      <h2 className="mt-4 font-bold text-slate-900">
        {t('agencyFirstTitle')}
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-600">
        {t('agencyFirstBody')}
      </p>
      <Link href="/dashboard/agency" className="mt-4 inline-block">
        <Button size="sm">{t('agencyFirstAction')}</Button>
      </Link>
    </section>
  );
}

/**
 * Through the shared formatter, not `toLocaleDateString('fa-IR')`: that hard
 * -coded locale printed Jalali dates to an English reader. `next-intl` resolves
 * the calendar from the request locale, as every other date in the app does.
 */
function formatDate(
  format: ReturnType<typeof useFormatter>,
  value: string,
): string {
  // `full` is day/month/year — `long` would add a weekday nobody asked for.
  return format.dateTime(new Date(value), 'full');
}
