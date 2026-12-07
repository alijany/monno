import { normalizeNumbers } from 'src/libs/utils/pipe.normalizeNumbers';
import { Recipe } from '../recipe/recipe.types';
import { applyTransforms } from '../transforms/transform.library';
import {
  GroundTruthExtraction,
  GroundTruthVariant,
} from './ground-truth.schema';

/**
 * Field-by-field comparison of recipe extractions against LLM ground truth
 * (§6.2): the E1-3 accuracy gate made measurable. Both sides are normalized
 * through the same transform library the executor runs, so a "match" means
 * *the recipe located the same fact the labeler read* — calendar math and
 * digit normalization can't create false disagreement.
 *
 * Null semantics follow Invariant 4: both sides agreeing a value is absent
 * ("explicit unknown") is a correct outcome and counts as a match; one side
 * having a value the other lacks is a miss.
 */

/** E1-3 gate: price/date fields ≥95%, everything else ≥85%. */
const PRICE_DATE_THRESHOLD = 0.95;
const DEFAULT_THRESHOLD = 0.85;
const isPriceOrDateField = (field: string): boolean =>
  /price|date/i.test(field);

export interface FieldComparisonDetail {
  samples: number;
  matches: number;
  /** Both sides agreed the value is absent (counted in {@link matches}). */
  bothNull: number;
  valueMismatch: number;
  /** Recipe extracted a value the labeler says isn't printed. */
  recipeOnly: number;
  /** Labeler read a value the recipe missed. */
  llmOnly: number;
  /** Ground-truth raw text existed but couldn't be normalized into the
   *  comparable form (e.g. a prose date) — excluded from the denominator. */
  uncomparable: number;
}

export interface ValidationComparisonReport {
  sampleCount: number;
  /** matches / comparable samples, per field (the §7 validation meta shape). */
  perFieldAccuracy: Record<string, number>;
  perFieldDetail: Record<string, FieldComparisonDetail>;
  gatePassed: boolean;
  /** Human-readable gate breaches, e.g. "priceAmount 0.83 < 0.95". */
  gateFailures: string[];
  /** Recipe fields the harness has no ground-truth mapping for (e.g. images). */
  skippedFields: string[];
}

type CompareKind =
  | 'text'
  | 'rawText'
  | 'number'
  | 'price'
  | 'currency'
  | 'dateIso'
  | 'capacity';

interface FieldMapping {
  source: keyof GroundTruthExtraction;
  kind: CompareKind;
}

/** Recipe field name -> which ground-truth value it must agree with, and how. */
const FIELD_MAPPINGS: Record<string, FieldMapping> = {
  title: { source: 'title', kind: 'text' },
  destination: { source: 'destination', kind: 'text' },
  origin: { source: 'origin', kind: 'text' },
  hotelName: { source: 'hotelName', kind: 'text' },
  hotelStars: { source: 'hotelStars', kind: 'number' },
  nights: { source: 'nights', kind: 'number' },
  departureDate: { source: 'departureDateText', kind: 'dateIso' },
  returnDate: { source: 'returnDateText', kind: 'dateIso' },
  // The *Raw fields hold the source string verbatim, but sources format the
  // same date differently per surface (attr "1405-04-23" vs rendered
  // "1405/04/23") — comparing them as *dates* is the only fair test.
  departureDateRaw: { source: 'departureDateText', kind: 'dateIso' },
  returnDateRaw: { source: 'returnDateText', kind: 'dateIso' },
  priceAmount: { source: 'priceText', kind: 'price' },
  priceCurrency: { source: 'priceText', kind: 'currency' },
  capacityStatus: { source: 'capacityStatus', kind: 'capacity' },
};

type VariantMapping = { source: keyof GroundTruthVariant; kind: CompareKind };
const VARIANT_FIELD_MAPPINGS: Record<string, VariantMapping> = {
  hotelName: { source: 'hotelName', kind: 'text' },
  roomBasis: { source: 'roomBasis', kind: 'text' },
  priceAmount: { source: 'priceText', kind: 'price' },
  priceCurrency: { source: 'priceText', kind: 'currency' },
};

/**
 * Tour fields a `departures` group can supply instead of a page-level rule.
 * The labeler records the first listed date, so the first departure answers.
 */
const FIRST_DEPARTURE_FIELDS = ['departureDate', 'departureDateRaw'];

/** Synthetic metric: do the two sides see the same *set* of hotel options? */
const VARIANTS_PRESENCE = 'variants._presence';

