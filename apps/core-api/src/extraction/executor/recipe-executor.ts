import { createHash } from 'crypto';
import { CheerioAPI, load } from 'cheerio';
import {
  CrawlFailureClass,
  CrawlFailureRecord,
  CrawlFieldHealth,
  CrawlIncompleteReason,
  CrawlRunHealthReport,
} from 'src/crawler/jobs/crawl-health.types';
import {
  RawCrawlItem,
  RecordStepFn,
} from 'src/crawler/providers/crawler-provider.interface';
import {
  Recipe,
  RecipeFieldRule,
  RecipeFieldSpec,
  RecipeIdentityStrategy,
  RecipeNavigateRule,
  RecipeRepeatedGroup,
} from '../recipe/recipe.types';
import { applyTransforms } from '../transforms/transform.library';
import { resolveJsonLdPath } from './json-ld.helper';

/** Fetch port — the provider wires this to the cheerio HTTP client. */
export interface RecipePageFetcher {
  fetch(url: string): Promise<{ html: string; status: number; url: string }>;
}

export interface RecipeExecutorOptions {
  /** Origin anchor; entrypoints and same-site checks resolve against it. */
  baseUrl: string;
  /** Stamped onto failure records so repair prompts cite the right version. */
  recipeVersion?: number;
  /** Per-run overrides (job params), never above the recipe's own limits. */
  maxUrls?: number;
  maxDepth?: number;
  /** Debug breadcrumbs (engine debug mode / dev harness). */
  recordStep?: RecordStepFn;
  /** Once aborted, no further page is fetched; the provider discards the run. */
  signal?: AbortSignal;
}

export interface RecipeRunResult {
  items: RawCrawlItem[];
  health: CrawlRunHealthReport;
}

interface QueueEntry {
  url: string;
  pageType: string;
  depth: number;
}

interface FieldStats {
  attempted: number;
  matched: number;
  filled: number;
  transformFailed: number;
}

/** Outcome of running one field's ranked rules against a page (or scope node). */
interface FieldOutcome {
  value?: unknown;
  matched: boolean;
  transformFailed: boolean;
  evidence: string;
}

/** A DOM sub-tree a repeated group's field selectors resolve within. */
type ScopeNode = ReturnType<CheerioAPI>;

/**
 * The Recipe DSL interpreter (E1-9): BFS over the recipe's page-type graph
 * on the plain-HTTP/cheerio path, with a visited set for cycle safety,
 * depth/URL limits, per-field health accounting, and typed failure records —
 * one generic executor serving every agency site (§4 of the engine design).
 *
 * Failure semantics: a broken page or field never aborts the run; it becomes
 * a scoped {@link CrawlFailureRecord} so drift detection (M5) can hand the
 * AI exactly the rule that broke. Only a run that fetches zero pages is a
 * hard error (the provider throws).
 *
 * Because a partial run still returns items, the run also reports whether its
 * traversal was **complete** (`CrawlTraversal`). Only this layer knows
 * that: it queued the URLs, hit the limits and watched the fetches fail. A
 * sink may read absence as removal only when it was. Field-level gaps do not
 * count — a page we read and could not parse is still a page we reached.
 */
export class RecipeExecutor {
  private readonly visited = new Set<string>();
  private readonly queue: QueueEntry[] = [];
  private readonly items: RawCrawlItem[] = [];
  private readonly seenIds = new Set<string>();
  private readonly fieldStats = new Map<string, FieldStats>();
  private readonly failures = new Map<string, CrawlFailureRecord>();
  private readonly pagesByType: Record<string, number> = {};
  private readonly incomplete = new Set<CrawlIncompleteReason>();
  private readonly paginateCounts = new Map<string, number>();
  private readonly navMatches = new Map<
    string,
    {
      rule: RecipeNavigateRule;
      pageType: string;
      pages: number;
      matches: number;
    }
  >();
  private pagesFetched = 0;
  private pagesFailed = 0;

  constructor(
    private readonly fetcher: RecipePageFetcher,
    private readonly recipe: Recipe,
    private readonly opts: RecipeExecutorOptions,
  ) {}

