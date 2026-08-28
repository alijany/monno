import { AgencyStatus } from './agency/agency.types';

/**
 * The front door's read model (E4-4), mirroring `GET /agencies/me/overview`.
 *
 * Counts are server-owned facts. The panel never derives them from a loaded
 * `/tours/me` page — that list is filtered, paged and capped, so anything
 * counted from it would disagree with the public listing the moment an agency
 * had more tours than one screen.
 */

/**
 * Where automatic reading of the agency's own website stands, in the seven
 * answers they can act on. One vocabulary, not the three internal machines
 * (channel review, target, job) behind it.
 */
export type WebsiteSyncState =
  | 'awaiting_setup'
  | 'paused'
  | 'never_run'
  | 'queued'
  | 'running'
  | 'healthy'
  | 'failed';

/** Who stopped the reading — only the stops the agency can be told about. */
export type WebsitePauseReason = 'agency' | 'consent' | 'operations';

/** What the last *completed* read did to the agency's tours. */
export interface WebsiteSyncResult {
  found: number;
  created: number;
  updated: number;
  unchanged: number;
  rejected: number;
  candidateRemoved: number;
  removed: number;
  reactivated: number;
}

export interface WebsiteSync {
  state: WebsiteSyncState;
  /** Only with `paused`. */
  pauseReason?: WebsitePauseReason;
  /**
   * The last attempt whatever became of it — deliberately apart from
   * {@link lastSuccessfulAt}, so a newer failure can never be read as a newer
   * successful read.
   */
  lastAttemptAt?: string;
  lastSuccessfulAt?: string;
  nextRunAt?: string;
  /** Only for a completed attempt: a failed run has nothing to report. */
  latestResult?: WebsiteSyncResult;
}

/**
 * The agency's tours in the numbers they act on. These overlap by design:
 * `needsAttention` is a quality subset of `readyForListing`, `fromWebsite` +
 * `manual` partition it, and `awaitingSourceConfirmation` counts rows that are
 * still ready and still listed.
 */
export interface AgencyTourCounts {
  readyForListing: number;
  publiclyListed: number;
  needsAttention: number;
  fromWebsite: number;
  manual: number;
  awaitingSourceConfirmation: number;
}

export interface MyAgencyOverview {
  agencyStatus: AgencyStatus | null;
  tours: AgencyTourCounts;
  /** `null` when no website channel exists — including a recorded "we have none". */
  websiteSync: WebsiteSync | null;
}

/**
 * Tone per sync state — the only thing about a state that isn't language. The
 * wording lives in `dashboard.home.sync` in the message catalogs, the same
 * split `websiteStateTone` uses.
 *
 * `awaiting_setup` is informational rather than a warning: it is our work in
 * the queue, not something the agency has to fix.
 */
export const websiteSyncTone: Record<WebsiteSyncState, string> = {
  awaiting_setup: 'bg-sky-50 text-sky-700 ring-sky-100',
  paused: 'bg-slate-50 text-slate-600 ring-slate-200',
  never_run: 'bg-slate-50 text-slate-600 ring-slate-200',
  queued: 'bg-amber-50 text-amber-700 ring-amber-100',
  running: 'bg-sky-50 text-sky-700 ring-sky-100',
  healthy: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  failed: 'bg-red-50 text-red-700 ring-red-100',
};
