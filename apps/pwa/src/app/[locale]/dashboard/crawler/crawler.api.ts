import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import {
  deleteFetcher,
  fetcher,
  postFetcher,
  putFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AgencyCrawlDetailResponse,
  AgencyCrawlHealthFilter,
  AgencyCrawlRunDetail,
  AgencyCrawlSummaryResponse,
  AgencyTourChangesResponse,
  TourChangeKind,
  TourChangeTimelineResponse,
  CreateAgencyChannelDto,
  CreateAgencyDto,
  CreateCrawlTargetDto,
  CreateRecipeDto,
  CrawlJob,
  CrawlSchedule,
  CrawlTarget,
  CreateJobDto,
  PilotAgency,
  PilotAgencyChannel,
  ProviderMetadata,
  RecipeStatus,
  RecipeVersion,
  IN_FLIGHT_JOB_STATUSES,
  RegressionRunResult,
  SiteSample,
  UpsertScheduleDto,
  ValidateRecipeDto,
  ValidateRecipeResponse,
} from './crawler.types';

// --- targets -----------------------------------------------------------

export function useCrawlTargets() {
  const swr = useSWR<{ items: CrawlTarget[] }>('/crawler/targets', fetcher);
  return useSwrHelper(swr);
}

export function useCreateCrawlTarget() {
  const swr = useSWRMutation(
    '/crawler/targets',
    postFetcher<CreateCrawlTargetDto, CrawlTarget>,
  );
  return useSwrMutationHelper(swr);
}

// --- agency + channel (used by the "add test website" wizard) ---------
//
// Real agencies are never provisioned from here: their consent and the
// acceptance decision live on their own channel, and that composition is the
// agency review screen's `/extraction/agency-websites/:channelId/setup` call.

export function useCreateAgency() {
  const swr = useSWRMutation(
    '/agencies',
    postFetcher<CreateAgencyDto, PilotAgency>,
  );
  return useSwrMutationHelper(swr);
}

/**
 * Not a hook: the wizard only knows the agency id *after* `useCreateAgency`
 * resolves, so this step can't bind a URL at hook-declaration time. Still
 * goes through the shared `postFetcher` (auth/401-refresh included).
 */
export function addAgencyChannel(
  agencyId: number,
  dto: CreateAgencyChannelDto,
) {
  return postFetcher<CreateAgencyChannelDto, PilotAgencyChannel>(
    `/agencies/${agencyId}/channels`,
    { arg: dto },
  );
}

// --- extraction recipes (used by the "add test website" wizard) -------

export function useCreateRecipeDraft() {
  const swr = useSWRMutation(
    '/extraction/recipes',
    postFetcher<CreateRecipeDto, RecipeVersion>,
  );
  return useSwrMutationHelper(swr);
}

/** Not a hook — same reason as {@link addAgencyChannel}: id known only at runtime. */
export function activateRecipe(recipeId: number) {
  return postFetcher<undefined, RecipeVersion>(
    `/extraction/recipes/${recipeId}/activate`,
    { arg: undefined },
  );
}

// --- recipe validation (M3 harness) ------------------------------------

/**
 * Polls every 2s while any recipe in the list is mid-validation (status
 * flips draft -> validating -> draft|rejected), otherwise a plain one-shot
 * fetch — a conditional `refreshInterval`, applied to a list instead of a
 * single resource so no per-row hook is needed.
 */
export function useRecipes(targetId: number) {
  const swr = useSWR<RecipeVersion[]>(
    `/extraction/recipes?targetId=${targetId}`,
    fetcher,
    {
      refreshInterval: (data) =>
        data?.some((r) => r.status === RecipeStatus.VALIDATING) ? 2000 : 0,
    },
  );
  return useSwrHelper(swr);
}

/** Queues the M3 harness job (POST :id/validate); poll `useRecipes` for the outcome. */
export function useValidateRecipe(recipeId: number) {
  const swr = useSWRMutation(
    `/extraction/recipes/${recipeId}/validate`,
    postFetcher<ValidateRecipeDto, ValidateRecipeResponse>,
  );
  return useSwrMutationHelper(swr);
}

/** Sync replay against stored snapshots — zero AI cost, result is not persisted. */
export function useRunRegression(recipeId: number) {
  const swr = useSWRMutation(
    `/extraction/recipes/${recipeId}/regression`,
    postFetcher<undefined, RegressionRunResult>,
  );
  return useSwrMutationHelper(swr);
}

export function useRecipeSamples(recipeId: number | null) {
  const swr = useSWR<SiteSample[]>(
    recipeId ? `/extraction/recipes/${recipeId}/samples` : null,
    fetcher,
  );
  return useSwrHelper(swr);
}

export function useCrawlerProviders() {
  const swr = useSWR<ProviderMetadata[]>('/crawler/targets/providers', fetcher);
  return useSwrHelper(swr);
}

// --- scheduling (admin) ------------------------------------------------

export function useSchedule(targetId?: number) {
  const swr = useSWR<CrawlSchedule>(
    targetId ? `/crawler/schedules/${targetId}` : null,
    fetcher,
    { shouldRetryOnError: false },
  );
  return useSwrHelper(swr);
}

