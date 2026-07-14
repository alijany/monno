import { load } from 'cheerio';

/** Attributes that can carry extractable values — everything else is noise. */
const KEPT_ATTR_PATTERN =
  /^(data-|aria-label$|datetime$|alt$|title$|href$|src$)/;

/** Default LLM input budget in characters (~25-40k tokens for Persian text). */
const DEFAULT_MAX_CHARS = 80_000;

/**
 * Condense fetched HTML into the compact representation the ground-truth
 * LLM labels (§6 of the engine design: trimmed HTML on the http path;
 * accessibility snapshots arrive with the browser engine in M6).
 *
 * Keeps: body text structure, `application/ld+json` blocks (recipes have
 * jsonLd fallback rules, so the labeler must see the same data), and the
 * attribute classes recipes extract from (data-*, datetime, alt, title,
 * href/src). Drops: scripts, styles, svg/iframes, comments, head, and all
 * other attributes — including class/id, which are selector plumbing the
 * labeler must not need.
 */
export function trimHtmlForLlm(
  html: string,
  maxChars: number = DEFAULT_MAX_CHARS,
): string {
  const $ = load(html);

  // Preserve structured data before stripping scripts.
  const jsonLdBlocks = $('script[type="application/ld+json"]')
    .map((_i, el) => $(el).text().trim())
    .get()
    .filter((text) => text.length > 0);

  $(
    'script, style, link, noscript, svg, iframe, canvas, video, audio',
  ).remove();
  // Comments (incl. conditional ones) — walk and drop.
  $('*')
    .contents()
    .each((_i, node) => {
      if (node.type === 'comment') $(node).remove();
    });

  $('*').each((_i, el) => {
    if (el.type !== 'tag') return;
    for (const name of Object.keys(el.attribs ?? {})) {
      if (!KEPT_ATTR_PATTERN.test(name)) delete el.attribs[name];
    }
  });

  const body = ($('body').html() ?? $.html())
    .replace(/\s*\n\s*/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n');

  const jsonLd = jsonLdBlocks.length
    ? `\n<!-- structured data (ld+json) -->\n${jsonLdBlocks.join('\n')}`
    : '';

  const combined = body + jsonLd;
  if (combined.length <= maxChars) return combined;
  // Truncate the markup, never the structured data — it's small and dense.
  const budget = Math.max(maxChars - jsonLd.length, 1000);
  return `${body.slice(0, budget)}\n<!-- truncated -->${jsonLd}`;
}