  async run(): Promise<RecipeRunResult> {
    const maxUrls = Math.min(
      this.recipe.limits.maxUrls,
      this.opts.maxUrls ?? Infinity,
    );
    const maxDepth = Math.min(
      this.recipe.limits.maxDepth,
      this.opts.maxDepth ?? Infinity,
    );
    const delayMs = this.recipe.politeness.crawlDelayMs;

    for (const entry of this.recipe.entrypoints) {
      this.enqueue(entry.url, entry.pageType, 0, this.opts.baseUrl);
    }

    let fetchAttempts = 0;
    while (
      this.queue.length > 0 &&
      fetchAttempts < maxUrls &&
      !this.opts.signal?.aborted
    ) {
      const page = this.queue.shift()!;
      if (fetchAttempts > 0 && delayMs > 0) await sleep(delayMs);
      fetchAttempts += 1;
      await this.visit(page, maxDepth);
    }

    // Whatever is still queued was never fetched: the run saw a subset of the
    // site, so a tour it did not emit is not evidence the tour is gone.
    if (this.queue.length > 0) {
      this.incomplete.add(CrawlIncompleteReason.LIMIT_TRUNCATED);
    }

    await this.opts.recordStep?.({
      name: 'run:summary',
      info: `${this.pagesFetched} pages, ${this.items.length} items, ${this.failures.size} failure kind(s)`,
    });

    this.assertFillRates();
    this.detectStarvedNavigation();

    return { items: this.items, health: this.buildHealth() };
  }

  private async visit(page: QueueEntry, maxDepth: number): Promise<void> {
    let html: string;
    let finalUrl = page.url;
    try {
      const res = await this.fetcher.fetch(page.url);
      html = res.html;
      finalUrl = res.url || page.url;
    } catch (err) {
      this.pagesFailed += 1;
      this.incomplete.add(CrawlIncompleteReason.PAGE_FAILED);
      const status = (err as { context?: { status?: number } })?.context
        ?.status;
      const blocked = status === 401 || status === 403 || status === 429;
      this.recordFailure({
        class: blocked
          ? CrawlFailureClass.FETCH_BLOCKED
          : CrawlFailureClass.FETCH_FAILED,
        pageType: page.pageType,
        url: page.url,
        evidence: err instanceof Error ? err.message : String(err),
      });
      await this.opts.recordStep?.({
        name: 'fetch:error',
        url: page.url,
        info: err instanceof Error ? err.message : String(err),
        level: 'error',
      });
      return;
    }

    // Links, identities and images resolve against the URL the page really
    // came from. A redirect off the site is not a page of this site: reading
    // it would let one redirect widen the traversal the recipe was scoped to.
    const landed = safeUrl(finalUrl);
    if (!landed || !this.isSameSite(landed)) {
      this.pagesFailed += 1;
      this.incomplete.add(CrawlIncompleteReason.PAGE_FAILED);
      this.recordFailure({
        class: CrawlFailureClass.FETCH_FAILED,
        pageType: page.pageType,
        url: page.url,
        evidence: `redirected off-site to ${finalUrl}`,
      });
      return;
    }
    // The canonical form is now known too, so a later link to it is the
    // same page rather than a second fetch of it.
    this.visited.add(normalizeUrl(landed));

    this.pagesFetched += 1;
    this.pagesByType[page.pageType] =
      (this.pagesByType[page.pageType] ?? 0) + 1;

    const $ = load(html);
    const pageType = this.recipe.pageTypes[page.pageType];

    const failedDetect = pageType.detect.find(
      (rule) => $(rule.selector).length < rule.min,
    );
    if (failedDetect) {
      this.incomplete.add(CrawlIncompleteReason.PAGE_FAILED);
      this.recordFailure({
        class: CrawlFailureClass.DETECT_FAILED,
        pageType: page.pageType,
        url: finalUrl,
        evidence: `"${failedDetect.selector}" matched ${
          $(failedDetect.selector).length
        } < min ${failedDetect.min}`,
      });
      await this.opts.recordStep?.({
        name: 'detect:failed',
        url: finalUrl,
        info: `expected ${page.pageType}`,
        level: 'warn',
      });
      return;
    }

    this.navigate($, page, finalUrl, maxDepth);

    if (pageType.fields && Object.keys(pageType.fields).length > 0) {
      await this.extractItem($, page.pageType, finalUrl);
    }

    await this.opts.recordStep?.({
      name: 'page:done',
      url: finalUrl,
      info: `${page.pageType} depth=${page.depth}`,
    });
  }

