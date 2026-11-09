/**
 * Shared vocabulary for the post planner (E2-M5, `docs/engine/e2-engagement-agent.md` §8).
 *
 * Kept in one file because the status machine is referenced by the entity, the
 * dispatcher, the Bull processor, the DTOs and the panel — a planner whose
 * states are spelled slightly differently in five places is a planner that
 * double-publishes.
 */

/**
 * Lifecycle of one planned post.
 *
 * The transitions that matter:
 *   SCHEDULED --(atomic claim)--> PUBLISHING --> PUBLISHED | FAILED
 *
 * `PUBLISHING` is a *claim*, not a progress indicator: exactly one worker may
 * move a row into it, which is what stops two API replicas publishing the same
 * post. That guarantee carries real weight here because this API variant has no
 * delete-media endpoint (`docs/e2-state.md`) — a double publish is permanent,
 * public, and removable only by hand in the Instagram app.
 */
export enum ScheduledPostStatus {
  /** Composed but with no time set yet. Never picked up by the dispatcher. */
  DRAFT = 'draft',
  /** Waiting for its slot. The only status the dispatcher will claim. */
  SCHEDULED = 'scheduled',
  /** Claimed by a worker. Terminal for every other worker. */
  PUBLISHING = 'publishing',
  /** Live on Instagram; `igMediaId` and usually `permalink` are set. */
  PUBLISHED = 'published',
  /** The attempt ended without a published post. Needs a human to re-arm it. */
  FAILED = 'failed',
  /** Withdrawn by the agency before its slot. */
  CANCELED = 'canceled',
}

/** Statuses a post can still be edited, rescheduled or withdrawn from. */
export const EDITABLE_POST_STATUSES: ScheduledPostStatus[] = [
  ScheduledPostStatus.DRAFT,
  ScheduledPostStatus.SCHEDULED,
  ScheduledPostStatus.FAILED,
];

/**
 * Why a publish attempt ended without a post. Typed rather than free text
 * because the panel says something different for each one — "reconnect your
 * account" and "you hit today's limit" are different actions for the agency —
 * and because `docs/engine/e2-engagement-agent.md` §4 asks for the same typed
 * outcome taxonomy the crawler uses for health.
 */
export enum PublishFailureReason {
  FEATURE_DISABLED = 'feature_disabled',
  /** No usable Instagram connection at fire time (disconnected or swapped). */
  NO_CONNECTION = 'no_connection',
  /** The stored token was rejected by Meta — expired or revoked upstream. */
  TOKEN_INVALID = 'token_invalid',
  /** Our own 24h publish counter is at the cap. */
  QUOTA_EXCEEDED = 'quota_exceeded',
  /** Meta could not fetch (or would not accept) the media at its URL. */
  MEDIA_UNREACHABLE = 'media_unreachable',
  /** The container never reached FINISHED. */
  CONTAINER_FAILED = 'container_failed',
  /** `media_publish` itself was rejected. */
  PUBLISH_REJECTED = 'publish_rejected',
  /** The worker died mid-attempt; the outcome is genuinely unknown. */
  INTERRUPTED = 'interrupted',
  /**
   * We could not reach Instagram at all — the outbound proxy was down for
   * every attempt this post had. Distinct from `publish_rejected` and
   * `unknown` on purpose: nothing about the post is wrong, so the panel must
   * blame the server rather than the agency's content.
   */
  PROXY_UNAVAILABLE = 'proxy_unavailable',
  /**
   * The agency was suspended when the slot came round
   * (docs/engine/e4-agency-shell.md §2.10). A definite failure rather than a
   * silent skip: the post stops being due, the calendar says why, and re-arming
   * it is the agency's own act once the suspension is lifted.
   */
  AGENCY_SUSPENDED = 'agency_suspended',
  UNKNOWN = 'unknown',
}

/**
 * The only failures whose image may be swapped in place.
 *
 * Replacement is a repair, not an edit: it is offered exactly where Meta
 * refused the media itself, because that is the one case where everything the
 * agency wrote is still right and only the file is wrong. Every other failure
 * has a different remedy — reconnect, wait out the cap, look at Instagram —
 * and a definite `failed` state is what makes the swap safe at all: nothing is
 * mid-publish, so no worker can read the old URL after the row moved.
 */
export const ASSET_REPLACEABLE_FAILURE_REASONS: PublishFailureReason[] = [
  PublishFailureReason.MEDIA_UNREACHABLE,
];

/**
 * Lifecycle of one auto-reply to one comment.
 *
 * There is no `skipped`: a row exists only for a comment we decided to act on.
 * A comment that matched nothing leaves no trace — we hold no record of a
 * stranger's words we never answered, and a webhook retry simply fails to match
 * again, so not storing it costs no idempotency either.
 */
export enum CommentReplyStatus {
  /** The row is the claim. Written before the send, so a retry cannot double it. */
  PENDING = 'pending',
  SENT = 'sent',
  FAILED = 'failed',
  /** Request left our control and Meta's acceptance could not be determined. */
  UNKNOWN = 'unknown',
}

/** Where a `PublishedMediaEntity` row came from. */
export enum PublishedMediaSource {
  /** Published by this planner — the only source in v1. */
  PLANNER = 'planner',
  /** Imported from the account's existing media (deferred, see docs). */
  BACKFILL = 'backfill',
  /** Mapped by hand in the panel (deferred). */
  MANUAL = 'manual',
}

/** Bull queue that executes a claimed post. */
export const PUBLISH_POST_QUEUE = 'publish-post';

