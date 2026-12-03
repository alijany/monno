import { createWriteStream } from 'fs';
import { join } from 'path';
import { createInterface } from 'readline';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { EntityData } from '@mikro-orm/core';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import axios from 'axios';
import unzipper from 'unzipper';
import { CountryEntity } from './country.entity';
import { LocationAliasEntity } from './location-alias.entity';
import { LocationImportCounts } from './location-import-run.entity';
import {
  CITY_OVERRIDE_COLUMNS,
  GEONAMES_IMPORT_BATCH_SIZE,
  GEONAMES_TRANSLATION_ISO_LANGUAGE,
  GEONAMES_URLS,
  LocationAliasSource,
  LocationImportFailure,
  LocationImportStage,
} from './locations.constants';
import { normalizeLocationName } from './locations.util.normalize';
import { ProvinceEntity } from './province.entity';

/** A failure with a reason an administrator can be shown. */
export class LocationImportError extends Error {
  constructor(readonly reason: LocationImportFailure, message: string) {
    super(message);
  }
}

/** What the run that owns the catalogue gives the importer. */
export interface ImportSession {
  /** Uppercase ISO2; undefined imports every country. */
  countryIso2?: string;
  /** Exists for the length of the run; the owner removes it. */
  downloadDir: string;
  /** Aborted when the run is taken away or passes its deadline. */
  signal: AbortSignal;
  enter(stage: LocationImportStage): Promise<void>;
  /**
   * One bounded transaction, fenced on the run's ownership, that also records
   * `written` as progress.
   */
  write(
    written: Partial<LocationImportCounts>,
    work: (tx: SqlEntityManager) => Promise<void>,
  ): Promise<void>;
}

/** Where an imported geonameId lives, under the name GeoNames gives it. */
interface PlaceRef {
  kind: 'city' | 'country' | 'province';
  id: number;
  nameEn: string;
}

/** GeoNames ids are one global id space across the three tables. */
type Places = Map<number, PlaceRef>;

interface AliasDraft {
  name: string;
  language: string;
  isPreferred: boolean;
}

interface PlaceNames {
  /** Keyed by normalized name, so one place never repeats a spelling. */
  aliases: Map<string, AliasDraft>;
  fa?: { name: string; preferred: boolean };
}

const TABLE_BY_KIND: Record<PlaceRef['kind'], string> = {
  city: 'location_cities',
  country: 'location_countries',
  province: 'location_provinces',
};

/**
 * Imports GeoNames into the location tables (docs/engine/locations.md §Import
 * pipeline). Idempotent: places upsert by GeoNames' own id, and each place's
 * provider aliases are replaced in one transaction. Manual cities, operator
 * aliases and overridden fields are never written.
 *
 * Shared by the dashboard's background job and `tools/import-geonames.ts`;
 * `LocationImportService` owns the run around it.
 */
export async function importGeonames(session: ImportSession): Promise<void> {
  const places: Places = new Map();

  await session.enter(LocationImportStage.COUNTRIES);
  const countries = await importCountries(session, places);

  await session.enter(LocationImportStage.PROVINCES);
  const provinces = await importProvinces(session, places, countries);

  await session.enter(LocationImportStage.CITIES);
  await importCities(session, places, countries, provinces);

  await session.enter(LocationImportStage.NAMES);
  const names = await readNames(session, places);

  await session.enter(LocationImportStage.ALIASES);
  await replaceNames(session, places, names);
}

/**
 * `em.upsertMany`'s raw multi-row INSERT bypasses entity hydration, so
 * `BaseEntity`'s `onCreate` hooks for `created_at`/`updated_at` never run —
 * every row needs them supplied explicitly or the NOT NULL columns fail.
 */
function timestamps() {
  const now = new Date();
  return { created_at: now, updated_at: now };
}

