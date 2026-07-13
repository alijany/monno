import { CheerioAPI } from 'cheerio';

/**
 * Resolve a recipe's `jsonLd` path (e.g. `$.offers.price`,
 * `$.itemListElement.1.name`) against the structured-data blocks of a page.
 *
 * Every `application/ld+json` script is considered, and `@graph` containers
 * are flattened into candidate roots. The first root where the whole path
 * resolves to a string/number wins — mirroring the ranked-fallback semantics
 * of field rules.
 */
export function resolveJsonLdPath(
  $: CheerioAPI,
  path: string,
): string | number | undefined {
  const segments = path
    .replace(/^\$\.?/, '')
    .split('.')
    .filter(Boolean);
  if (!segments.length) return undefined;

  for (const root of collectRoots($)) {
    const value = resolve(root, segments);
    if (typeof value === 'string' || typeof value === 'number') return value;
  }
  return undefined;
}

function collectRoots($: CheerioAPI): unknown[] {
  const roots: unknown[] = [];
  $('script[type="application/ld+json"]').each((_i, el) => {
    const text = $(el).text();
    if (!text?.trim()) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return; // Malformed structured data is common; just skip the block.
    }
    for (const block of Array.isArray(parsed) ? parsed : [parsed]) {
      roots.push(block);
      const graph = (block as { '@graph'?: unknown })?.['@graph'];
      if (Array.isArray(graph)) roots.push(...graph);
    }
  });
  return roots;
}

function resolve(root: unknown, segments: string[]): unknown {
  let current: unknown = root;
  for (const segment of segments) {
    if (current === null || typeof current !== 'object') return undefined;
    if (Array.isArray(current)) {
      const index = Number(segment);
      if (!Number.isInteger(index)) return undefined;
      current = current[index];
    } else {
      current = (current as Record<string, unknown>)[segment];
    }
  }
  return current;
}
