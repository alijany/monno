/**
 * Pagination rule for a cheerio-based target. Stored as part of
 * {@link CheerioSiteConfig} inside `CrawlTargetEntity.config`.
 */
export interface CheerioPaginationConfig {
  /** 'none' (default, single page) | follow a next-page link | increment a URL page param. */
  mode: 'none' | 'next-link' | 'page-param';
  /** mode: 'next-link' — CSS selector for the next-page element carrying an `href`. */
  nextSelector?: string;
  /** mode: 'page-param' — URL template with a `{page}` placeholder, e.g. `https://site.tld/list?page={page}`. */
  urlTemplate?: string;
  /** mode: 'page-param' — first page number the template starts at. Default 1. */
  startPage?: number;
  /** Per-site ceiling on pages crawled per run; a run's `params.maxPages` can only lower it. */
  maxPages?: number;
}

/**
 * Typed shape a cheerio-based {@link CrawlerProvider} expects in the target's
 * free-form `CrawlTargetEntity.config` JSON. Selectors + pagination only —
 * field-level extraction stays in the subclass's `parseListPage`.
 */
export interface CheerioSiteConfig {
  /** CSS selector matching each list-item node on a listing page. */
  itemSelector: string;
  /** Extra request headers this site needs (e.g. Accept-Language, Referer). */
  headers?: Record<string, string>;
  /** Pagination rule. Omit for single-page targets. */
  pagination?: CheerioPaginationConfig;
}
