import { z } from 'zod';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';
import {
  NAMAD_LIST_URL,
  projectNamadRows,
  type NamadSnapshot,
} from './namad-import.schema';

const API = 'https://mystdash.mcth.ir/api/Eghamat';
const sourceId = z.string().regex(/^[1-9]\d{0,8}$/);
const filtersSchema = z
  .object({
    regionId: sourceId.optional(),
    localityId: sourceId.optional(),
  })
  .strict()
  .refine(({ localityId, regionId }) => !localityId || !!regionId);
const optionSchema = z.object({
  id: z.number().int().nonnegative(),
  title: z.string().trim().min(1).max(200),
});
const optionsSchema = z.array(optionSchema);
const listSchema = z.object({
  isSuccess: z.literal(true),
  data: z.array(z.unknown()),
});

export type NamadFilters = z.infer<typeof filtersSchema>;
export type NamadRegion = NamadSnapshot['parent'] & { id: string };
export type NamadLocality = NamadSnapshot['child'] & { id: string };

export interface NamadScopeQuery {
  region: NamadRegion;
  locality?: NamadLocality;
}

export function parseNamadFilters(value: unknown): NamadFilters {
  const parsed = filtersSchema.safeParse(value);
  if (!parsed.success) throw invalidFilters();
  return parsed.data;
}

export function invalidFilters() {
  return new CodedBadRequestException(
    'hotel.namad.invalid_filters',
    'Select a Namad locality belonging to its region.',
  );
}

export async function namadRegions(): Promise<NamadRegion[]> {
  return optionsSchema
    .parse(await requestJson(`${API}/GetProvince`))
    .filter(({ id }) => id > 0)
    .map(({ id, title }) => ({
      id: String(id),
      label: title,
      level: title.startsWith('منطقه آزاد') ? 'freeZone' : 'province',
    }));
}

export async function namadLocalities(
  regionId: string,
): Promise<NamadLocality[]> {
  if (!sourceId.safeParse(regionId).success) throw invalidFilters();
  return z
    .object({ isSuccess: z.literal(true), data: optionsSchema })
    .parse(await requestJson(`${API}/GetCity/${regionId}`))
    .data.filter(({ id }) => id > 0)
    .map(({ id, title }) => ({
      id: String(id),
      label: title,
      level: regionId === '34' && id === 1370 ? 'settlement' : 'county',
    }));
}

export async function captureNamadSnapshot(
  parent: NamadSnapshot['parent'],
  child: NamadSnapshot['child'],
): Promise<NamadSnapshot> {
  if (!child.id) throw invalidFilters();
  const body = await requestJson(NAMAD_LIST_URL, {
    cityId: child.id,
    eghamatTypeId: '1',
    title: '',
    hasCapacity: false,
    star: '-1',
  });
  return {
    sourceUrl: NAMAD_LIST_URL,
    observedAt: new Date().toISOString(),
    parent,
    child,
    coordinateOrder: 'lat,lng',
    propertyTypeId: '1',
    rows: projectNamadRows(listSchema.parse(body).data),
  };
}

async function requestJson(url: string, query?: object): Promise<unknown> {
  const response = await fetch(url, {
    method: query ? 'POST' : 'GET',
    headers: {
      Origin: 'https://namad.mcth.ir',
      ...(query && { 'Content-Type': 'application/json' }),
    },
    body: query && JSON.stringify(query),
    signal: AbortSignal.timeout(20_000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error(`Namad returned HTTP ${response.status}.`);
  return response.json();
}
