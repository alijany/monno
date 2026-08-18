import { CrawlTargetEntity } from '../targets/crawl-target.entity';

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
   * Why this target must not be crawled, in words an operator can act on, or
   * `null` when nothing blocks it.
   */
  blockReason(target: CrawlTargetEntity): Promise<string | null>;
}