/** Fields a recipe declares that the harness can score, split by scope. */
export function comparableRecipeFields(recipe: Recipe): {
  fields: string[];
  variantFields: string[];
  skipped: string[];
} {
  const fields = new Set<string>();
  const variantFields = new Set<string>();
  const skipped = new Set<string>();
  for (const pageType of Object.values(recipe.pageTypes)) {
    for (const name of Object.keys(pageType.fields ?? {})) {
      (FIELD_MAPPINGS[name] ? fields : skipped).add(name);
    }
    for (const name of Object.keys(pageType.departures?.fields ?? {})) {
      if (FIRST_DEPARTURE_FIELDS.includes(name)) fields.add(name);
      else skipped.add(`departures.${name}`);
    }
    for (const name of Object.keys(pageType.variants?.fields ?? {})) {
      if (VARIANT_FIELD_MAPPINGS[name]) variantFields.add(name);
      else skipped.add(`variants.${name}`);
    }
  }
  return {
    fields: [...fields],
    variantFields: [...variantFields],
    skipped: [...skipped],
  };
}

/** Normalized comparable value; `undefined` = absent/unknown. */
type Comparable = string | number | undefined;
const UNCOMPARABLE = Symbol('uncomparable');

export class ValidationComparator {
  private readonly tallies = new Map<string, FieldComparisonDetail>();
  private sampleCount = 0;

  constructor(
    private readonly fields: string[],
    private readonly variantFields: string[],
    private readonly skippedFields: string[] = [],
  ) {}

  /** Score one sampled page: the recipe's extracted item vs its label. */
  addPage(
    recipeData: Record<string, unknown>,
    truth: GroundTruthExtraction,
  ): void {
    this.sampleCount += 1;

    for (const field of this.fields) {
      const mapping = FIELD_MAPPINGS[field];
      const firstDeparture = FIRST_DEPARTURE_FIELDS.includes(field)
        ? (recipeData.departures as Record<string, unknown>[] | undefined)?.[0]
        : undefined;
      const recipeValue = this.normalizeRecipeValue(
        field,
        recipeData[field] ?? firstDeparture?.[field],
        mapping.kind,
      );
      const truthValue = this.normalizeTruthValue(
        truth[mapping.source] as string | number | null,
        mapping.kind,
      );
      this.tally(field, recipeValue, truthValue, mapping.kind);
    }

    if (this.variantFields.length) {
      this.compareVariants(
        (recipeData.variants as Record<string, unknown>[]) ?? [],
        truth.variants ?? [],
      );
    }
  }

  report(): ValidationComparisonReport {
    const perFieldAccuracy: Record<string, number> = {};
    const perFieldDetail: Record<string, FieldComparisonDetail> = {};
    const gateFailures: string[] = [];

    for (const [field, detail] of this.tallies) {
      perFieldDetail[field] = detail;
      const comparable = detail.samples - detail.uncomparable;
      if (comparable <= 0) continue;
      const accuracy = detail.matches / comparable;
      perFieldAccuracy[field] = round(accuracy);
      const threshold = isPriceOrDateField(field)
        ? PRICE_DATE_THRESHOLD
        : DEFAULT_THRESHOLD;
      if (accuracy < threshold) {
        gateFailures.push(
          `${field} ${round(accuracy)} < ${threshold} (${
            detail.matches
          }/${comparable})`,
        );
      }
    }

    return {
      sampleCount: this.sampleCount,
      perFieldAccuracy,
      perFieldDetail,
      gatePassed: gateFailures.length === 0,
      gateFailures,
      skippedFields: this.skippedFields,
    };
  }

  /**
   * Variant lists are unordered on the comparison side: options are paired
   * by hotel name (exact normalized match first, then containment), the
   * paired rows compared field-by-field, and the pairing rate itself scored
   * as `variants._presence` — a recipe that sees 3 of 14 hotels must fail
   * here even if those 3 are extracted perfectly.
   */
  private compareVariants(
    recipeVariants: Record<string, unknown>[],
    truthVariants: GroundTruthVariant[],
  ): void {
    const presence = this.detailFor(VARIANTS_PRESENCE);
    if (recipeVariants.length === 0 && truthVariants.length === 0) {
      presence.samples += 1;
      presence.matches += 1;
      presence.bothNull += 1;
      return;
    }

    const unusedTruth = new Set(truthVariants.keys());
    const pairs: [Record<string, unknown>, GroundTruthVariant][] = [];
    for (const recipeVariant of recipeVariants) {
      const name = normalizeText(recipeVariant.hotelName as string);
      if (name === undefined) continue;
      let found: number | undefined;
      for (const exact of [true, false]) {
        for (const idx of unusedTruth) {
          const candidate = normalizeText(truthVariants[idx].hotelName);
          if (candidate === undefined) continue;
          if (exact ? candidate === name : textsAgree(name, candidate)) {
            found = idx;
            break;
          }
        }
        if (found !== undefined) break;
      }
      if (found === undefined) continue;
      unusedTruth.delete(found);
      pairs.push([recipeVariant, truthVariants[found]]);
    }

    presence.samples += Math.max(recipeVariants.length, truthVariants.length);
    presence.matches += pairs.length;
    presence.valueMismatch +=
      Math.max(recipeVariants.length, truthVariants.length) - pairs.length;

    for (const [recipeVariant, truthVariant] of pairs) {
      for (const field of this.variantFields) {
        const mapping = VARIANT_FIELD_MAPPINGS[field];
        const recipeValue = this.normalizeRecipeValue(
          field,
          recipeVariant[field],
          mapping.kind,
        );
        const truthValue = this.normalizeTruthValue(
          truthVariant[mapping.source],
          mapping.kind,
        );
        this.tally(`variants.${field}`, recipeValue, truthValue, mapping.kind);
      }
    }
  }

