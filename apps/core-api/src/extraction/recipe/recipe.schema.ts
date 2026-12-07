import { z } from 'zod';
import {
  isValidTransformSpec,
  listTransformSpecs,
} from '../transforms/transform.library';
import { Recipe } from './recipe.types';

/**
 * Recipe DSL v1 (docs/engine/e1-extraction-engine.md §3) — a site modeled as
 * a graph of page types connected by navigation rules, with ranked
 * field-fallback rules, ranked identity strategies, and assertions per page
 * type. Schema-validated before a recipe is ever stored or executed; an
 * invalid recipe is rejected with precise zod issues (which M4's generator
 * feeds back into its retry loop).
 */

const transformChainSchema = z
  .array(
    z.string().refine(isValidTransformSpec, (spec) => ({
      message: `Unknown transform "${spec}". Whitelist: ${listTransformSpecs().join(
        ', ',
      )}`,
    })),
  )
  .default([]);

/** `min` CSS matches required for the page to count as this page type. */
const detectRuleSchema = z.object({
  selector: z.string().min(1),
  min: z.number().int().positive().default(1),
});

const navigateRuleSchema = z
  .object({
    /** Stable id used in NAV_BROKEN failure records; defaults to op+selector. */
    id: z.string().optional(),
    op: z.enum(['follow', 'paginate']),
    /** CSS selector of the link element(s). */
    selector: z.string().min(1),
    /** Attribute carrying the URL. */
    attr: z.string().default('href'),
    /** Target page type — required for `follow`; `paginate` stays on its own. */
    to: z.string().optional(),
    /** Pagination flavor. v1: next-link only (browser modes land in M6). */
    mode: z.enum(['next-link']).optional(),
    /** Upper bound on pages a single paginate rule may chain through. */
    maxPages: z.number().int().positive().max(200).default(30),
    /**
     * When true, zero matches across the whole run is not NAV_BROKEN — for
     * links a site legitimately renders only sometimes.
     */
    optional: z.boolean().default(false),
  })
  .superRefine((rule, ctx) => {
    if (rule.op === 'follow' && !rule.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: '`follow` rules need a `to` page type',
      });
    }
  });

/** One ranked strategy for extracting a field. First confident hit wins. */
const cssFieldRuleSchema = z.object({
  selector: z.string().min(1),
  /** Attribute to read; omitted = element text. */
  attr: z.string().optional(),
  /** Collect every match (images, services) instead of the first. */
  many: z.boolean().default(false),
  /** Applied to the raw value; group 1 (or the whole match) is kept. */
  regex: z.string().optional(),
  transform: transformChainSchema,
});

const jsonLdFieldRuleSchema = z.object({
  /**
   * Dotted path evaluated against every `application/ld+json` block (and
   * every `@graph` entry) on the page, e.g. `$.offers.price` or
   * `$.itemListElement.1.name` (numeric segment = array index). First block
   * where the full path resolves wins.
   */
  jsonLd: z.string().min(1),
  regex: z.string().optional(),
  transform: transformChainSchema,
});

/** Fixed value (e.g. `priceCurrency: "IRT"` for a تومان-only site). */
const constFieldRuleSchema = z.object({ const: z.string().min(1) });

const fieldRuleSchema = z.union([
  cssFieldRuleSchema,
  jsonLdFieldRuleSchema,
  constFieldRuleSchema,
]);

const fieldSpecSchema = z.object({
  /** Ranked fallbacks, tried in order. */
  rules: z.array(fieldRuleSchema).min(1),
  /** A required field that fails drops the item + emits a failure record. */
  required: z.boolean().default(false),
  /** Type-check after transforms; mismatch = FIELD_INVALID, never coerced. */
  type: z.enum(['string', 'number', 'string[]']).default('string'),
});

const identityStrategySchema = z.discriminatedUnion('strategy', [
  /** Regex over the page's final URL; capture group 1 is the id. */
  z.object({ strategy: z.literal('url-pattern'), pattern: z.string().min(1) }),
  /** Read the site's own id from the DOM (data attr, shortlink, tour code). */
  z.object({
    strategy: z.literal('selector'),
    selector: z.string().min(1),
    attr: z.string().optional(),
    regex: z.string().optional(),
  }),
  /** Documented last resort: hash of the extracted field values. */
  z.object({ strategy: z.literal('content-fingerprint') }),
]);

const fieldAssertionSchema = z.object({
  field: z.string().min(1),
  /** Below this fill rate the run emits a FIELD_MISSING drift tripwire. */
  minFillRate: z.number().min(0).max(1),
});

/**
 * DSL v2 repeated-group (M2.5): a list of variants (hotel options) extracted
 * from one detail page. Field selectors resolve relative to each `scope` node
 * (scope-safe by construction). `required` on a variant field is ignored — a
 * group node where no field matches is dropped, others keep explicit nulls.
 */