export function useUpsertSchedule(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/schedules/${targetId}`,
    putFetcher<UpsertScheduleDto, CrawlSchedule>,
  );
  return useSwrMutationHelper(swr);
}

export function useEnableSchedule(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/schedules/${targetId}/enable`,
    postFetcher<undefined, CrawlSchedule>,
  );
  return useSwrMutationHelper(swr);
}

export function useDisableSchedule(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/schedules/${targetId}/disable`,
    postFetcher<undefined, CrawlSchedule>,
  );
  return useSwrMutationHelper(swr);
}

export function useRunSchedule(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/schedules/${targetId}/run`,
    postFetcher<undefined, { jobId: number; status: string }>,
  );
  return useSwrMutationHelper(swr);
}

export function useDeleteSchedule(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/schedules/${targetId}`,
    (url: string) => deleteFetcher<{ success: boolean }>(url),
  );
  return useSwrMutationHelper(swr);
}

// --- jobs --------------------------------------------------------------

export function useEnqueueJob(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/targets/${targetId}/jobs`,
    postFetcher<CreateJobDto, CrawlJob>,
  );
  return useSwrMutationHelper(swr);
}

/** Single job with its full debug trace (GET /crawler/jobs/:id). */
export function useCrawlJob(jobId?: number) {
  const swr = useSWR<CrawlJob>(
    jobId ? `/crawler/jobs/${jobId}` : null,
    fetcher,
  );
  return useSwrHelper(swr);
}

// --- crawl monitoring (admin) ------------------------------------------

/** How often a screen with an in-flight run re-reads it. */
const MONITOR_POLL_MS = 5000;

export interface AgencyCrawlSummaryQuery {
  page?: number;
  limit?: number;
  search?: string;
  health?: AgencyCrawlHealthFilter;
}

/** Only the parameters the operator actually set reach the URL (and the cache key). */
function monitorQuery(query: AgencyCrawlSummaryQuery): string {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.health) params.set('health', query.health);
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

/**
 * Agency-first crawl health.
 *
 * Polls only while something visible is actually in flight, and stops as soon
 * as it settles: a monitor that refetches forever is a background load on every
 * open tab, and one that never refetches makes the operator reload to find out
 * whether the run they just watched start has finished.
 */
export function useAgencyCrawlSummary(query: AgencyCrawlSummaryQuery) {
  const swr = useSWR<AgencyCrawlSummaryResponse>(
    `/crawler/monitoring/agencies${monitorQuery(query)}`,
    fetcher,
    {
      refreshInterval: (data) =>
        data?.items.some((row) => row.health === 'running')
          ? MONITOR_POLL_MS
          : 0,
    },
  );
  return useSwrHelper(swr);
}

export function useAgencyCrawlDetail(agencyId?: number, page = 0) {
  const swr = useSWR<AgencyCrawlDetailResponse>(
    agencyId
      ? `/crawler/monitoring/agencies/${agencyId}${page ? `?page=${page}` : ''}`
      : null,
    fetcher,
    {
      // The header verdict and the newest timeline row are the same fact, so
      // one condition drives both: either is in flight, or neither polls.
      refreshInterval: (data) =>
        data?.health === 'running' ||
        data?.runs.some((run) => IN_FLIGHT_JOB_STATUSES.includes(run.status))
          ? MONITOR_POLL_MS
          : 0,
    },
  );
  return useSwrHelper(swr);
}

/** One run's lifecycle, counters and bounded diagnosis. */
export function useCrawlRunDetail(jobId?: number) {
  const swr = useSWR<AgencyCrawlRunDetail>(
    jobId ? `/crawler/monitoring/runs/${jobId}` : null,
    fetcher,
    {
      refreshInterval: (data) =>
        data && IN_FLIGHT_JOB_STATUSES.includes(data.status)
          ? MONITOR_POLL_MS
          : 0,
    },
  );
  return useSwrHelper(swr);
}

/** Only the parameters the operator actually set reach the URL. */
export interface AgencyTourChangeQuery {
  page?: number;
  limit?: number;
  search?: string;
  kind?: TourChangeKind;
}

function changeQuery(query: AgencyTourChangeQuery): string {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.kind) params.set('kind', query.kind);
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

/**
 * Which tours an agency's crawls created, changed or retired.
 *
 * Unpolled on purpose: a change list is a record of decisions already made,
 * and the run timeline beside it is what watches an attempt in flight.
 */
export function useAgencyTourChanges(
  agencyId: number | undefined,
  query: AgencyTourChangeQuery,
) {
  const swr = useSWR<AgencyTourChangesResponse>(
    agencyId
      ? `/crawler/monitoring/agencies/${agencyId}/tour-changes${changeQuery(query)}`
      : null,
    fetcher,
  );
  return useSwrHelper(swr);
}

/** One tour's ordered history, loaded only once its row is expanded. */
export function useTourChangeTimeline(agencyId?: number, tourId?: number) {
  const swr = useSWR<TourChangeTimelineResponse>(
    agencyId && tourId
      ? `/crawler/monitoring/agencies/${agencyId}/tours/${tourId}/changes`
      : null,
    fetcher,
  );
  return useSwrHelper(swr);
}
