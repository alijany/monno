import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import {
  deleteFetcher,
  fetcher,
  patchFetcher,
  postFetcher,
  putFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AuthView,
  BrowserHealth,
  CreateAgencyChannelDto,
  CreateAgencyDto,
  CreateCrawlTargetDto,
  CreateRecipeDto,
  CrawlJob,
  CrawlJobsResponse,
  CrawlSchedule,
  CrawlTarget,
  CreateJobDto,
  LinkableAgency,
  MetricsSnapshot,
  PilotAgency,
  PilotAgencyChannel,
  ProviderMetadata,
  RecipeStatus,
  RecipeVersion,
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

// --- agency + channel (used by the "add test target" wizard) ----------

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

/** Agencies that signed themselves up, for attaching a target to a real one. */
export function useLinkableAgencies() {
  const swr = useSWR<{ items: LinkableAgency[] }>('/agencies', fetcher);
  return useSwrHelper(swr);
}

/**
 * Attach a target to an agency's **existing** website channel, rather than
 * minting a new agency + channel. This is the only correct path for a
 * self-registered agency: their `optIn` is a consent record we must read, never
 * one the crawler side may create on their behalf.
 */
export function linkChannelToTarget(channelId: number, crawlTargetId: number) {
  return patchFetcher<{ crawlTargetId: number }, PilotAgencyChannel>(
    `/agencies/channels/${channelId}`,
    { arg: { crawlTargetId } },
  );
}

// --- extraction recipes (used by the "add test target" wizard) --------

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
 * fetch — mirrors ai-tasks' conditional-refreshInterval pattern, applied to
 * a list instead of a single resource so no per-row hook is needed.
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

export function useBrowserStatus() {
  const swr = useSWR<BrowserHealth>('/crawler/targets/browser', fetcher, {
    refreshInterval: 30_000,
  });
  return useSwrHelper(swr);
}

// --- resource metrics (capacity model) --------------------------------

export function useCrawlerMetrics() {
  const swr = useSWR<MetricsSnapshot>('/crawler/metrics', fetcher, {
    refreshInterval: 5_000,
  });
  return useSwrHelper(swr);
}

// --- auth (interactive OTP) -------------------------------------------

export function useTargetAuth(targetId?: number) {
  const swr = useSWR<AuthView>(
    targetId ? `/crawler/targets/${targetId}/auth` : null,
    fetcher,
  );
  return useSwrHelper(swr);
}

export function useStartLogin(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/targets/${targetId}/auth/start`,
    postFetcher<{ phone: string }, AuthView>,
  );
  return useSwrMutationHelper(swr);
}

export function useVerifyOtp(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/targets/${targetId}/auth/verify`,
    postFetcher<{ otp: string }, AuthView>,
  );
  return useSwrMutationHelper(swr);
}

export function useLogoutTarget(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/targets/${targetId}/auth/logout`,
    postFetcher<undefined, AuthView>,
  );
  return useSwrMutationHelper(swr);
}

export function useReconcileSession(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/targets/${targetId}/auth/reconcile`,
    postFetcher<undefined, AuthView>,
  );
  return useSwrMutationHelper(swr);
}

/** Hard-reset the persisted browser profile (destroys Camoufox profile/cookies). */
export function useResetSession(targetId: number) {
  const swr = useSWRMutation(
    `/crawler/targets/${targetId}/auth/reset`,
    postFetcher<undefined, AuthView>,
  );
  return useSwrMutationHelper(swr);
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

export function useCrawlJobs(targetId?: number) {
  const query = targetId ? `?targetId=${targetId}&limit=10` : '?limit=10';
  const swr = useSWR<CrawlJobsResponse>(`/crawler/jobs${query}`, fetcher);
  return useSwrHelper(swr);
}

/** Single job with its full debug trace (GET /crawler/jobs/:id). */
export function useCrawlJob(jobId?: number) {
  const swr = useSWR<CrawlJob>(
    jobId ? `/crawler/jobs/${jobId}` : null,
    fetcher,
  );
  return useSwrHelper(swr);
}