const repeatedGroupSchema = z.object({
  scope: z.string().min(1),
  fields: z.record(fieldSpecSchema),
});

const variantsGroupSchema = repeatedGroupSchema.refine(
  (group) => Object.keys(group.fields).length > 0,
  { message: 'A variants group needs at least one field', path: ['fields'] },
);

/** The same construct for the dates one tour is offered on. */
const departuresGroupSchema = repeatedGroupSchema.refine(
  (group) => !!group.fields.departureDate,
  {
    message: 'A departures group needs a `departureDate` field',
    path: ['fields'],
  },
);

const pageTypeSchema = z.object({
  /** All rules must hold, else the page is DETECT_FAILED and skipped. */
  detect: z.array(detectRuleSchema).min(1),
  navigate: z.array(navigateRuleSchema).default([]),
  /** Ranked strategies — presence marks an item-emitting page type. */
  identity: z.array(identityStrategySchema).optional(),
  /** Field extraction rules — presence marks an item-emitting page type. */
  fields: z.record(fieldSpecSchema).optional(),
  /** Repeated per-variant group (M2.5); only meaningful on item pages. */
  variants: variantsGroupSchema.optional(),
  /** Repeated per-date group; only meaningful on item pages. */
  departures: departuresGroupSchema.optional(),
  assertions: z.array(fieldAssertionSchema).default([]),
});

export const recipeSchema = z
  .object({
    engineVersion: z.literal(1),
    /** v1 executes on the cheerio/http path; `browser` (Camoufox) lands M6. */
    engine: z.enum(['http']),
    entrypoints: z
      .array(z.object({ url: z.string().min(1), pageType: z.string().min(1) }))
      .min(1),
    pageTypes: z.record(pageTypeSchema),
    limits: z
      .object({
        maxDepth: z.number().int().min(0).max(10).default(4),
        maxUrls: z.number().int().positive().max(5000).default(2000),
      })
      .default({}),
    politeness: z
      .object({
        crawlDelayMs: z.number().int().min(0).max(60_000).default(1000),
      })
      .default({}),
    http: z
      .object({
        headers: z.record(z.string()).optional(),
        /**
         * Skip TLS verification for this site only. Some agency sites serve
         * certificates from CAs missing in standard trust stores; the
         * crawler only reads public catalog pages, so availability wins —
         * but keep this off unless the site actually needs it.
         */
        insecureTls: z.boolean().default(false),
      })
      .default({}),
  })
  .superRefine((recipe, ctx) => {
    const pageTypeNames = Object.keys(recipe.pageTypes);
    recipe.entrypoints.forEach((entry, i) => {
      if (!pageTypeNames.includes(entry.pageType)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['entrypoints', i, 'pageType'],
          message: `Unknown page type "${entry.pageType}"`,
        });
      }
    });
    let emitting = 0;
    for (const [name, pageType] of Object.entries(recipe.pageTypes)) {
      pageType.navigate.forEach((rule, i) => {
        if (
          rule.op === 'follow' &&
          rule.to &&
          !pageTypeNames.includes(rule.to)
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['pageTypes', name, 'navigate', i, 'to'],
            message: `Unknown page type "${rule.to}"`,
          });
        }
      });
      const hasFields =
        pageType.fields && Object.keys(pageType.fields).length > 0;
      if (hasFields) {
        emitting += 1;
        if (!pageType.identity?.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['pageTypes', name, 'identity'],
            message:
              'An item-emitting page type (has `fields`) needs at least one identity strategy',
          });
        }
      }
      for (const group of ['variants', 'departures'] as const) {
        if (pageType[group] && !hasFields) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['pageTypes', name, group],
            message: `A \`${group}\` group only belongs on an item-emitting page type (one with \`fields\`)`,
          });
        }
      }
      pageType.assertions.forEach((assertion, i) => {
        if (!pageType.fields?.[assertion.field]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['pageTypes', name, 'assertions', i, 'field'],
            message: `Assertion references unknown field "${assertion.field}"`,
          });
        }
      });
    }
    if (emitting === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['pageTypes'],
        message: 'At least one page type must emit items (have `fields`)',
      });
    }
  });

/**
 * Parse + validate an untrusted recipe JSON (API input, stored spec, AI
 * output). Throws `z.ZodError` with per-path issues on failure. Returns the
 * normalized form (defaults applied) as the hand-authored {@link Recipe}
 * type — see recipe.types.ts for why the type isn't inferred from zod.
 */
export function parseRecipe(spec: unknown): Recipe {
  return recipeSchema.parse(spec) as unknown as Recipe;
}
