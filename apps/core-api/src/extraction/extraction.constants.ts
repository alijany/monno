/**
 * Bull queue for AI recipe generation/repair jobs. Deliberately separate from
 * the crawl queue so AI latency/cost and crawl throughput scale independently
 * (see docs/engine/e1-extraction-engine.md §9.3).
 */
export const EXTRACTION_AI_QUEUE = 'extraction-ai';

/** Named job on {@link EXTRACTION_AI_QUEUE}: M3 recipe validation run. */
export const VALIDATE_RECIPE_JOB = 'validate-recipe';

/**
 * The single provider `siteKey` shared by every agency-website target. One
 * generic recipe executor serves N agency sites; each site is its own
 * `CrawlTargetEntity` row carrying its recipe reference.
 */
export const AGENCY_SITE_KEY = 'agency-site';
