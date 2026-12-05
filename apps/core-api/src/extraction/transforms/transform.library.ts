import { getDate, getMonth, getYear, newDate } from 'date-fns-jalali';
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
const DATE_PATTERN = /(?<!\d)(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?!\d)/;

/**
 * The amount spellings `parsePrice` accepts, after digits are ASCII and the
 * Persian separators are mapped onto `,` (grouping) and `.` (decimal). Each is
 * unambiguous on its own; anything else — `12.500`, `1.234,56`, `12,50`,
 * space-grouped digits — is a convention we cannot read without guessing the
 * locale, so it yields null.
 */
const AMOUNT_FORMATS: { pattern: RegExp; grouping?: RegExp }[] = [
  { pattern: /^\d+$/ },
  { pattern: /^\d+\.\d{1,2}$/ },
  { pattern: /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/, grouping: /,/g },
  // Dot-grouped integers need two groups: a single `12.500` is ambiguous.
  { pattern: /^\d{1,3}(\.\d{3}){2,}$/, grouping: /\./g },
];
const AMOUNT_TOKEN = /\d(?:[\d.,]*\d)?/g;
/** Scale words change the unit; the amount beside them is not the price. */
const AMOUNT_SCALE_WORDS = /میلیون|میلیارد|هزار|million|billion|thousand/i;

function parseAmount(text: string): number | null {
  const normalized = normalizeNumbers(text)
    .replace(/[٬،]/g, ',')
    .replace(/٫/g, '.');
  if (AMOUNT_SCALE_WORDS.test(normalized)) return null;
  // One number or none: a range, a "per 2 people" or two prices side by side
  // has no single amount to keep, and joining their digits invents one.
  const tokens = normalized.match(AMOUNT_TOKEN) ?? [];
  if (tokens.length !== 1) return null;
  const [token] = tokens;
  const format = AMOUNT_FORMATS.find(({ pattern }) => pattern.test(token));
  if (!format) return null;
  const amount = Number(
    format.grouping ? token.replace(format.grouping, '') : token,
  );
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

/** The UTC midnight of a calendar day, or null when that day does not exist. */
function calendarDay(
  year: number,
  month: number,
  day: number,
  calendar: string | undefined,
): Date | null {
  let gregorian = [year, month - 1, day];
  if (calendar === 'jalali') {
    // date-fns-jalali builds a local-time Date and rolls an impossible day
    // (۱۴۰۴/۱۲/۳۰) into the next month; reading it back catches the roll,
    // and taking its Gregorian parts keeps the server's zone out of the day.
    const local = newDate(year, month - 1, day);
    if (
      Number.isNaN(local.getTime()) ||
      getYear(local) !== year ||
      getMonth(local) !== month - 1 ||
      getDate(local) !== day
    ) {
      return null;
    }
    gregorian = [local.getFullYear(), local.getMonth(), local.getDate()];
  }
  const [y, m, d] = gregorian;
  const date = new Date(Date.UTC(y, m, d));
  return date.getUTCFullYear() === y &&
    date.getUTCMonth() === m &&
    date.getUTCDate() === d
    ? date
    : null;
}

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
   * Monetary amount in its own unit (`"۱۸,۹۸۰,۰۰۰ تومان"` -> 18980000,
   * `"$1,234.56"` -> 1234.56). Exactly one amount in a supported spelling
   * ({@link AMOUNT_FORMATS}); ranges, several numbers, scale words and
   * unsupported separators -> null, never joined digits.
   */
  parsePrice: {
    fn: (value) => {
      if (typeof value === 'number') {
        return Number.isFinite(value) && value > 0 ? value : null;
      }
      return parseAmount(value);
    },
  },

  /**
   * `y-m-d` / `y/m/d` date in the named calendar -> ISO 8601 (UTC midnight).
   * The year must fall in the calendar's plausible range — a Gregorian date
   * fed to `parseDate:jalali` yields null, not a wrong date — and the day must
   * exist in that calendar: 31 Mehr or a non-leap 30 Esfand is null, never
   * the next month's first day.
   */
  parseDate: {
    args: ['jalali', 'gregorian'],
    fn: (value, arg) => {
      const match = normalizeNumbers(String(value)).match(DATE_PATTERN);
      if (!match) return null;
      const [year, month, day] = match.slice(1).map((n) => parseInt(n, 10));
      const range = arg === 'jalali' ? JALALI_YEAR : GREGORIAN_YEAR;
      if (year < range.min || year > range.max) return null;
      return calendarDay(year, month, day, arg)?.toISOString() ?? null;
    },
  },

  /**
   * Currency word/symbol found anywhere in the value -> its code (e.g.
   * "200 دلار + نرخ پرواز" -> "USD"). Agency sites routinely price a
   * minority of tours (foreign-currency hotel-only packages, visa-required
   * destinations) in USD/EUR/AED next to a majority priced in تومان — never
   * assume the dominant currency; read it off the same text as the price.
   *
   * When several currencies appear, the one written *first* wins: a mixed
   * price "990 دلار + 149,900,000 تومان" states its main amount in dollars,
   * and the toman add-on is read separately (`priceAddOn*` fields, with a
   * regex on the text after the `+`).
   */
  detectCurrency: {
    fn: (value) => {
      const text = String(value);
      let first: { index: number; code: string } | null = null;
      for (const [pattern, code] of CURRENCY_WORDS) {
        const index = text.search(pattern);
        if (index >= 0 && (!first || index < first.index)) {
          first = { index, code };
        }
      }
      return first?.code ?? null;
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
