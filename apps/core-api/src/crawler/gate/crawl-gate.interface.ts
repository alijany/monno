import { ErrorParams } from 'src/libs/error/error.exception.coded';
import { CrawlTargetEntity } from '../targets/crawl-target.entity';

/**
 * Why a target must not run, named rather than narrated.
 *
 * The gate is asked at two doors that answer differently — one refuses an HTTP
 * request, the other cancels a queued job and writes `CrawlJobEntity.error` —
 * so it returns the parts each needs instead of a sentence only one of them can
 * use: `code` for the client to translate, `message` as the operator-facing
 * fallback that also lands in the job record.
 */
export interface CrawlBlockReason {
  code: string;
  message: string;
  params?: ErrorParams;
}

/**
 * A domain's answer to "may this target be read right now?".
 *
 * The engine knows a target; only the domain that registered it knows whether
 * the business behind it still consents, still exists, and is still allowed to
 * be read (docs/engine/e4-agency-shell.md §2.10). Registering a gate is how a
 * domain states that without the engine importing it — the arrangement
 * {@link CrawlResultSink} already uses for persistence.
 *
 * Asked at both doors a run can come through: when a job is enqueued, and again
 * by the worker before it opens a browser, so a stop recorded while a job sat in
 * the queue still lands.
 */
export interface CrawlGate {
  /**
   * Why this target must not be crawled, or `null` when nothing blocks it.
   */
  blockReason(target: CrawlTargetEntity): Promise<CrawlBlockReason | null>;
}
