'use client';

import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Modal } from '@/ui/atoms';
import { Calendar } from '@/ui/molecules';
import { IconCalendarEvent, IconChevronLeft, IconX } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { useLeadTime } from './leads.component.follow-up';
import { selectClassName } from './leads.component.form-modal';
import {
  LEAD_REPORT_PRESETS,
  LeadReport,
  LeadReportCoverage,
  LeadReportPeriod,
  LeadReportRange,
} from './leads.report.types';
import { calendarDayOf, lastDays, pickedDays } from './leads.time';
import { LeadCaptureMethod } from './leads.types';

const CAPTURE_METHODS: LeadCaptureMethod[] = ['manual', 'traveler_request'];
const MAX_DAYS = 366;

/**
 * The selected period. Instants are fixed when the period is chosen, not on
 * every render, so the request key stays stable until the viewer changes it.
 */
export function useLeadReportRange() {
  const { timeZone } = useLeadTime();
  const [period, setPeriodState] = useState<LeadReportPeriod>('30');
  const [range, setRange] = useState<LeadReportRange>(() =>
    lastDays(30, new Date(), timeZone),
  );
  const [zone, setZone] = useState(timeZone);

  // The viewer's zone settles after hydration; re-anchor a preset to it.
  if (zone !== timeZone) {
    setZone(timeZone);
    if (period !== 'custom') setRange(lastDays(Number(period), new Date(), timeZone));
  }

  const setPreset = useCallback(
    (value: Exclude<LeadReportPeriod, 'custom'>) => {
      setPeriodState(value);
      setRange(lastDays(Number(value), new Date(), timeZone));
    },
    [timeZone],
  );
  const setCustom = useCallback((value: LeadReportRange) => {
    setPeriodState('custom');
    setRange(value);
  }, []);

  return { period, range, setPreset, setCustom, timeZone };
}

// --- filters ---

