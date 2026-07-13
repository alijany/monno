import { newDate } from 'date-fns-jalali';
import { normalizeNumbers } from 'src/libs/utils/pipe.normalizeNumbers';

/**
 * The whitelisted pure-transform library — the recipe DSL's sandbox boundary
 * (docs/engine/e1-extraction-engine.md §3). A recipe can only *name* a
 * transform (`"parsePrice"`, `"parseDate:jalali"`), never define one, so
 * executing an untrusted/AI-generated recipe can never run foreign code.
 *
 * Market-specific hardening (Persian/Arabic digits, Jalali dates, تومان
 * prices) lives here once, not per recipe. Every transform is pure and
 * returns `null` when it cannot produce a confident value — the executor
 * treats that as FIELD_INVALID and falls through to the field's next ranked
 * rule; transforms never coerce garbage into a value (Invariant 4).
 */

/** Context handed to every transform application (for URL resolution). */
export interface TransformContext {
  /** Absolute URL of the page the value was extracted from. */
  pageUrl: string;
}

export type TransformInput = string | number;
export type TransformOutput = string | number | null;

interface TransformDef {
  /** Allowed `name:arg` arguments; `undefined` = the transform takes none. */
  args?: readonly string[];
  fn: (
    value: TransformInput,
    arg: string | undefined,
    ctx: TransformContext,
  ) => TransformOutput;
}

/** Jalali years are ~621 behind Gregorian; sanity-gate both calendars. */
const JALALI_YEAR = { min: 1300, max: 1500 };
const GREGORIAN_YEAR = { min: 1990, max: 2100 };
const DATE_PATTERN = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/;

/** Predefined enum maps for `mapEnum:<map>` — the map is named, never inline. */
const ENUM_MAPS: Record<string, { exact: Record<string, string> }> = {
  capacity: {
    exact: {
      موجود: 'available',
      available: 'available',
      تکمیل: 'filled',
      'تکمیل ظرفیت': 'filled',
      پر: 'filled',
      منقضی: 'filled',
      /** Low remaining seats — still bookable, so "available" not "filled". */
      محدود: 'available',
      'sold out': 'filled',
      soldout: 'filled',
      نامشخص: 'unknown',
    },
  },
};

/**
 * Currency word/symbol -> ISO-ish code, checked in order (first match wins)
 * against the raw text — deliberately *not* an exact map like `mapEnum`,
 * since the currency word sits alongside other text (amount, "+ نرخ پرواز")
 * rather than being the whole value.
 */
const CURRENCY_WORDS: [RegExp, string][] = [
  [/تومان|IRT/i, 'IRT'],
  [/ریال|IRR/i, 'IRR'],
  [/دلار|USD|\$/i, 'USD'],
  [/یورو|EUR|€/i, 'EUR'],
  [/درهم|AED/i, 'AED'],
];

