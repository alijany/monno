import { z } from 'zod';

/**
 * The M3 ground-truth contract: what the LLM labels a tour detail page as
 * (§6.2 of the engine design, "LLM as ground truth, once").
 *
 * Deliberate design: price and date values are captured as **raw text,
 * verbatim as printed** (`priceText`, `departureDateText`, …) rather than
 * asking the model for numbers/ISO dates. Normalization to comparable form
 * happens in code through the *same* whitelisted transform library the
 * recipe executor uses (`parsePrice`, `parseDate:jalali`, `detectCurrency`),
 * so the comparison measures whether the recipe *located the same fact* —
 * not whether the LLM can do Jalali calendar math or thousand-separator
 * arithmetic, which is exactly the error class we must keep out of the
 * ground truth.
 */

export interface GroundTruthVariant {
  /** Hotel/option name as printed. */
  hotelName: string | null;
  /** Room/occupancy basis as printed next to the lead price (e.g. دو تخته). */
  roomBasis: string | null;
  /** The option's lead price verbatim, including the currency word. */
  priceText: string | null;
}

export interface GroundTruthExtraction {
  title: string | null;
  destination: string | null;
  origin: string | null;
  /** Number of nights as an integer (۶ شب -> 6). */
  nights: number | null;
  /** Only when the page offers exactly ONE hotel; multi-option pages keep
   *  this null and list options under {@link variants} (M2.5 denorm rule). */
  hotelName: string | null;
  hotelStars: number | null;
  /** Departure date verbatim as printed (any calendar, any digits). */
  departureDateText: string | null;
  returnDateText: string | null;
  /** The tour's advertised starting ("از") price verbatim, incl. currency. */
  priceText: string | null;
  /** Bookability as stated by the page itself. */
  capacityStatus: 'available' | 'filled' | 'unknown';
  /** One entry per selectable hotel/package option, in page order. */
  variants: GroundTruthVariant[];
}

const nullableString = z.union([z.string(), z.null()]);
const nullableNumber = z.union([z.number(), z.null()]);

/** Empty strings and whitespace are "not printed" — normalize to null. */
const emptyToNull = (value: string | null): string | null => {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
};

export const groundTruthVariantSchema = z.object({
  hotelName: nullableString.transform(emptyToNull),
  roomBasis: nullableString.transform(emptyToNull),
  priceText: nullableString.transform(emptyToNull),
});

export const groundTruthSchema = z.object({
  title: nullableString.transform(emptyToNull),
  destination: nullableString.transform(emptyToNull),
  origin: nullableString.transform(emptyToNull),
  nights: nullableNumber,
  hotelName: nullableString.transform(emptyToNull),
  hotelStars: nullableNumber,
  departureDateText: nullableString.transform(emptyToNull),
  returnDateText: nullableString.transform(emptyToNull),
  priceText: nullableString.transform(emptyToNull),
  capacityStatus: z.enum(['available', 'filled', 'unknown']),
  variants: z.array(groundTruthVariantSchema),
});

/** Validate/normalize an LLM response (the retry hook of completeStructured). */
export function parseGroundTruth(raw: unknown): GroundTruthExtraction {
  return groundTruthSchema.parse(raw) as GroundTruthExtraction;
}

/**
 * JSON Schema sent as the structured-output `response_format`. Written in
 * strict mode shape (every key required, null via type union) — models
 * without native json_schema support fall back to JSON mode and are still
 * gated by {@link parseGroundTruth}.
 */
export const GROUND_TRUTH_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: [
    'title',
    'destination',
    'origin',
    'nights',
    'hotelName',
    'hotelStars',
    'departureDateText',
    'returnDateText',
    'priceText',
    'capacityStatus',
    'variants',
  ],
  properties: {
    title: { type: ['string', 'null'] },
    destination: { type: ['string', 'null'] },
    origin: { type: ['string', 'null'] },
    nights: { type: ['integer', 'null'] },
    hotelName: { type: ['string', 'null'] },
    hotelStars: { type: ['integer', 'null'] },
    departureDateText: { type: ['string', 'null'] },
    returnDateText: { type: ['string', 'null'] },
    priceText: { type: ['string', 'null'] },
    capacityStatus: {
      type: 'string',
      enum: ['available', 'filled', 'unknown'],
    },
    variants: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['hotelName', 'roomBasis', 'priceText'],
        properties: {
          hotelName: { type: ['string', 'null'] },
          roomBasis: { type: ['string', 'null'] },
          priceText: { type: ['string', 'null'] },
        },
      },
    },
  },
};

/**
 * Labeling instructions. The invariants mirror the extraction engine's own
 * (explicit unknown, never guess) so the two sides are comparable, and the
 * raw-text rule keeps normalization on our side of the boundary.
 */
export const GROUND_TRUTH_SYSTEM_PROMPT = `You are labeling one travel-agency tour detail page (Iranian market, mostly Persian text) for extraction quality assurance. You will receive the page URL and its simplified HTML. Return ONLY a JSON object matching the requested schema.

Rules — follow them exactly:
- Extract only what is printed on the page. If a value is not stated, use null. NEVER infer, guess, or compute a value that is not literally there.
- Copy raw values VERBATIM as printed: keep Persian/Arabic digits, thousand separators, and currency words exactly as they appear. Do not translate, convert calendars, or normalize numbers.
- "priceText": the tour's advertised starting price ("از / شروع قیمت") including its currency word, e.g. "۴۳,۶۹۰,۰۰۰ تومان". If the page prices per hotel option, this is the cheapest option's lead price.
- "departureDateText"/"returnDateText": the departure/return date exactly as printed (e.g. "1405/05/02"). If the page offers SEVERAL departure dates (a date picker or list of departures), use the first/earliest listed one — the market convention for "the" departure. Ignore dates that belong to other/related tours.
- "nights"/"hotelStars": plain integers (e.g. "۶ شب" -> 6). Star counts must be numerically stated or unambiguously countable; otherwise null.
- "hotelName": only when the page offers exactly ONE hotel. If the page lists multiple selectable hotel/package options, set it to null and enumerate every option under "variants" in page order; each option's "priceText" is its lead/first advertised price (typically double occupancy / دو تخته) verbatim, and "roomBasis" is the occupancy label printed next to that price if any.
- "capacityStatus": "filled" only if the page itself states the tour is sold out/expired (تکمیل ظرفیت، منقضی شده); "available" if it affirms bookability (موجود، محدود); otherwise "unknown". Prefer the page's own specific banner over generic badges.
- Ignore navigation menus, footers, and related/suggested tour cards — label only the page's own tour.`;

/** Per-page user message: URL + the trimmed HTML the label must describe. */
export function buildGroundTruthUserMessage(
  url: string,
  trimmedHtml: string,
): string {
  return `Page URL: ${url}\n\nSimplified page HTML:\n${trimmedHtml}`;
}