  private tally(
    key: string,
    recipeValue: Comparable,
    truthValue: Comparable | typeof UNCOMPARABLE,
    kind: CompareKind,
  ): void {
    const detail = this.detailFor(key);
    detail.samples += 1;

    if (truthValue === UNCOMPARABLE) {
      detail.uncomparable += 1;
      return;
    }
    if (recipeValue === undefined && truthValue === undefined) {
      detail.matches += 1;
      detail.bothNull += 1;
      return;
    }
    if (recipeValue === undefined) {
      detail.llmOnly += 1;
      return;
    }
    if (truthValue === undefined) {
      detail.recipeOnly += 1;
      return;
    }

    const agree =
      kind === 'text' || kind === 'rawText'
        ? textsAgree(String(recipeValue), String(truthValue))
        : recipeValue === truthValue;
    if (agree) detail.matches += 1;
    else detail.valueMismatch += 1;
  }

  private normalizeRecipeValue(
    field: string,
    value: unknown,
    kind: CompareKind,
  ): Comparable {
    if (kind === 'capacity') {
      // Recipe capacityStatus is a mapEnum output; absent == explicit unknown.
      const status = value === undefined || value === null ? 'unknown' : value;
      return status === 'unknown' ? undefined : String(status);
    }
    if (value === undefined || value === null) return undefined;
    if (kind === 'dateIso') return toIsoDay(String(value));
    if (kind === 'text' || kind === 'rawText') {
      return normalizeText(String(value));
    }
    return value as Comparable;
  }

  /** Raw labeled text -> the executor-comparable form, via the same transforms. */
  private normalizeTruthValue(
    raw: string | number | null,
    kind: CompareKind,
  ): Comparable | typeof UNCOMPARABLE {
    if (raw === null || raw === undefined) return undefined;
    const ctx = { pageUrl: 'https://ground-truth.invalid/' };
    switch (kind) {
      case 'number':
        return typeof raw === 'number' ? raw : UNCOMPARABLE;
      case 'price': {
        const price = applyTransforms(raw, ['parsePrice'], ctx);
        // Price text without digits ("تماس بگیرید") = no price printed.
        return price === null ? undefined : (price as number);
      }
      case 'currency': {
        const currency = applyTransforms(raw, ['detectCurrency'], ctx);
        return currency === null ? undefined : (currency as string);
      }
      case 'dateIso': {
        const iso = parseDateToIso(String(raw));
        // A printed date we can't normalize (prose form) can't referee the
        // recipe either way — excluded rather than counted against it.
        return iso === undefined ? UNCOMPARABLE : iso;
      }
      case 'capacity': {
        const status = String(raw);
        return status === 'unknown' ? undefined : status;
      }
      default:
        return normalizeText(String(raw));
    }
  }

  private detailFor(key: string): FieldComparisonDetail {
    let detail = this.tallies.get(key);
    if (!detail) {
      detail = {
        samples: 0,
        matches: 0,
        bothNull: 0,
        valueMismatch: 0,
        recipeOnly: 0,
        llmOnly: 0,
        uncomparable: 0,
      };
      this.tallies.set(key, detail);
    }
    return detail;
  }
}

/**
 * Comparable text form: ASCII digits, Persian-unified ي/ك, zero-width and
 * bidi control characters dropped, whitespace collapsed, lowercased.
 */
export function normalizeText(
  value: string | null | undefined,
): string | undefined {
  if (value === null || value === undefined) return undefined;
  const normalized = normalizeNumbers(String(value))
    .replace(/[\u200b-\u200f\ufeff\u0640]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return normalized.length ? normalized : undefined;
}

/** Either-calendar date parse -> ISO day, via the executor's own transform. */
function parseDateToIso(raw: string): string | undefined {
  const ctx = { pageUrl: 'https://ground-truth.invalid/' };
  const iso =
    applyTransforms(raw, ['parseDate:jalali'], ctx) ??
    applyTransforms(raw, ['parseDate:gregorian'], ctx);
  return iso === null ? undefined : String(iso).slice(0, 10);
}

/** Recipe date value -> ISO day; an unparseable value stays comparable as
 *  its own first 10 chars so a garbage extraction still scores a mismatch. */
function toIsoDay(value: string): string {
  return parseDateToIso(value) ?? value.slice(0, 10);
}

/** Equal, equal ignoring spaces, or one contains the other (≥3 chars). */
function textsAgree(a: string, b: string): boolean {
  if (a === b) return true;
  const [compactA, compactB] = [a.replace(/ /g, ''), b.replace(/ /g, '')];
  if (compactA === compactB) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 3 && long.includes(short);
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
