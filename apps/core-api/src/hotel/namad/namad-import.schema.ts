import { z } from 'zod';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';

export const NAMAD_LIST_URL = 'https://mystdash.mcth.ir/api/Eghamat/GetList';
export const NAMAD_UPLOAD_BYTES = 90_000;

const sourceId = z.string().trim().min(1).max(64).regex(/^\d+$/);
const sourceLabel = z
  .string()
  .max(200)
  .refine((value) => !!value.trim());
const scopeFields = { id: sourceId.nullish(), label: sourceLabel };
const scalar = z.union([z.string().max(200), z.boolean(), z.number()]);

export const namadRowSchema = z.object({
  id: z.union([sourceId, z.number().int().positive().safe()]).nullish(),
  code: z.string().trim().max(64).nullish(),
  title: z.string().trim().max(200).nullish(),
  titleEn: z.string().trim().max(200).nullish(),
  addr: z.string().max(2000).nullish(),
  tel: z.string().max(200).nullish(),
  webSite: z.string().max(255).nullish(),
  star: z.union([z.string().max(200), z.number()]).nullish(),
  map: z.string().max(200).nullish(),
  eghamatTypeTitle: z.string().max(200).nullish(),
  degreeTitle: z.string().max(200).nullish(),
  stActivity: scalar.nullish(),
  stActivityTitle: z.string().max(200).nullish(),
  provinceTitle: z.string().max(200).nullish(),
  cityTitle: z.string().max(200).nullish(),
});

export const NAMAD_ROW_FIELDS = Object.keys(namadRowSchema.shape);

const snapshotSchema = z
  .object({
    sourceUrl: z.literal(NAMAD_LIST_URL),
    observedAt: z
      .string()
      .datetime({ offset: true })
      .refine((value) => Date.parse(value) <= Date.now() + 5 * 60_000),
    parent: z.object({
      ...scopeFields,
      level: z.enum(['province', 'freeZone']),
    }),
    child: z.object({
      ...scopeFields,
      level: z.enum(['settlement', 'county']),
    }),
    propertyTypeId: z.literal('1'),
    coordinateOrder: z.literal('lat,lng'),
    rows: z.array(z.unknown()).max(30),
  })
  .strict();

export type NamadSnapshot = z.infer<typeof snapshotSchema>;
export type NamadSourceRow = z.infer<typeof namadRowSchema>;
export type NamadOfficial = Omit<NamadSnapshot, 'rows'> & {
  row: NamadSourceRow;
  pinRejected?: boolean;
};

const fallbackPinSchema = z
  .object({
    source: z.enum(['hotel', 'agency', 'osm']),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    precision: z.enum(['entrance', 'property', 'footprint']),
    reference: z.string().trim().min(1).max(500),
    comparison: z.string().trim().min(1).max(500),
  })
  .strict();

const reviewSchema = z
  .object({
    revision: z.string().regex(/^[a-f0-9]{64}$/),
    cityId: z.number().int().positive().max(2_147_483_647).optional(),
    localityEvidence: z.string().trim().min(1).max(500).optional(),
    hotelId: z.number().int().positive().max(2_147_483_647).optional(),
    confirmDistinct: z.boolean().optional(),
    pin: z.enum(['keep', 'namad']).or(fallbackPinSchema).optional(),
    defer: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) =>
      !!value.cityId === !!value.localityEvidence &&
      !(value.hotelId && value.confirmDistinct),
    {
      message:
        'Send a city with locality evidence, and choose one hotel identity.',
    },
  );

export type NamadReviewRequest = z.infer<typeof reviewSchema>;
export type NamadReview = Omit<NamadReviewRequest, 'revision'> & {
  reviewedBy?: number;
  reviewedAt?: string;
};
export type FallbackPin = z.infer<typeof fallbackPinSchema>;
export type Point = Pick<FallbackPin, 'latitude' | 'longitude'>;
export interface HotelPinEvidence {
  source: FallbackPin['source'] | 'manual' | 'namad';
  precision: FallbackPin['precision'];
  reviewState: 'reviewed' | 'validated';
  observedAt: string;
  reference?: string;
  comparison?: string;
  reviewedBy?: number;
}

export function parseNamadSnapshot(value: unknown): NamadSnapshot {
  const parsed = snapshotSchema.safeParse(value);
  if (
    !parsed.success ||
    Buffer.byteLength(JSON.stringify(value)) > NAMAD_UPLOAD_BYTES
  ) {
    throw new CodedBadRequestException(
      'hotel.namad.invalid_snapshot',
      'Send one Namad hotel list snapshot with its query scope, observation date, and up to 30 rows (90 KB).',
    );
  }
  // Keep the public list projection, even when a row fails validation.
  parsed.data.rows = projectNamadRows(parsed.data.rows);
  return parsed.data;
}

export function projectNamadRows(rows: unknown[]): unknown[] {
  return rows.map((row) =>
    row && typeof row === 'object' && !Array.isArray(row)
      ? Object.fromEntries(
          Object.entries(row).filter(([field]) =>
            NAMAD_ROW_FIELDS.includes(field),
          ),
        )
      : null,
  );
}

export function parseNamadReview(value: unknown): NamadReviewRequest {
  const parsed = reviewSchema.safeParse(value);
  if (!parsed.success) {
    throw new CodedBadRequestException(
      'hotel.namad.invalid_review',
      'Check the review evidence, selection and coordinates.',
    );
  }
  return parsed.data;
}