const TRANSFORMS: Record<string, TransformDef> = {
  /** Trim + collapse internal whitespace runs to single spaces. */
  trim: {
    fn: (value) => String(value).replace(/\s+/g, ' ').trim(),
  },

  /** Persian/Arabic digits -> ASCII. Idempotent on ASCII input. */
  normalizeDigits: {
    fn: (value) => normalizeNumbers(String(value)),
  },

  /**
   * First bare integer in the string (`"6 شب و 7 روز"` -> 6). Not for
   * prices — thousand separators would truncate them; use `parsePrice`.
   */
  toInt: {
    fn: (value) => {
      if (typeof value === 'number') return Math.trunc(value);
      const match = normalizeNumbers(value).match(/\d+/);
      return match ? parseInt(match[0], 10) : null;
    },
  },

  /**
   * Monetary amount: drops separators/currency words, keeps all digits
   * (`"۱۸,۹۸۰,۰۰۰ تومان"` -> 18980000). Zero/absent digits -> null.
   */
  parsePrice: {
    fn: (value) => {
      if (typeof value === 'number') return value > 0 ? value : null;
      const digits = normalizeNumbers(value).replace(/[^\d]/g, '');
      if (!digits) return null;
      const amount = parseInt(digits, 10);
      return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
    },
  },

  /**
   * `y-m-d` / `y/m/d` date in the named calendar -> ISO 8601. The year must
   * fall in the calendar's plausible range — a Gregorian date fed to
   * `parseDate:jalali` yields null, not a wrong date.
   */
  parseDate: {
    args: ['jalali', 'gregorian'],
    fn: (value, arg) => {
      const match = normalizeNumbers(String(value)).match(DATE_PATTERN);
      if (!match) return null;
      const [year, month, day] = match.slice(1).map((n) => parseInt(n, 10));
      if (month < 1 || month > 12 || day < 1 || day > 31) return null;
      const range = arg === 'jalali' ? JALALI_YEAR : GREGORIAN_YEAR;
      if (year < range.min || year > range.max) return null;
      const date =
        arg === 'jalali'
          ? newDate(year, month - 1, day)
          : new Date(Date.UTC(year, month - 1, day));
      return Number.isNaN(date.getTime()) ? null : date.toISOString();
    },
  },

  /**
   * Currency word/symbol found anywhere in the value -> its code (e.g.
   * "200 دلار + نرخ پرواز" -> "USD"). Agency sites routinely price a
   * minority of tours (foreign-currency hotel-only packages, visa-required
   * destinations) in USD/EUR/AED next to a majority priced in تومان — never
   * assume the dominant currency; read it off the same text as the price.
   */
  detectCurrency: {
    fn: (value) => {
      const text = String(value);
      for (const [pattern, code] of CURRENCY_WORDS) {
        if (pattern.test(text)) return code;
      }
      return null;
    },
  },

  /** Resolve a possibly-relative URL against the page it came from. */
  absoluteUrl: {
    fn: (value, _arg, ctx) => {
      const raw = String(value).trim();
      if (!raw || raw.startsWith('data:')) return null;
      try {
        const url = new URL(raw, ctx.pageUrl);
        return url.protocol === 'http:' || url.protocol === 'https:'
          ? url.toString()
          : null;
      } catch {
        return null;
      }
    },
  },

  /** Map source wording onto a named, predefined enum (`mapEnum:capacity`). */
  mapEnum: {
    args: Object.keys(ENUM_MAPS),
    fn: (value, arg) => {
      const map = ENUM_MAPS[arg ?? ''];
      if (!map) return null;
      const key = String(value).replace(/\s+/g, ' ').trim().toLowerCase();
      return map.exact[key] ?? null;
    },
  },
};

/** A `name` or `name:arg` spec as written in a recipe. */
export type TransformSpec = string;

function parseSpec(spec: TransformSpec): { name: string; arg?: string } {
  const sep = spec.indexOf(':');
  return sep === -1
    ? { name: spec }
    : { name: spec.slice(0, sep), arg: spec.slice(sep + 1) };
}

/** Validation hook for the recipe schema: is this spec on the whitelist? */
export function isValidTransformSpec(spec: TransformSpec): boolean {
  const { name, arg } = parseSpec(spec);
  const def = TRANSFORMS[name];
  if (!def) return false;
  if (def.args) return arg !== undefined && def.args.includes(arg);
  return arg === undefined;
}

/** Human-readable whitelist, for schema error messages. */
export function listTransformSpecs(): string[] {
  return Object.entries(TRANSFORMS).flatMap(([name, def]) =>
    def.args ? def.args.map((arg) => `${name}:${arg}`) : [name],
  );
}

/**
 * Run a value through a recipe's transform chain. Returns `null` as soon as
 * any step cannot produce a confident value.
 */
export function applyTransforms(
  value: TransformInput,
  specs: readonly TransformSpec[],
  ctx: TransformContext,
): TransformOutput {
  let current: TransformInput = value;
  for (const spec of specs) {
    const { name, arg } = parseSpec(spec);
    const def = TRANSFORMS[name];
    if (!def) return null;
    const next = def.fn(current, arg, ctx);
    if (next === null) return null;
    current = next;
  }
  return current;
}
