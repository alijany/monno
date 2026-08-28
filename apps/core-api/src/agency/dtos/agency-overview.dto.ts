import { CrawlJobStats } from 'src/crawler/jobs/crawl-job.entity';
import { AgencyStatus } from '../agency.constants';

/**
 * How automatic reading of the agency's own website currently stands, in the
 * seven answers an agency can act on.
 *
 * Deliberately not the crawl job's status, the target's status or the review
 * state: those are three internal machines, and an agency asking "are my tours
 * being kept up to date?" needs one answer, not three vocabularies. Everything
 * behind it — target ids, job ids, recipes, selectors, the failure text — stays
 * on the operator's side of this DTO.
 *
 * - `awaiting_setup` — we have the address but automatic reading cannot run
 *   yet (not linked, or linked with nothing scheduled). Ours to finish.
 * - `paused` — it *could* run and is stopped; `pauseReason` says by what.
 * - `never_run` — set up and due, but nothing has read the site yet.
 * - `queued` / `running` — an attempt is in flight right now.
 * - `healthy` — the last attempt read the site.
 * - `failed` — the last attempt did not.
 */
export type AgencyWebsiteSyncState =
  | 'awaiting_setup'
  | 'paused'
  | 'never_run'
  | 'queued'
  | 'running'
  | 'healthy'
  | 'failed';

/**
 * Who stopped the reading, bounded to what the agency can do something about:
 * `agency` (their account is suspended — the stop they cannot lift here),
 * `consent` (they withdrew permission, and can grant it again), `operations`
 * (we stopped it on our side).
 */
export type AgencyWebsitePauseReason = 'agency' | 'consent' | 'operations';

/** What the last completed read did to the agency's tours. */
export interface AgencyWebsiteSyncResult {
  /** Tours seen on the site during that run. */
  found: number;
  created: number;
  updated: number;
  /** Seen and unchanged — not a problem, and not the same as skipped. */
  unchanged: number;
  /** Seen but unusable: nothing stable to recognise the tour by. */
  rejected: number;
  /** Missing once; still listed while we check again. */
  candidateRemoved: number;
  /** Missing twice; taken off the public listing. */
  removed: number;
  /** Found again after having gone missing. */
  reactivated: number;
}

export interface AgencyWebsiteSync {
  state: AgencyWebsiteSyncState;
  /** Only with `paused`. */
  pauseReason?: AgencyWebsitePauseReason;
  /**
   * When we last *tried*, successful or not. Kept apart from
   * {@link lastSuccessfulAt} so a newer failure can never be read as a newer
   * read — the exact confusion a single "last crawled" timestamp creates.
   */
  lastAttemptAt?: string;
  lastSuccessfulAt?: string;
  /**
   * Only while a schedule is enabled *and* nothing is stopping it. A paused
   * sync promises no next run: the cron may still be registered, but the run
   * it enqueues is refused before it reads anything.
   */
  nextRunAt?: string;
  /** Only for a *completed* attempt: a failed run has nothing to report. */
  latestResult?: AgencyWebsiteSyncResult;
}

/**
 * The agency's tours in the four numbers they act on, plus the two that say
 * where they came from.
 *
 * These overlap by design, and their names say how: `needsAttention` is a
 * quality subset of `readyForListing`, not a separate pile, while
 * `fromWebsite` + `manual` partition it by provenance.
 */
export interface AgencyTourCounts {
  /** Tours nothing about the tour itself keeps off the public listing. */
  readyForListing: number;
  /** Of those, the ones actually out there — which needs an active agency. */
  publiclyListed: number;
  /** Ready but missing a date, a price or a photo (the `MyTour` quality rule). */
  needsAttention: number;
  fromWebsite: number;
  manual: number;
  /** Ready, but we did not find them on the site last time we looked. */
  awaitingSourceConfirmation: number;
}

/**
 * One honest answer to "how is my account doing?" (E4-4), for the agency's own
 * dashboard. Always 200: no agency yet is an ordinary point in setup, the same
 * rule `/agencies/me` and `/tours/me` follow.
 */
export interface MyAgencyOverviewResponse {
  agencyStatus: AgencyStatus | null;
  tours: AgencyTourCounts;
  websiteSync: AgencyWebsiteSync | null;
}

/** Before an agency exists: real zeroes, not absent fields. */
export const EMPTY_AGENCY_OVERVIEW: MyAgencyOverviewResponse = {
  agencyStatus: null,
  tours: {
    readyForListing: 0,
    publiclyListed: 0,
    needsAttention: 0,
    fromWebsite: 0,
    manual: 0,
    awaitingSourceConfirmation: 0,
  },
  websiteSync: null,
};

/**
 * A completed run's counters, zero-filled.
 *
 * The legacy `skipped` total is deliberately not used as a fallback for
 * `unchanged`: it is `unchanged` plus `rejected` added together, and splitting
 * it back would invent a number the run never measured.
 */
export function toAgencyWebsiteSyncResult(
  stats: CrawlJobStats | undefined,
): AgencyWebsiteSyncResult {
  return {
    found: stats?.found ?? 0,
    created: stats?.created ?? 0,
    updated: stats?.updated ?? 0,
    unchanged: stats?.unchanged ?? 0,
    rejected: stats?.rejected ?? 0,
    candidateRemoved: stats?.candidateRemoved ?? 0,
    removed: stats?.removed ?? 0,
    reactivated: stats?.reactivated ?? 0,
  };
}