export function LeadReportFilters({
  period,
  range,
  timeZone,
  onPreset,
  onCustom,
  captureMethod,
  onCaptureMethod,
  source,
  onSource,
  sourceOptions,
  sourceDisabledHint,
  leading,
}: {
  period: LeadReportPeriod;
  range: LeadReportRange;
  timeZone: string;
  onPreset: (value: Exclude<LeadReportPeriod, 'custom'>) => void;
  onCustom: (value: LeadReportRange) => void;
  captureMethod: LeadCaptureMethod | '';
  onCaptureMethod: (value: LeadCaptureMethod | '') => void;
  source: string;
  onSource: (value: string) => void;
  /** Null when labels cannot be offered (several agencies in scope). */
  sourceOptions: string[] | null | undefined;
  sourceDisabledHint?: string;
  /** An extra control placed first, such as the admin agency picker. */
  leading?: React.ReactNode;
}) {
  const t = useTranslations('dashboard.leads.report');
  const format = useFormatter();
  const [picking, setPicking] = useState(false);
  const [pickerKey, setPickerKey] = useState(0);
  const sourceDisabled = sourceOptions === null;

  const lastShownDay = new Date(range.to.getTime() - 1);
  const local = (value: Date) =>
    format.dateTime(value, { dateStyle: 'medium', timeStyle: 'short', timeZone });
  const utc = (value: Date) => `${value.toISOString().slice(0, 16).replace('T', ' ')}Z`;

  return (
    <section
      aria-label={t('filtersLabel')}
      className="rounded-2xl border border-line bg-white p-4 lg:p-5"
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {leading}
        <label>
          <span className="sr-only">{t('periodLabel')}</span>
          <select
            value={period}
            onChange={(event) => {
              const value = event.target.value as LeadReportPeriod;
              if (value === 'custom') {
                setPickerKey((current) => current + 1);
                setPicking(true);
              } else onPreset(value);
            }}
            className={selectClassName}
          >
            {LEAD_REPORT_PRESETS.map((value) => (
              <option key={value} value={value}>
                {t('lastDays', { count: Number(value) })}
              </option>
            ))}
            <option value="custom">{t('custom')}</option>
          </select>
        </label>
        <label>
          <span className="sr-only">{t('captureLabel')}</span>
          <select
            value={captureMethod}
            onChange={(event) =>
              onCaptureMethod(event.target.value as LeadCaptureMethod | '')
            }
            className={selectClassName}
          >
            <option value="">{t('captureAll')}</option>
            {CAPTURE_METHODS.map((value) => (
              <option key={value} value={value}>
                {t(`capture.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">{t('sourceLabel')}</span>
          <select
            value={source}
            disabled={sourceDisabled}
            title={sourceDisabled ? sourceDisabledHint : undefined}
            onChange={(event) => onSource(event.target.value)}
            className={cn(selectClassName, sourceDisabled && 'cursor-not-allowed opacity-60')}
          >
            <option value="">
              {sourceDisabled && sourceDisabledHint ? sourceDisabledHint : t('allSources')}
            </option>
            {sourceOptions?.map((label) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-5 text-slate-500">
        <span className="font-medium text-slate-700">
          {t('boundaries', {
            from: local(range.from),
            to: local(range.to),
          })}
        </span>
        <span dir="ltr" className="tabular-nums">
          UTC {utc(range.from)} → {utc(range.to)}
        </span>
        {period === 'custom' && (
          <button
            type="button"
            onClick={() => {
              setPickerKey((current) => current + 1);
              setPicking(true);
            }}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-primary-700 transition-colors duration-200 ease-out hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconCalendarEvent className="size-4" aria-hidden />
            {t('changeDays', {
              first: format.dateTime(range.from, { dateStyle: 'medium', timeZone }),
              last: format.dateTime(lastShownDay, { dateStyle: 'medium', timeZone }),
            })}
          </button>
        )}
      </div>

      <RangeModal
        key={pickerKey}
        isOpen={picking}
        range={range}
        timeZone={timeZone}
        onClose={() => setPicking(false)}
        onApply={(value) => {
          onCustom(value);
          setPicking(false);
        }}
      />
    </section>
  );
}

/**
 * Picks a first and a last calendar day. The first press starts a new range,
 * the second closes it; a press before the start restarts from there.
 */
function RangeModal({
  isOpen,
  range,
  timeZone,
  onClose,
  onApply,
}: {
  isOpen: boolean;
  range: LeadReportRange;
  timeZone: string;
  onClose: () => void;
  onApply: (range: LeadReportRange) => void;
}) {
  const t = useTranslations('dashboard.leads.report.rangeModal');
  const format = useFormatter();
  const now = new Date();
  const today = calendarDayOf(now, timeZone);
  const earliest = calendarDayOf(
    new Date(now.getTime() - (MAX_DAYS - 1) * 86_400_000),
    timeZone,
  );
  const [first, setFirst] = useState<Date | null>(() =>
    calendarDayOf(range.from, timeZone),
  );
  const [last, setLast] = useState<Date | null>(() =>
    calendarDayOf(new Date(range.to.getTime() - 1), timeZone),
  );
  // The days the calendar is showing; those after today cannot be picked.
  const [viewDays, setViewDays] = useState<Date[]>([]);
  const future = viewDays.filter((day) => day.getTime() > today.getTime());

  const selected =
    first && last
      ? eachDay(first, last)
      : first
        ? [first]
        : [];

  const pick = (dates: Date[]) => {
    // The calendar toggles; whichever day changed is the one pressed.
    const keys = new Set(selected.map((day) => day.getTime()));
    const pressed =
      dates.find((day) => !keys.has(day.getTime())) ??
      selected.find((day) => !dates.some((d) => d.getTime() === day.getTime()));
    if (!pressed) return;
    if (!first || last || pressed < first) {
      setFirst(pressed);
      setLast(null);
    } else {
      setLast(pressed);
    }
  };

  const complete = first && last;
  const span = complete ? pickedDays(first, last, timeZone) : null;
  const tooLong =
    !!span && span.to.getTime() - span.from.getTime() > MAX_DAYS * 86_400_000;

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="flex flex-col gap-4 p-4 lg:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('cancel')}
            className="flex size-11 items-center justify-center rounded-lg text-slate-500 transition-colors duration-200 ease-out hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <IconX className="size-5" aria-hidden />
          </button>
        </div>
        <p className="text-sm leading-6 text-slate-600">{t('hint')}</p>
        <Calendar
          selectedDates={selected}
          onSelectDates={pick}
          minSelectableDate={earliest}
          disabledDates={future}
          onViewMonthChange={setViewDays}
        />
        <p className="min-h-6 text-[13px] text-slate-700" aria-live="polite">
          {first &&
            (last
              ? t('summary', {
                  first: format.dateTime(first, { dateStyle: 'medium' }),
                  last: format.dateTime(last, { dateStyle: 'medium' }),
                })
              : t('pickLast', {
                  first: format.dateTime(first, { dateStyle: 'medium' }),
                }))}
        </p>
        {tooLong && (
          <p role="alert" className="text-sm text-red-600">
            {t('tooLong')}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={!span || tooLong}
            onClick={() => span && onApply(span)}
          >
            {t('apply')}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function eachDay(first: Date, last: Date): Date[] {
  const days: Date[] = [];
  // Calendar days are business-zone midnights; stepping by whole days keeps
  // them on the molecule's own keys.
  for (let at = first.getTime(); at <= last.getTime(); at += 86_400_000) {
    days.push(new Date(at));
  }
  return days;
}

// --- body ---

/**
 * The report itself. Each section says what kind of evidence it is: the
 * platform's own record of a submission or a staff change, or a staff
 * member's report of something that happened elsewhere.
 */
export function LeadReportBody({
  report,
  drillDown,
}: {
  report: LeadReport;
  /** Agency view: snapshot tiles open the matching workspace list. */
  drillDown: boolean;
}) {
  const t = useTranslations('dashboard.leads.report');
  const filtered = !!report.filters.captureMethod || !!report.filters.source;
  const requestsExcluded =
    !!report.filters.source || report.filters.captureMethod === 'manual';

  const periodTotal =
    (report.requests
      ? Object.values(report.requests).reduce((a, b) => a + b, 0)
      : 0) +
    (report.creations
      ? (report.creations.manual ?? 0) + (report.creations.travelerRequest ?? 0)
      : 0) +
    (report.followUp ? report.followUp.leadsWithActivity : 0);
  const anyObserved = !!report.creations || !!report.requests;

  return (
    <div className="flex flex-col gap-4">
      <ReportSection
        title={t('current.title')}
        note={t('current.note')}
        tag={t('tag.now')}
      >
        <TileGrid five>
          <Tile
            label={t('current.pendingRequests')}
            definition={t('current.pendingRequestsDef')}
            value={report.current.pendingRequests}
            excluded={requestsExcluded}
            href={drillDown ? '/dashboard/leads/requests?status=pending' : undefined}
          />
          <Tile
            label={t('current.openLeads')}
            definition={t('current.openLeadsDef')}
            value={report.current.openLeads}
            href={drillDown ? '/dashboard/leads?status=open' : undefined}
          />
          <Tile
            label={t('current.unassigned')}
            definition={t('current.unassignedDef')}
            value={report.current.unassigned}
            href={drillDown ? '/dashboard/leads?status=open&responsibility=unassigned' : undefined}
          />
          <Tile
            label={t('current.unavailableOwner')}
            definition={t('current.unavailableOwnerDef')}
            value={report.current.unavailableOwner}
            href={drillDown ? '/dashboard/leads?status=open&responsibility=unavailable' : undefined}
          />
          <Tile
            label={t('current.overdue')}
            definition={t('current.overdueDef')}
            value={report.current.overdue}
            href={drillDown ? '/dashboard/leads?followUp=overdue' : undefined}
          />
        </TileGrid>
        {drillDown && filtered && (
          <p className="mt-3 text-[12px] leading-5 text-slate-500">{t('current.drillFilterNote')}</p>
        )}
      </ReportSection>

      {anyObserved && periodTotal === 0 && (
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
          {t('noActivity')}
        </p>
      )}

      <ReportSection
        title={t('requests.title')}
        note={t('requests.note')}
        tag={t('tag.observed')}
        coverage={requestsExcluded ? undefined : report.coverage.requests}
      >
        <TileGrid>
          <Tile
            label={t('requests.submitted')}
            definition={t('requests.submittedDef')}
            value={report.requests?.submitted}
            excluded={requestsExcluded}
          />
          <Tile
            label={t('requests.accepted')}
            definition={t('requests.acceptedDef')}
            value={report.requests?.accepted}
            excluded={requestsExcluded}
          />
          <Tile
            label={t('requests.rejected')}
            definition={t('requests.rejectedDef')}
            value={report.requests?.rejected}
            excluded={requestsExcluded}
          />
          <Tile
            label={t('requests.restored')}
            definition={t('requests.restoredDef')}
            value={report.requests?.restored}
            excluded={requestsExcluded}
          />
        </TileGrid>
      </ReportSection>

      <ReportSection
        title={t('creations.title')}
        note={t('creations.note')}
        tag={t('tag.observed')}
        coverage={report.coverage.leads}
      >
        <TileGrid>
          <Tile
            label={t('creations.manual')}
            definition={t('creations.manualDef')}
            value={report.creations?.manual}
            excluded={report.filters.captureMethod === 'traveler_request'}
          />
          <Tile
            label={t('creations.travelerRequest')}
            definition={t('creations.travelerRequestDef')}
            value={report.creations?.travelerRequest}
            excluded={report.filters.captureMethod === 'manual'}
          />
        </TileGrid>
      </ReportSection>

      <ReportSection
        title={t('followUp.title')}
        note={t('followUp.note')}
        coverage={report.coverage.leads}
      >
        <h3 className="mb-2 flex flex-wrap items-center gap-2 text-[13px] font-semibold text-slate-700">
          {t('followUp.reportedHeading')}
          <EvidenceTag>{t('tag.reported')}</EvidenceTag>
        </h3>
        <TileGrid>
          <Tile
            label={t('followUp.responsesRecorded')}
            definition={t('followUp.responsesRecordedDef')}
            value={report.followUp?.responsesRecorded}
          />
        </TileGrid>
        <h3 className="mb-2 mt-4 flex flex-wrap items-center gap-2 text-[13px] font-semibold text-slate-700">
          {t('followUp.actionsHeading')}
          <EvidenceTag>{t('tag.observed')}</EvidenceTag>
        </h3>
        <TileGrid>
          <Tile
            label={t('followUp.leadsWithActivity')}
            definition={t('followUp.leadsWithActivityDef')}
            value={report.followUp?.leadsWithActivity}
          />
          <Tile
            label={t('followUp.nextActionsCompleted')}
            definition={t('followUp.nextActionsCompletedDef')}
            value={report.followUp?.nextActionsCompleted}
          />
          <Tile
            label={t('followUp.nextActionsRescheduled')}
            definition={t('followUp.nextActionsRescheduledDef')}
            value={report.followUp?.nextActionsRescheduled}
          />
          <Tile
            label={t('followUp.nextActionsCleared')}
            definition={t('followUp.nextActionsClearedDef')}
            value={report.followUp?.nextActionsCleared}
          />
          <Tile
            label={t('followUp.nextActionsCancelled')}
            definition={t('followUp.nextActionsCancelledDef')}
            value={report.followUp?.nextActionsCancelled}
          />
          <Tile
            label={t('followUp.closed')}
            definition={t('followUp.closedDef')}
            value={report.followUp?.closed}
          />
          <Tile
            label={t('followUp.reopened')}
            definition={t('followUp.reopenedDef')}
            value={report.followUp?.reopened}
          />
        </TileGrid>
      </ReportSection>

      {report.sources && (
        <LabelList
          title={t('sources.title')}
          note={t('sources.note')}
          empty={t('sources.empty')}
          rows={report.sources.map((row) => ({
            key: `${row.captureMethod}:${row.label ?? ''}`,
            label: row.label,
            fallback: t('sources.noLabel'),
            chip: t(`capture.${row.captureMethod}`),
            count: row.created,
          }))}
        />
      )}

      {report.outcomes && (
        <LabelList
          title={t('outcomes.title')}
          note={t('outcomes.note')}
          empty={t('outcomes.empty')}
          rows={report.outcomes.map((row) => ({
            key: row.label ?? '',
            label: row.label,
            fallback: t('outcomes.noLabel'),
            count: row.closes,
          }))}
        />
      )}

      <p className="px-1 text-[12px] leading-5 text-slate-500">{t('clicksNote')}</p>
    </div>
  );
}

function ReportSection({
  title,
  note,
  tag,
  coverage,
  children,
}: {
  title: string;
  note?: string;
  tag?: string;
  coverage?: LeadReportCoverage;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
        {tag && <EvidenceTag>{tag}</EvidenceTag>}
      </div>
      {note && <p className="mt-1 text-[13px] leading-relaxed text-slate-500">{note}</p>}
      {coverage && <CoverageNotice coverage={coverage} />}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function CoverageNotice({ coverage }: { coverage: LeadReportCoverage }) {
  const t = useTranslations('dashboard.leads.report.coverage');
  const { date } = useLeadTime();
  if (coverage.state === 'complete') return null;
  return (
    <p
      className={cn(
        'mt-3 rounded-xl px-3 py-2.5 text-[13px] leading-relaxed ring-1',
        coverage.state === 'partial'
          ? 'bg-amber-50 text-amber-800 ring-amber-100'
          : 'bg-slate-50 text-slate-600 ring-slate-200',
      )}
    >
      {coverage.state === 'partial'
        ? t('partial', { date: date(coverage.observedFrom!) })
        : coverage.observedFrom
          ? t('unobservedSince', { date: date(coverage.observedFrom) })
          : t('unobserved')}
    </p>
  );
}

function EvidenceTag({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
      {children}
    </span>
  );
}

function TileGrid({
  children,
  five = false,
}: {
  children: React.ReactNode;
  five?: boolean;
}) {
  return (
    <div className={cn('grid grid-cols-2 gap-2', five ? 'lg:grid-cols-5' : 'lg:grid-cols-4')}>
      {children}
    </div>
  );
}

/**
 * One count. `undefined`/`null` is unavailable — no record — and `excluded`
 * means the filter leaves the measure out; neither ever renders as zero.
 */
function Tile({
  label,
  definition,
  value,
  excluded = false,
  href,
}: {
  label: string;
  definition: string;
  value: number | null | undefined;
  excluded?: boolean;
  href?: string;
}) {
  const t = useTranslations('dashboard.leads.report');
  const format = useFormatter();
  const known = !excluded && value !== null && value !== undefined;

  const body = (
    <>
      <span className="text-[13px] font-semibold text-slate-700">{label}</span>
      <span
        className={cn(
          'mt-1 text-2xl font-bold tabular-nums',
          known ? 'text-slate-900' : 'text-slate-400',
        )}
      >
        {known ? format.number(value) : '—'}
        {!known && (
          <span className="sr-only">{excluded ? t('excluded') : t('unavailable')}</span>
        )}
      </span>
      {!known && (
        <span className="text-[12px] font-medium text-slate-500" aria-hidden>
          {excluded ? t('excluded') : t('unavailable')}
        </span>
      )}
      <span className="mt-1 text-[12px] leading-5 text-slate-500">{definition}</span>
    </>
  );

  const className = 'flex min-h-11 flex-col rounded-xl border border-line p-3';
  if (href && known) {
    return (
      <Link
        href={href}
        className={cn(
          className,
          'group relative pe-8 transition-colors duration-200 ease-out hover:border-primary-200 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        )}
      >
        {body}
        <IconChevronLeft
          className="absolute end-2.5 top-3 size-4 text-slate-400 ltr:rotate-180"
          aria-hidden
        />
      </Link>
    );
  }
  return <div className={className}>{body}</div>;
}

function LabelList({
  title,
  note,
  empty,
  rows,
}: {
  title: string;
  note: string;
  empty: string;
  rows: {
    key: string;
    label: string | null;
    fallback: string;
    chip?: string;
    count: number;
  }[];
}) {
  const format = useFormatter();
  return (
    <ReportSection title={title} note={note}>
      {rows.length === 0 ? (
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {rows.map((row) => (
            <li key={row.key} className="flex min-h-11 items-center gap-3 px-3 py-2">
              <span
                className={cn(
                  'min-w-0 grow truncate text-sm',
                  row.label ? 'text-slate-800' : 'text-slate-500',
                )}
              >
                <bdi>{row.label ?? row.fallback}</bdi>
              </span>
              {row.chip && (
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                  {row.chip}
                </span>
              )}
              <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">
                {format.number(row.count)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </ReportSection>
  );
}