  private navigate(
    $: CheerioAPI,
    page: QueueEntry,
    pageUrl: string,
    maxDepth: number,
  ): void {
    const pageType = this.recipe.pageTypes[page.pageType];
    for (const rule of pageType.navigate) {
      const ruleId = rule.id ?? `${rule.op}:${rule.selector}`;
      const urls = $(rule.selector)
        .map((_i, el) => $(el).attr(rule.attr))
        .get()
        .filter((href): href is string => !!href);

      if (rule.op === 'follow') {
        const tally = this.navMatches.get(ruleId) ?? {
          rule,
          pageType: page.pageType,
          pages: 0,
          matches: 0,
        };
        tally.pages += 1;
        tally.matches += urls.length;
        this.navMatches.set(ruleId, tally);

        if (page.depth >= maxDepth) {
          if (urls.length) {
            this.incomplete.add(CrawlIncompleteReason.LIMIT_TRUNCATED);
          }
          continue;
        }
        for (const href of urls) {
          this.enqueue(href, rule.to!, page.depth + 1, pageUrl);
        }
        continue;
      }

      // paginate: chain to the next page of the same page type without
      // consuming depth; capped per rule so a circular "next" can't run away.
      const next = urls[0];
      if (!next) continue;
      const used = this.paginateCounts.get(ruleId) ?? 0;
      if (used >= rule.maxPages) {
        // A next link we refuse to follow means the listing continues past
        // where we stopped reading it.
        this.incomplete.add(CrawlIncompleteReason.LIMIT_TRUNCATED);
        continue;
      }
      if (this.enqueue(next, page.pageType, page.depth, pageUrl)) {
        this.paginateCounts.set(ruleId, used + 1);
      }
    }
  }