/** Step 1 — `countryInfo.txt` (plain tab-separated text, `#`-prefixed header). */
async function importCountries(
  session: ImportSession,
  places: Places,
): Promise<Map<string, number>> {
  const text = await fetchText(session, GEONAMES_URLS.countryInfo);
  const data: EntityData<CountryEntity>[] = [];
  let listed = 0;

  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const cols = line.split('\t');
    const iso2 = cols[0];
    const geonameId = Number(cols[16]);
    if (!iso2 || !geonameId) continue;
    listed += 1;
    if (session.countryIso2 && iso2 !== session.countryIso2) continue;

    data.push({
      ...timestamps(),
      geonameId,
      iso2,
      iso3: cols[1] || undefined,
      nameEn: cols[4],
      capital: cols[5] || undefined,
      continent: cols[8] || undefined,
    });
  }
  if (!listed) {
    throw new LocationImportError(
      LocationImportFailure.DOWNLOAD_FAILED,
      'countryInfo.txt held no countries',
    );
  }
  if (!data.length) {
    throw new LocationImportError(
      LocationImportFailure.UNKNOWN_COUNTRY,
      `GeoNames lists no country ${session.countryIso2}`,
    );
  }

  const byIso2 = new Map<string, number>();
  await session.write({ countries: data.length }, async (tx) => {
    const saved = await tx.upsertMany(CountryEntity, data, {
      onConflictFields: ['geonameId'],
      batchSize: GEONAMES_IMPORT_BATCH_SIZE,
    });
    for (const { id, iso2, geonameId, nameEn } of saved) {
      byIso2.set(iso2, id);
      places.set(geonameId, { kind: 'country', id, nameEn });
    }
  });
  return byIso2;
}

/** Step 2 — `admin1CodesASCII.txt`: `code\tname\tasciiname\tgeonameid`. */
async function importProvinces(
  session: ImportSession,
  places: Places,
  countriesByIso2: Map<string, number>,
): Promise<Map<string, number>> {
  const text = await fetchText(session, GEONAMES_URLS.admin1Codes);
  const data: EntityData<ProvinceEntity>[] = [];

  for (const line of text.split('\n')) {
    if (!line) continue;
    const [code, nameEn, , geonameIdStr] = line.split('\t');
    // A territory countryInfo.txt doesn't list, or a country outside the
    // scope: skip rather than dangle the FK.
    const country = countriesByIso2.get(code?.split('.')[0]);
    if (!country) continue;

    data.push({
      ...timestamps(),
      geonameId: Number(geonameIdStr),
      country,
      code,
      nameEn,
    });
  }

  const byCode = new Map<string, number>();
  if (!data.length) return byCode;
  await session.write({ provinces: data.length }, async (tx) => {
    const saved = await tx.upsertMany(ProvinceEntity, data, {
      onConflictFields: ['geonameId'],
      batchSize: GEONAMES_IMPORT_BATCH_SIZE,
    });
    for (const { id, code, geonameId, nameEn } of saved) {
      byCode.set(code, id);
      places.set(geonameId, { kind: 'province', id, nameEn });
    }
  });
  return byCode;
}

/** One city as the upsert's `jsonb_to_recordset` reads it. */
interface CityRow {
  geoname_id: number;
  country_id: number;
  province_id: number | null;
  name_en: string;
  latitude: number;
  longitude: number;
  population: number;
  timezone: string | null;
}

/** Step 3 — `cities1000.zip`, streamed and upserted in batches. */
async function importCities(
  session: ImportSession,
  places: Places,
  countriesByIso2: Map<string, number>,
  provincesByCode: Map<string, number>,
): Promise<void> {
  let batch: CityRow[] = [];
  const flush = async () => {
    if (!batch.length) return;
    const rows = batch;
    batch = [];
    await session.write({ cities: rows.length }, async (tx) => {
      const saved = await upsertCities(tx, rows);
      const idByGeoname = new Map(saved.map((r) => [r.geoname_id, r.id]));
      for (const row of rows) {
        places.set(row.geoname_id, {
          kind: 'city',
          id: idByGeoname.get(row.geoname_id),
          // The provider's name, not the stored one: an override has its own
          // alias rows, and the provider's spelling must stay a lookup key.
          nameEn: row.name_en,
        });
      }
    });
  };

  for await (const line of zipLines(
    session,
    GEONAMES_URLS.cities,
    'cities1000.txt',
  )) {
    if (!line) continue;
    const cols = line.split('\t');
    const countryCode = cols[8];
    const country = countriesByIso2.get(countryCode);
    if (!country) continue;

    batch.push({
      geoname_id: Number(cols[0]),
      country_id: country,
      province_id: provincesByCode.get(`${countryCode}.${cols[10]}`) ?? null,
      // asciiname (col 2) over name (col 1): the former is diacritic-free,
      // which is what "English" means for every other GeoNames consumer.
      name_en: cols[2] || cols[1],
      latitude: Number(cols[4]),
      longitude: Number(cols[5]),
      population: Number(cols[14]) || 0,
      timezone: cols[17] || null,
    });
    if (batch.length >= GEONAMES_IMPORT_BATCH_SIZE) await flush();
  }
  await flush();
}

