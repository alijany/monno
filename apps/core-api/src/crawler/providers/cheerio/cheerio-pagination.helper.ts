import { CheerioAPI } from 'cheerio';
import { CheerioSiteConfig } from './cheerio-site-config.interface';

/**
 * Resolve the URL of the next listing page, or `undefined` if there is none
 * (single-page target, no `pagination` configured, no next link found, or no
 * URL template). Pure function — no I/O, no mutation of `$`.
 */
export function resolveNextPageUrl(
  currentUrl: string,
  $: CheerioAPI,
  config: CheerioSiteConfig,
  pageNumber: number,
): string | undefined {
  const pagination = config.pagination;
  if (!pagination || pagination.mode === 'none') return undefined;

  if (pagination.mode === 'next-link') {
    const href = pagination.nextSelector
      ? $(pagination.nextSelector).attr('href')
      : undefined;
    return href ? new URL(href, currentUrl).toString() : undefined;
  }

  // pagination.mode === 'page-param'
  if (!pagination.urlTemplate) return undefined;
  return pagination.urlTemplate.replace('{page}', String(pageNumber + 1));
}