  /** Resolve + normalize + same-site check + visited set. True if queued. */
  private enqueue(
    href: string,
    pageType: string,
    depth: number,
    fromUrl: string,
  ): boolean {
    let url: URL;
    try {
      url = new URL(href, fromUrl);
    } catch {
      return false;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (!this.isSameSite(url)) return false;

    const normalized = normalizeUrl(url);
    if (this.visited.has(normalized)) return false;

    this.visited.add(normalized);
    this.queue.push({ url: normalized, pageType, depth });
    return true;
  }

  private isSameSite(url: URL): boolean {
    const strip = (host: string) => host.replace(/^www\./, '');
    return strip(url.host) === strip(new URL(this.opts.baseUrl).host);
  }

  private async extractItem(
    $: CheerioAPI,
    pageTypeName: string,
    pageUrl: string,
  ): Promise<void> {
    const pageType = this.recipe.pageTypes[pageTypeName];
    const data: Record<string, unknown> = {};
    let dropped = false;

    for (const [fieldName, spec] of Object.entries(pageType.fields!)) {
      const stats = this.statsFor(fieldName);
      stats.attempted += 1;

      const outcome = this.extractField($, spec, pageUrl);
      if (outcome.matched) stats.matched += 1;
      if (outcome.transformFailed) stats.transformFailed += 1;

      if (outcome.value !== undefined) {
        stats.filled += 1;
        data[fieldName] = outcome.value;
        continue;
      }

      // Explicit unknown for optional fields; required failures drop the
      // item and leave a rule-scoped failure record (never guessed).
      if (spec.required) {
        dropped = true;
        this.recordFailure({
          class: outcome.matched
            ? CrawlFailureClass.FIELD_INVALID
            : CrawlFailureClass.FIELD_MISSING,
          pageType: pageTypeName,
          field: fieldName,
          url: pageUrl,
          evidence: outcome.evidence,
        });
      }
    }

    if (dropped) return;

    const externalId = this.resolveIdentity(
      $,
      pageType.identity!,
      pageUrl,
      data,
    );
    if (!externalId) {
      // The item exists on the site but cannot be matched to a stored row, so
      // its stored counterpart would look unseen through no fault of its own.
      this.incomplete.add(CrawlIncompleteReason.IDENTITY_REJECTED);
      this.recordFailure({
        class: CrawlFailureClass.FIELD_MISSING,
        pageType: pageTypeName,
        field: 'identity',
        url: pageUrl,
        evidence: 'no identity strategy produced an id',
      });
      return;
    }
    if (this.seenIds.has(externalId)) return;
    this.seenIds.add(externalId);

    if (pageType.variants) {
      const variants = this.extractGroup(
        $,
        'variants',
        pageType.variants,
        pageUrl,
      );
      if (variants.length) data.variants = variants;
    }
    if (pageType.departures) {
      // A date is the departure's identity: a node without a parsed one is
      // dropped, and a page that repeats its date picker (mobile + desktop)
      // still offers each date once.
      const dates = new Set<unknown>();
      const departures = this.extractGroup(
        $,
        'departures',
        pageType.departures,
        pageUrl,
        ({ departureDate }) => {
          if (!departureDate || dates.has(departureDate)) return false;
          dates.add(departureDate);
          return true;
        },
      );
      if (departures.length) data.departures = departures;
    }

    this.items.push({
      externalId,
      sourceUrl: pageUrl,
      data,
      raw: { pageType: pageTypeName, recipeVersion: this.opts.recipeVersion },
    });
    await this.opts.recordStep?.({
      name: 'extract:item',
      url: pageUrl,
      info: `${externalId} (${Object.keys(data).length} fields)`,
    });
  }

  private extractField(
    $: CheerioAPI,
    spec: RecipeFieldSpec,
    pageUrl: string,
    scope?: ScopeNode,
  ): FieldOutcome {
    let matched = false;
    let transformFailed = false;
    const attempts: string[] = [];

    for (const rule of spec.rules) {
      const result = this.applyFieldRule($, rule, spec, pageUrl, scope);
      attempts.push(result.note);
      if (result.matched) matched = true;
      if (result.matched && result.value === undefined) transformFailed = true;
      if (result.value !== undefined) {
        return { value: result.value, matched, transformFailed, evidence: '' };
      }
    }
    return { matched, transformFailed, evidence: attempts.join(' | ') };
  }

  /**
   * DSL v2 repeated-group extraction (M2.5): a list of rows (hotel options,
   * departure dates) from one page. Each `scope` node is extracted
   * independently with scope-relative selectors; a node where no field matches
   * is a header/spacer and dropped silently, so its empty cells never pollute
   * fill-rate health. Per-field health is namespaced `<group>.<field>` for M5
   * drift detection, and counts the nodes `keep` then drops.
   */
  private extractGroup(
    $: CheerioAPI,
    name: 'variants' | 'departures',
    group: RecipeRepeatedGroup,
    pageUrl: string,
    keep: (row: Record<string, unknown>) => boolean = () => true,
  ): Record<string, unknown>[] {
    const rows: Record<string, unknown>[] = [];
    $(group.scope).each((_i, node) => {
      const scope = $(node);
      const outcomes: { field: string; outcome: FieldOutcome }[] = [];
      let anyMatched = false;
      for (const [field, spec] of Object.entries(group.fields)) {
        const outcome = this.extractField($, spec, pageUrl, scope);
        outcomes.push({ field, outcome });
        if (outcome.matched) anyMatched = true;
      }
      if (!anyMatched) return;

      const row: Record<string, unknown> = {};
      for (const { field, outcome } of outcomes) {
        const stats = this.statsFor(`${name}.${field}`);
        stats.attempted += 1;
        if (outcome.matched) stats.matched += 1;
        if (outcome.transformFailed) stats.transformFailed += 1;
        if (outcome.value !== undefined) {
          stats.filled += 1;
          row[field] = outcome.value;
        }
      }
      if (!keep(row)) return;
      row.sortOrder = rows.length;
      rows.push(row);
    });
    return rows;
  }

  private applyFieldRule(
    $: CheerioAPI,
    rule: RecipeFieldRule,
    spec: RecipeFieldSpec,
    pageUrl: string,
    scope?: ScopeNode,
  ): { value?: unknown; matched: boolean; note: string } {
    if ('const' in rule) {
      return { value: rule.const, matched: true, note: 'const' };
    }

    // A rule's regex is part of *finding* the value (e.g. picking "6 شب"
    // out of a title): no regex match = the rule didn't match. `matched`
    // with an undefined value is reserved for a found value the transforms
    // or type gate rejected — that distinction is what routes FIELD_MISSING
    // vs FIELD_INVALID in the failure contract.
    const applyRegex = (raw: string | number): string | number | undefined => {
      if (!rule.regex) return raw;
      const match = String(raw).match(new RegExp(rule.regex));
      return match ? match[1] ?? match[0] : undefined;
    };
    const refine = (found: string | number): unknown => {
      const transformed = applyTransforms(found, rule.transform, { pageUrl });
      if (transformed === null) return undefined;
      return this.checkType(
        transformed,
        spec.type === 'string[]' ? 'string' : spec.type,
      );
    };

    if ('jsonLd' in rule) {
      const raw = resolveJsonLdPath($, rule.jsonLd);
      if (raw === undefined || raw === '') {
        return { matched: false, note: `jsonLd ${rule.jsonLd}: no match` };
      }
      const found = applyRegex(raw);
      if (found === undefined) {
        return {
          matched: false,
          note: `jsonLd ${rule.jsonLd}: regex no-match`,
        };
      }
      const value = refine(found);
      return {
        value,
        matched: true,
        note: `jsonLd ${rule.jsonLd}: ${
          value === undefined ? 'invalid' : 'ok'
        }`,
      };
    }

    // Repeated groups scope CSS selectors to their node (jsonLd stays page-wide,
    // since ld+json lives once per page, not per DOM sub-tree). The node itself
    // is a candidate only when no descendant matches, so a value carried on the
    // scope node (a date card's `data-date`) is reachable.
    const within = scope?.find(rule.selector);
    const elements = !scope
      ? $(rule.selector)
      : within!.length
      ? within!
      : scope.filter(rule.selector);
    if (elements.length === 0) {
      return { matched: false, note: `"${rule.selector}": no match` };
    }

    const rawOf = (el: unknown): string =>
      (rule.attr
        ? $(el as never).attr(rule.attr) ?? ''
        : $(el as never).text()
      ).trim();

    if (rule.many) {
      const values = elements
        .map((_i, el) => rawOf(el))
        .get()
        .filter((raw) => raw.length > 0)
        .map((raw) => applyRegex(raw))
        .filter((found): found is string | number => found !== undefined)
        .map((found) => refine(found))
        .filter((v): v is string => typeof v === 'string');
      const unique = [...new Set(values)];
      return {
        value: unique.length ? unique : undefined,
        matched: true,
        note: `"${rule.selector}" many: ${unique.length}`,
      };
    }

    const raw = rawOf(elements.first());
    if (!raw) {
      return { matched: false, note: `"${rule.selector}": empty` };
    }
    const found = applyRegex(raw);
    if (found === undefined) {
      return { matched: false, note: `"${rule.selector}": regex no-match` };
    }
    const value = refine(found);
    return {
      value,
      matched: true,
      note: `"${rule.selector}": ${value === undefined ? 'invalid' : 'ok'}`,
    };
  }

  /** Post-transform type gate — mismatches are dropped, never coerced. */
  private checkType(
    value: string | number,
    type: 'string' | 'number',
  ): string | number | undefined {
    if (type === 'number') {
      return typeof value === 'number' ? value : undefined;
    }
    return typeof value === 'number' ? String(value) : value;
  }

  private resolveIdentity(
    $: CheerioAPI,
    strategies: RecipeIdentityStrategy[],
    pageUrl: string,
    data: Record<string, unknown>,
  ): string | undefined {
    for (const strategy of strategies) {
      if (strategy.strategy === 'url-pattern') {
        const match = pageUrl.match(new RegExp(strategy.pattern));
        const id = match?.[1] ?? undefined;
        if (id) return decodeURIComponent(id);
      } else if (strategy.strategy === 'selector') {
        const el = $(strategy.selector).first();
        if (!el.length) continue;
        let raw = (
          strategy.attr ? el.attr(strategy.attr) ?? '' : el.text()
        ).trim();
        if (strategy.regex) {
          const match = raw.match(new RegExp(strategy.regex));
          raw = match ? match[1] ?? match[0] : '';
        }
        if (raw) return raw;
      } else {
        // content-fingerprint: documented last resort. Built from stable
        // descriptors (not price/dates, which change between runs) with the
        // URL path as final anchor.
        const stable = ['title', 'destination', 'hotelName', 'nights']
          .map((key) => data[key])
          .filter((v) => v !== undefined);
        const basis = stable.length
          ? JSON.stringify(stable)
          : new URL(pageUrl).pathname;
        return `fp-${createHash('sha1')
          .update(basis)
          .digest('hex')
          .slice(0, 16)}`;
      }
    }
    return undefined;
  }

  /** Field-level assertions from the recipe — the drift tripwires. */
  private assertFillRates(): void {
    for (const [name, pageType] of Object.entries(this.recipe.pageTypes)) {
      for (const assertion of pageType.assertions) {
        const stats = this.fieldStats.get(assertion.field);
        if (!stats || stats.attempted === 0) continue;
        const fillRate = stats.filled / stats.attempted;
        if (fillRate < assertion.minFillRate) {
          this.recordFailure({
            class:
              stats.transformFailed > 0
                ? CrawlFailureClass.FIELD_INVALID
                : CrawlFailureClass.FIELD_MISSING,
            pageType: name,
            field: assertion.field,
            evidence: `fill rate ${fillRate.toFixed(2)} < asserted ${
              assertion.minFillRate
            } (${stats.filled}/${stats.attempted})`,
            count: stats.attempted - stats.filled,
          });
        }
      }
    }
  }

  /**
   * A non-optional follow rule that matched nothing on any page of its type
   * starved the traversal — NAV_BROKEN, scoped to exactly that rule.
   * Paginate rules are exempt: absence of a next link is how pagination
   * legitimately ends.
   */
  private detectStarvedNavigation(): void {
    for (const [ruleId, tally] of this.navMatches) {
      if (tally.rule.optional || tally.pages === 0 || tally.matches > 0) {
        continue;
      }
      this.incomplete.add(CrawlIncompleteReason.NAVIGATION_BROKEN);
      this.recordFailure({
        class: CrawlFailureClass.NAV_BROKEN,
        pageType: tally.pageType,
        ruleId,
        evidence: `matched 0 links across ${tally.pages} ${tally.pageType} page(s)`,
        count: tally.pages,
      });
    }
  }

  /** Aggregate one failure kind per (class, pageType, rule/field) + count. */
  private recordFailure(
    record: Omit<CrawlFailureRecord, 'recipeVersion'>,
  ): void {
    const key = [
      record.class,
      record.pageType,
      record.ruleId,
      record.field,
    ].join('|');
    const existing = this.failures.get(key);
    if (existing) {
      existing.count = (existing.count ?? 1) + (record.count ?? 1);
      return;
    }
    this.failures.set(key, {
      ...record,
      recipeVersion: this.opts.recipeVersion,
      count: record.count ?? 1,
    });
  }

  private statsFor(field: string): FieldStats {
    let stats = this.fieldStats.get(field);
    if (!stats) {
      stats = { attempted: 0, matched: 0, filled: 0, transformFailed: 0 };
      this.fieldStats.set(field, stats);
    }
    return stats;
  }

  private buildHealth(): CrawlRunHealthReport {
    const fields: Record<string, CrawlFieldHealth> = {};
    for (const [name, stats] of this.fieldStats) {
      fields[name] = {
        ...stats,
        fillRate: stats.attempted ? stats.filled / stats.attempted : 0,
      };
    }
    return {
      pages: {
        fetched: this.pagesFetched,
        failed: this.pagesFailed,
        byPageType: this.pagesByType,
      },
      fields,
      itemsFound: this.items.length,
      traversal: {
        complete: this.incomplete.size === 0,
        reasons: [...this.incomplete],
      },
      failures: [...this.failures.values()],
    };
  }
}

/** Visited-set key: no fragment, no trailing slash past the root. */
function normalizeUrl(input: URL): string {
  const url = new URL(input.toString());
  url.hash = '';
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.slice(0, -1);
  }
  return url.toString();
}

function safeUrl(raw: string): URL | undefined {
  try {
    return new URL(raw);
  } catch {
    return undefined;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