/**
 * Raw SQL because `upsertMany` cannot merge per row: an overridden field keeps
 * its stored value. Deciding that in the statement, against the row version it
 * locks, is what makes an edit saved mid-run survive.
 */
function upsertCities(
  tx: SqlEntityManager,
  rows: CityRow[],
): Promise<{ id: number; geoname_id: number }[]> {
  const merges = Object.entries(CITY_OVERRIDE_COLUMNS)
    // Persian names come from the alternate names, not from this file.
    .filter(([field]) => field !== 'nameFa')
    .map(
      ([field, column]) =>
        `${column} = CASE WHEN '${field}' = ANY(c.overridden_fields)
                          THEN c.${column} ELSE excluded.${column} END`,
    );
  return tx.execute<{ id: number; geoname_id: number }[]>(
    `INSERT INTO location_cities AS c
       (created_at, updated_at, geoname_id, country_id, province_id, name_en,
        latitude, longitude, population, timezone)
     SELECT now(), now(), r.*
       FROM jsonb_to_recordset(?::jsonb) AS r(
         geoname_id int, country_id int, province_id int, name_en text,
         latitude real, longitude real, population int, timezone text)
     ON CONFLICT (geoname_id) DO UPDATE SET
       updated_at = excluded.updated_at,
       ${merges.join(',\n       ')}
     RETURNING c.id, c.geoname_id`,
    [JSON.stringify(rows)],
  );
}

/**
 * Step 4 — `alternateNamesV2.zip`, streamed once (~1.5GB uncompressed), reading
 * each place's best Persian name and every spelling the resolver may look up
 * (docs/engine/tour-destination-resolution.md §3). Writes nothing, so a failed
 * download leaves the current aliases in place.
 *
 * The kept rows are held in memory until they are applied: the file is not
 * grouped by place, and a full world run keeps about 205k of them.
 *
 * Aliases are kept for cities and countries only — those are the two levels
 * {@link LocationResolverService} resolves to. Historic names are skipped:
 * "Constantinople" resolving to Istanbul is a false-match source.
 */
async function readNames(
  session: ImportSession,
  places: Places,
): Promise<Map<number, PlaceNames>> {
  const names = new Map<number, PlaceNames>();
  for (const geonameId of places.keys()) {
    names.set(geonameId, { aliases: new Map() });
  }

  for await (const line of zipLines(
    session,
    GEONAMES_URLS.alternateNames,
    'alternateNamesV2.txt',
  )) {
    if (!line) continue;
    const cols = line.split('\t');
    const language = cols[2];
    if (language !== 'fa' && language !== 'en') continue;

    const place = names.get(Number(cols[1]));
    const name = cols[3];
    // col 7 = isHistoric.
    if (!place || !name || cols[7] === '1') continue;

    const preferred = cols[4] === '1';
    if (
      language === GEONAMES_TRANSLATION_ISO_LANGUAGE &&
      (!place.fa || (preferred && !place.fa.preferred))
    ) {
      place.fa = { name, preferred };
    }
    addAlias(place, name, language, preferred);
  }

  // The provider's own names are lookup keys too — a place whose only spelling
  // is its `nameEn`/`nameFa` must still resolve.
  for (const [geonameId, place] of names) {
    addAlias(place, places.get(geonameId).nameEn, 'en', true);
    if (place.fa) addAlias(place, place.fa.name, 'fa', true);
  }
  return names;
}

function addAlias(
  place: PlaceNames,
  name: string,
  language: string,
  isPreferred: boolean,
): void {
  const normalizedName = normalizeLocationName(name);
  // Names that normalize to nothing are not lookup keys.
  if (!normalizedName || place.aliases.has(normalizedName)) return;
  place.aliases.set(normalizedName, { name, language, isPreferred });
}

/**
 * Step 5 — swap each place's provider aliases and Persian name for the ones
 * just read, a bounded batch of places per transaction. A reader sees a place's
 * old aliases or its new ones, never neither, and stopping between batches
 * leaves nothing a retry would duplicate.
 */
