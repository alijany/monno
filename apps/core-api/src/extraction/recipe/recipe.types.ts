/**
 * Recipe DSL v1 — hand-authored TypeScript shapes for the *normalized* form
 * (schema defaults applied). Runtime validation lives in `recipe.schema.ts`
 * (zod); the types are written out by hand because this project compiles
 * with `strictNullChecks: false`, under which zod's inferred object types
 * degrade to all-optional. Keep both files in sync when the DSL grows.
 */

export interface RecipeDetectRule {
  selector: string;
  /** Minimum matches for the page to count as this page type. */
  min: number;
}

export interface RecipeNavigateRule {
  /** Stable id used in NAV_BROKEN failure records. */
  id?: string;
  op: 'follow' | 'paginate';
  selector: string;
  /** Attribute carrying the URL (default `href`). */
  attr: string;
  /** Target page type — set for `follow`; `paginate` stays on its own type. */
  to?: string;
  /** Pagination flavor. v1: next-link only. */
  mode?: 'next-link';
  /** Upper bound on pages a single paginate rule may chain through. */
  maxPages: number;
  /** Zero matches across the run is not NAV_BROKEN when true. */
  optional: boolean;
}

export interface RecipeCssFieldRule {
  selector: string;
  /** Attribute to read; omitted = element text. */
  attr?: string;
  /** Collect every match instead of the first. */
  many: boolean;
  /** Applied to the raw value; group 1 (or whole match) is kept. */
  regex?: string;
  /** Whitelisted `name` / `name:arg` transform specs, applied in order. */
  transform: string[];
}

export interface RecipeJsonLdFieldRule {
  /** Dotted path over the page's ld+json blocks (numeric segment = index). */
  jsonLd: string;
  regex?: string;
  transform: string[];
}

export interface RecipeConstFieldRule {
  const: string;
}

export type RecipeFieldRule =
  | RecipeCssFieldRule
  | RecipeJsonLdFieldRule
  | RecipeConstFieldRule;

export interface RecipeFieldSpec {
  /** Ranked fallbacks, tried in order; first confident value wins. */
  rules: RecipeFieldRule[];
  /** A failing required field drops the item + emits a failure record. */
  required: boolean;
  /** Post-transform type gate; mismatch = FIELD_INVALID, never coerced. */
  type: 'string' | 'number' | 'string[]';
}

export type RecipeIdentityStrategy =
  | { strategy: 'url-pattern'; pattern: string }
  | { strategy: 'selector'; selector: string; attr?: string; regex?: string }
  | { strategy: 'content-fingerprint' };

export interface RecipeFieldAssertion {
  field: string;
  /** Below this fill rate the run emits a FIELD_* drift tripwire. */
  minFillRate: number;
}

/**
 * DSL v2 repeated-group (M2.5): extract a *list* of sellable variants (hotel
 * options) from one detail page. Field selectors resolve **relative to each
 * `scope` node only** — the mahbantour related-cards scoping lesson applied
 * preemptively. Optional; absent ⇒ v1 behavior byte-for-byte.
 *
 * `departures` (the dates one tour is offered on) is the same construct.
 */
export interface RecipeRepeatedGroup {
  /** CSS selector matching the N nodes (e.g. hotel table rows, date cards). */
  scope: string;
  /**
   * Same ranked-rules shape as top-level fields, resolved within a scope node.
   * A selector that matches no descendant may match the scope node itself.
   */
  fields: Record<string, RecipeFieldSpec>;
}

export interface RecipePageType {
  detect: RecipeDetectRule[];
  navigate: RecipeNavigateRule[];
  /** Ranked strategies — present on item-emitting page types. */
  identity?: RecipeIdentityStrategy[];
  /** Field extraction rules — presence marks an item-emitting page type. */
  fields?: Record<string, RecipeFieldSpec>;
  /** Repeated per-variant group (M2.5); only meaningful on item pages. */
  variants?: RecipeRepeatedGroup;
  /** Repeated per-date group; needs a `departureDate` field. */
  departures?: RecipeRepeatedGroup;
  assertions: RecipeFieldAssertion[];
}

export interface Recipe {
  engineVersion: 1;
  /** v1 executes on the cheerio/http path; `browser` (Camoufox) lands M6. */
  engine: 'http';
  entrypoints: { url: string; pageType: string }[];
  pageTypes: Record<string, RecipePageType>;
  limits: { maxDepth: number; maxUrls: number };
  politeness: { crawlDelayMs: number };
  http: { headers?: Record<string, string>; insecureTls: boolean };
}