/**
 * Meta's cap: 100 API-published posts per account per rolling 24h.
 * `content_publishing_limit` reports usage but **lags** — it still read `0`
 * right after a confirmed publish (`docs/e2-state.md`), so we count our own
 * published rows and treat Meta's number as advisory only.
 */
export const PUBLISH_DAILY_CAP = 100;

/** Instagram's caption limit. */
export const CAPTION_MAX_LENGTH = 2200;

/** Storage folder for publish assets. */
export const PUBLISH_ASSET_FOLDER = 'publishing';

/**
 * The feed-image contract, read from Meta's own reference on 2026-08-16:
 * [IG User `/media`](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media)
 * gives JPEG, 8 MB, and aspect ratio 4:5 … 1.91:1, and the
 * [Content Publishing guide](https://developers.facebook.com/documentation/instagram-platform/content-publishing)
 * excludes extended JPEG formats such as MPO and JPS.
 *
 * These are rejection criteria because Meta rejects them. Width (320–1440) and
 * colour space are deliberately *not*: the same reference says Meta scales and
 * converts those itself, so refusing them here would refuse images Instagram
 * would have published. There is no transcode step in this repo (no `sharp`),
 * so what an agency picks is what Meta fetches — which is why the check has to
 * happen before the file is stored rather than at the publishing slot.
 */
export const PUBLISH_ASSET_MAX_BYTES = 8 * 1024 * 1024;

export const PUBLISH_ASSET_MIME_TYPES = ['image/jpeg'];

/** Portrait limit, 4:5. Width ÷ height, so taller than this is refused. */
export const PUBLISH_ASSET_MIN_RATIO = 4 / 5;

/** Landscape limit, 1.91:1. */
export const PUBLISH_ASSET_MAX_RATIO = 1.91;

/**
 * Both bounds are inclusive, and an exact 1080×1350 must survive being divided
 * in binary — hence the tolerance rather than a bare comparison. It is far
 * smaller than one pixel of difference at any publishable size, so it widens
 * the contract by nothing an agency could produce.
 */
const RATIO_TOLERANCE = 1e-6;

export function isPublishableRatio(width: number, height: number): boolean {
  if (!width || !height) return false;

  const ratio = width / height;

  return (
    ratio >= PUBLISH_ASSET_MIN_RATIO - RATIO_TOLERANCE &&
    ratio <= PUBLISH_ASSET_MAX_RATIO + RATIO_TOLERANCE
  );
}

/**
 * How long a claim may sit in PUBLISHING before we call it interrupted. Longer
 * than the publish service's own polling budget (15 × 2s) plus slack, so a slow
 * container is never mistaken for a dead worker.
 */
export const PUBLISH_CLAIM_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * How many times a post may be handed back to its slot after a transport
 * failure that never reached Meta, before the planner gives up and says so.
 *
 * Without a cap a permanently dead proxy would re-queue the same post every
 * minute forever and the agency would never be told. Five attempts is roughly
 * five minutes of the minutely dispatcher — long enough to ride out the
 * warm-up window after an upstream is added, short enough that a real outage
 * surfaces while the slot still matters.
 */
export const PUBLISH_MAX_TRANSPORT_ATTEMPTS = 5;

/** Guard against a stalled dispatcher publishing a week of backlog at once. */
export const PUBLISH_DISPATCH_BATCH = 20;

/**
 * Composing happens in Tehran time even when the browser is elsewhere: agencies
 * mean "9pm Tehran", and a post that goes out at 9pm Toronto is a wrong post.
 * Storage is always UTC; this is a presentation and parsing anchor only.
 */
export const PLANNER_TIMEZONE = 'Asia/Tehran';

// --- comment auto-reply (E2-M5.1) ------------------------------------------

/** Bull queue that evaluates one incoming comment against its post's rule. */
export const COMMENT_REPLY_QUEUE = 'instagram-comment';

/**
 * A trigger word is a word, not a paragraph. Short enough that an agency puts it
 * in the caption ("زیر پست بنویسید: اطلاعات") and a commenter can type it.
 */
export const AUTO_REPLY_KEYWORD_MAX_LENGTH = 40;

/**
 * The DM body the agency writes. Instagram truncates long DMs around 1000
 * characters and the disclosure is appended to whatever is here, so the budget
 * is set below the platform limit rather than at it.
 */
export const AUTO_REPLY_MESSAGE_MAX_LENGTH = 900;

/**
 * Appended to every automated reply, by the send path, unremovably.
 *
 * Meta requires automation disclosure at the start of a conversation
 * (`docs/engine/e2-engagement-agent.md` §2) — and a private reply *is* the start
 * of one. It is not an agency-editable field for the same reason the numeric
 * guard is not a prompt: a compliance rule enforced by copy is a rule that is
 * one careless edit away from being gone.
 */
export const AUTO_REPLY_DISCLOSURE =
  'Automated reply · message us to talk to a person.';

/**
 * Meta's cap on private replies to posts/reels: 750 per hour per account
 * (engine doc §2). Guarded by counting our own rows, the same way the publish
 * quota is — for the same reason: Meta's own counters lag.
 */
export const AUTO_REPLY_HOURLY_CAP = 750;

/**
 * A comment may be privately replied to exactly once, within 7 days of it being
 * left (engine doc §2). Past that Meta refuses, so we refuse first and record
 * why rather than spending a call to be told no.
 */
export const PRIVATE_REPLY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