async function replaceNames(
  session: ImportSession,
  places: Places,
  names: Map<number, PlaceNames>,
): Promise<void> {
  for (const kind of ['country', 'province', 'city'] as const) {
    const ofKind = [...places].filter(([, place]) => place.kind === kind);

    for (let i = 0; i < ofKind.length; i += GEONAMES_IMPORT_BATCH_SIZE) {
      const chunk = ofKind.slice(i, i + GEONAMES_IMPORT_BATCH_SIZE);
      const aliases: EntityData<LocationAliasEntity>[] = [];
      const namesFa: [number, string][] = [];

      for (const [geonameId, place] of chunk) {
        const read = names.get(geonameId);
        if (read.fa) namesFa.push([place.id, read.fa.name]);
        if (kind === 'province') continue;
        for (const [normalizedName, alias] of read.aliases) {
          aliases.push({
            ...timestamps(),
            ...alias,
            normalizedName,
            source: LocationAliasSource.GEONAMES,
            [kind]: place.id,
          });
        }
      }

      await session.write({ aliases: aliases.length }, async (tx) => {
        if (kind !== 'province') {
          await tx.nativeDelete(LocationAliasEntity, {
            source: LocationAliasSource.GEONAMES,
            [kind]: { $in: chunk.map(([, place]) => place.id) },
          });
          for (let j = 0; j < aliases.length; j += GEONAMES_IMPORT_BATCH_SIZE) {
            await tx.insertMany(
              LocationAliasEntity,
              aliases.slice(j, j + GEONAMES_IMPORT_BATCH_SIZE) as never[],
            );
          }
        }
        await updateNamesFa(tx, kind, namesFa);
      });
    }
  }
}

async function updateNamesFa(
  tx: SqlEntityManager,
  kind: PlaceRef['kind'],
  entries: [number, string][],
): Promise<void> {
  if (!entries.length) return;
  const values = entries.map(() => '(?::int, ?::text)').join(', ');
  // The table is one of this file's constants, never user input; values are
  // bound.
  await tx.execute(
    `UPDATE ${TABLE_BY_KIND[kind]} AS t SET name_fa = v.name_fa
       FROM (VALUES ${values}) AS v(id, name_fa)
      WHERE t.id = v.id${
        kind === 'city' ? ` AND NOT 'nameFa' = ANY(t.overridden_fields)` : ''
      }`,
    entries.flat(),
  );
}

// --- download / parse helpers ---

function downloadFailed(
  session: ImportSession,
  url: string,
  cause: unknown,
): Error {
  // An abort surfaces as a broken download; report why it was aborted instead.
  session.signal.throwIfAborted();
  return new LocationImportError(
    LocationImportFailure.DOWNLOAD_FAILED,
    `Could not read ${url}: ${(cause as Error)?.message}`,
  );
}

async function fetchText(session: ImportSession, url: string): Promise<string> {
  try {
    const response = await axios.get<string>(url, {
      responseType: 'text',
      signal: session.signal,
    });
    return response.data;
  } catch (err) {
    throw downloadFailed(session, url, err);
  }
}

/** Download a zip and yield one entry's lines, never buffering the entry. */
async function* zipLines(
  session: ImportSession,
  url: string,
  entryName: string,
): AsyncGenerator<string> {
  const { signal } = session;
  let source: Readable;
  try {
    const zipPath = join(session.downloadDir, `${entryName}.zip`);
    const response = await axios.get<Readable>(url, {
      responseType: 'stream',
      signal,
    });
    await pipeline(response.data, createWriteStream(zipPath), { signal });

    // Exact match, not a suffix check: alternateNamesV2.zip ships a second
    // `.txt` entry (`iso-languagecodes.txt`) alongside the one we want.
    const directory = await unzipper.Open.file(zipPath);
    const entry = directory.files.find((file) => file.path === entryName);
    if (!entry) throw new Error(`no entry "${entryName}"`);
    source = entry.stream();
  } catch (err) {
    throw downloadFailed(session, url, err);
  }

  // readline does not forward its input's errors, and an unhandled stream
  // error would take the whole API process down with it.
  let failure: Error | undefined;
  const lines = createInterface({ input: source, crlfDelay: Infinity });
  source.on('error', (err: Error) => {
    failure = err;
    lines.close();
  });
  try {
    for await (const line of lines) {
      if (signal.aborted) break;
      yield line;
    }
  } finally {
    lines.close();
    source.destroy();
  }
  signal.throwIfAborted();
  if (failure) throw downloadFailed(session, url, failure);
}
