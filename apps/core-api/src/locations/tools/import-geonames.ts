/**
 * GeoNames importer — seeds `location_countries` / `location_provinces` /
 * `location_cities` (docs/engine/e9-locations.md). Idempotent (upserts by
 * GeoNames' own `geonameId`) and must be run manually — never wired into
 * `onModuleInit`, since `MigrationService` only ever diffs schema DDL, not
 * data (see the doc for why).
 *
 * Usage (from apps/core-api, DB up):
 *   pnpm exec ts-node -r tsconfig-paths/register \
 *     src/locations/tools/import-geonames.ts [--country=IR]
 *
 * `--country=XX` restricts every step to one ISO2 country — the fast path for
 * local/dev runs and for proving the pipeline without pulling the whole world
 * (full run: ~250 countries, ~4000 provinces, ~140k cities).
 */
import { createWriteStream } from 'fs';
import { mkdir, rm } from 'fs/promises';
import { createInterface } from 'readline';
import { pipeline } from 'stream/promises';
import { join } from 'path';
import axios from 'axios';
import { EntityData, EntityManager, MikroORM } from '@mikro-orm/core';
import { NestFactory } from '@nestjs/core';
import unzipper from 'unzipper';
import { AppModule } from 'src/app.module';
import { CityEntity } from '../city.entity';
import { CountryEntity } from '../country.entity';
import { LocationAliasEntity } from '../location-alias.entity';
import {
  GEONAMES_IMPORT_BATCH_SIZE,
  GEONAMES_TRANSLATION_ISO_LANGUAGE,
  GEONAMES_URLS,
} from '../locations.constants';
import { normalizeLocationName } from '../locations.util.normalize';
import { ProvinceEntity } from '../province.entity';

const TMP_DIR = join(__dirname, '.geonames-tmp');

interface ImportedRow {
  id: number;
  geonameId: number;
  nameEn: string;
}

/** Where an imported geonameId lives, for the alternate-names pass. */
interface PlaceRef {
  kind: 'city' | 'country' | 'province';
  id: number;
  nameEn: string;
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

async function main(): Promise<void> {
  const countryFilter = parseCountryArg(process.argv.slice(2));
  if (countryFilter)
    console.log(`Restricting import to country=${countryFilter}`);

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  const orm = app.get(MikroORM);
  const em = orm.em.fork();
  await mkdir(TMP_DIR, { recursive: true });

  try {
    console.log('Importing countries...');
    const { byIso2: countries, rows: countryRows } = await importCountries(
      em,
      countryFilter,
    );
    console.log(`  ${countryRows.length} countries`);

    console.log('Importing provinces (admin1)...');
    const { byCode: provinces, rows: provinceRows } = await importProvinces(
      em,
      countries,
      countryFilter,
    );
    console.log(`  ${provinceRows.length} provinces`);

    console.log('Importing cities...');
    const cityRows = await importCities(
      em,
      countries,
      provinces,
      countryFilter,
    );
    console.log(`  ${cityRows.length} cities`);

    // GeoNames ids are a single global id space, so one geonameId can only
    // ever belong to one of the three tables.
    const places = new Map<number, PlaceRef>();
    for (const row of countryRows)
      places.set(row.geonameId, { kind: 'country', ...row });
    for (const row of provinceRows)
      places.set(row.geonameId, { kind: 'province', ...row });
    for (const row of cityRows)
      places.set(row.geonameId, { kind: 'city', ...row });

    console.log('Importing names and aliases...');
    const { translated, aliases } = await importAliasesAndTranslations(
      em,
      places,
    );
    console.log(`  ${translated} ${GEONAMES_TRANSLATION_ISO_LANGUAGE} names`);
    console.log(`  ${aliases} aliases`);
  } finally {
    await rm(TMP_DIR, { recursive: true, force: true });
  }

  await app.close();
  process.exit(0);
}

/** Step 1 — `countryInfo.txt` (plain tab-separated text, `#`-prefixed header). */
async function importCountries(
  em: EntityManager,
  countryFilter?: string,
): Promise<{ byIso2: Map<string, ImportedRow>; rows: ImportedRow[] }> {
  const text = await fetchText(GEONAMES_URLS.countryInfo);
  const data: EntityData<CountryEntity>[] = [];

  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const cols = line.split('\t');
    const iso2 = cols[0];
    if (countryFilter && iso2 !== countryFilter) continue;
    const geonameId = Number(cols[16]);
    if (!iso2 || !geonameId) continue;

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

  const saved = await em.upsertMany(CountryEntity, data, {
    onConflictFields: ['geonameId'],
    batchSize: GEONAMES_IMPORT_BATCH_SIZE,
  });

  const byIso2 = new Map<string, ImportedRow>();
  const rows: ImportedRow[] = [];
  for (const country of saved) {
    const row = {
      id: country.id,
      geonameId: country.geonameId,
      nameEn: country.nameEn,
    };
    byIso2.set(country.iso2, row);
    rows.push(row);
  }
  return { byIso2, rows };
}

/** Step 2 — `admin1CodesASCII.txt`: `code\tname\tasciiname\tgeonameid`. */
async function importProvinces(
  em: EntityManager,
  countriesByIso2: Map<string, ImportedRow>,
  countryFilter?: string,
): Promise<{ byCode: Map<string, ImportedRow>; rows: ImportedRow[] }> {
  const text = await fetchText(GEONAMES_URLS.admin1Codes);
  const data: EntityData<ProvinceEntity>[] = [];

  for (const line of text.split('\n')) {
    if (!line) continue;
    const [code, nameEn, , geonameIdStr] = line.split('\t');
    const iso2 = code?.split('.')[0];
    if (!iso2 || (countryFilter && iso2 !== countryFilter)) continue;
    const country = countriesByIso2.get(iso2);
    // Country wasn't imported (e.g. a GeoNames admin1 row for a territory
    // countryInfo.txt doesn't list) — skip rather than dangle the FK.
    if (!country) continue;

    data.push({
      ...timestamps(),
      geonameId: Number(geonameIdStr),
      country: country.id,
      code,
      nameEn,
    });
  }

  const saved = await em.upsertMany(ProvinceEntity, data, {
    onConflictFields: ['geonameId'],
    batchSize: GEONAMES_IMPORT_BATCH_SIZE,
  });

  const byCode = new Map<string, ImportedRow>();
  const rows: ImportedRow[] = [];
  for (const province of saved) {
    const row = {
      id: province.id,
      geonameId: province.geonameId,
      nameEn: province.nameEn,
    };
    byCode.set(province.code, row);
    rows.push(row);
  }
  return { byCode, rows };
}

/**
 * Step 3 — `cities1000.zip`, streamed line-by-line and upserted in batches
 * (never buffered fully in memory; the world file is ~140k rows).
 */
async function importCities(
  em: EntityManager,
  countriesByIso2: Map<string, ImportedRow>,
  provincesByCode: Map<string, ImportedRow>,
  countryFilter?: string,
): Promise<ImportedRow[]> {
  const stream = await downloadZipEntryStream(
    GEONAMES_URLS.cities,
    'cities1000.txt',
  );

  const rows: ImportedRow[] = [];
  let batch: EntityData<CityEntity>[] = [];

  const flush = async () => {
    if (!batch.length) return;
    const saved = await em.upsertMany(CityEntity, batch, {
      onConflictFields: ['geonameId'],
      batchSize: GEONAMES_IMPORT_BATCH_SIZE,
    });
    for (const city of saved)
      rows.push({
        id: city.id,
        geonameId: city.geonameId,
        nameEn: city.nameEn,
      });
    batch = [];
  };

  for await (const line of iterateLines(stream)) {
    if (!line) continue;
    const cols = line.split('\t');
    const countryCode = cols[8];
    if (!countryCode || (countryFilter && countryCode !== countryFilter))
      continue;
    const country = countriesByIso2.get(countryCode);
    if (!country) continue;

    const admin1Code = cols[10] ? `${countryCode}.${cols[10]}` : undefined;
    const province = admin1Code ? provincesByCode.get(admin1Code) : undefined;

    batch.push({
      ...timestamps(),
      geonameId: Number(cols[0]),
      country: country.id,
      province: province?.id,
      // asciiname (col 2) over name (col 1): the former is diacritic-free,
      // which is what "English" means for every other GeoNames consumer.
      nameEn: cols[2] || cols[1],
      latitude: Number(cols[4]),
      longitude: Number(cols[5]),
      population: Number(cols[14]) || 0,
      timezone: cols[17] || undefined,
    });

    if (batch.length >= GEONAMES_IMPORT_BATCH_SIZE) await flush();
  }
  await flush();
  return rows;
}

/**
 * Step 4 — `alternateNamesV2.zip`, streamed once (it's large: every alternate
 * name for every place, every language — ~1.5GB uncompressed), doing double
 * duty in that single pass:
 *
 *  1. picks each place's best Persian name for the `name_fa` columns;
 *  2. builds the `location_aliases` lookup index the resolver matches against
 *     (docs/engine/tour-destination-resolution.md §3).
 *
 * Alias rows are written for cities and countries only — those are the two
 * levels {@link LocationResolverService} resolves to. Historic names are
 * skipped: "Constantinople" resolving to Istanbul is a false-match source.
 */
async function importAliasesAndTranslations(
  em: EntityManager,
  places: Map<number, PlaceRef>,
): Promise<{ translated: number; aliases: number }> {
  // Aliases are pure derived data, so a re-import rebuilds them rather than
  // trying to upsert: a nullable-FK conflict target can't express "same alias,
  // same place" in Postgres (NULLs compare distinct).
  await deleteExistingAliases(em, places);

  const stream = await downloadZipEntryStream(
    GEONAMES_URLS.alternateNames,
    'alternateNamesV2.txt',
  );

  const bestFa = new Map<number, { name: string; preferred: boolean }>();
  const writer = new AliasWriter(em);

  for await (const line of iterateLines(stream)) {
    if (!line) continue;
    const cols = line.split('\t');
    const language = cols[2];
    if (language !== 'fa' && language !== 'en') continue;

    const geonameId = Number(cols[1]);
    const place = places.get(geonameId);
    if (!place) continue;

    const name = cols[3];
    if (!name) continue;
    // col 7 = isHistoric.
    if (cols[7] === '1') continue;

    const preferred = cols[4] === '1';

    if (language === GEONAMES_TRANSLATION_ISO_LANGUAGE) {
      const existing = bestFa.get(geonameId);
      if (!existing || (preferred && !existing.preferred)) {
        bestFa.set(geonameId, { name, preferred });
      }
    }

    if (place.kind !== 'province') {
      await writer.add(place, name, language, preferred);
    }
  }

  // Canonical names are lookup keys too — a place whose only spelling is its
  // own `nameEn`/`nameFa` must still resolve.
  for (const [geonameId, place] of places) {
    if (place.kind === 'province') continue;
    await writer.add(place, place.nameEn, 'en', true);
    const fa = bestFa.get(geonameId);
    if (fa) await writer.add(place, fa.name, 'fa', true);
  }
  await writer.flush();

  const byTable = new Map<string, [number, string][]>();
  for (const [geonameId, { name }] of bestFa) {
    const place = places.get(geonameId)!;
    const table = TABLE_BY_KIND[place.kind];
    const list = byTable.get(table) ?? [];
    list.push([geonameId, name]);
    byTable.set(table, list);
  }

  let translated = 0;
  for (const [table, entries] of byTable) {
    translated += entries.length;
    await batchUpdateNameFa(em, table, entries);
  }
  return { translated, aliases: writer.written };
}

const TABLE_BY_KIND: Record<PlaceRef['kind'], string> = {
  city: 'location_cities',
  country: 'location_countries',
  province: 'location_provinces',
};

/**
 * Buffers alias rows and inserts them in batches — the world file yields far
 * too many to hold in memory before writing. Deduplicates within the run so a
 * place whose canonical name equals one of its aliases gets a single row.
 */
class AliasWriter {
  written = 0;
  private buffer: EntityData<LocationAliasEntity>[] = [];
  private readonly seen = new Set<string>();

  constructor(private readonly em: EntityManager) {}

  async add(
    place: PlaceRef,
    name: string,
    language: string,
    isPreferred: boolean,
  ): Promise<void> {
    const normalizedName = normalizeLocationName(name);
    // Names that normalize to nothing (punctuation-only) are not lookup keys.
    if (!normalizedName) return;

    const key = `${place.kind}:${place.id}:${normalizedName}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);

    this.buffer.push({
      ...timestamps(),
      normalizedName,
      name,
      language,
      isPreferred,
      city: place.kind === 'city' ? place.id : undefined,
      country: place.kind === 'country' ? place.id : undefined,
    });

    if (this.buffer.length >= GEONAMES_IMPORT_BATCH_SIZE) await this.flush();
  }

  async flush(): Promise<void> {
    if (!this.buffer.length) return;
    await this.em.insertMany(LocationAliasEntity, this.buffer);
    this.written += this.buffer.length;
    this.buffer = [];
  }
}

/** Drop the alias rows belonging to the places this run re-imported. */
async function deleteExistingAliases(
  em: EntityManager,
  places: Map<number, PlaceRef>,
): Promise<void> {
  const cityIds: number[] = [];
  const countryIds: number[] = [];
  for (const place of places.values()) {
    if (place.kind === 'city') cityIds.push(place.id);
    else if (place.kind === 'country') countryIds.push(place.id);
  }

  for (const [column, ids] of [
    ['city_id', cityIds],
    ['country_id', countryIds],
  ] as const) {
    for (let i = 0; i < ids.length; i += GEONAMES_IMPORT_BATCH_SIZE) {
      const chunk = ids.slice(i, i + GEONAMES_IMPORT_BATCH_SIZE);
      if (!chunk.length) continue;
      await em
        .getConnection()
        .execute(
          `DELETE FROM location_aliases WHERE ${column} IN (${chunk
            .map(() => '?')
            .join(', ')})`,
          chunk,
        );
    }
  }
}

/** Batched `UPDATE ... FROM (VALUES ...)` — one round trip per chunk, not per row. */
async function batchUpdateNameFa(
  em: EntityManager,
  tableName: string,
  entries: [number, string][],
): Promise<void> {
  for (let i = 0; i < entries.length; i += GEONAMES_IMPORT_BATCH_SIZE) {
    const chunk = entries.slice(i, i + GEONAMES_IMPORT_BATCH_SIZE);
    const values = chunk.map(() => '(?::int, ?::text)').join(', ');
    const params = chunk.flatMap(([geonameId, name]) => [geonameId, name]);
    // tableName is always one of this file's own constants above, never
    // user input — safe to interpolate; values are bound via `?` params.
    await em.getConnection().execute(
      `UPDATE ${tableName} AS t SET name_fa = v.name_fa
       FROM (VALUES ${values}) AS v(geoname_id, name_fa)
       WHERE t.geoname_id = v.geoname_id`,
      params,
    );
  }
}

// --- download / parse helpers ---

async function fetchText(url: string): Promise<string> {
  console.log(`  GET ${url}`);
  const response = await axios.get<string>(url, { responseType: 'text' });
  return response.data;
}

async function downloadZipEntryStream(
  url: string,
  entryName: string,
): Promise<NodeJS.ReadableStream> {
  console.log(`  GET ${url}`);
  const zipPath = join(
    TMP_DIR,
    `${Date.now()}-${Math.random().toString(36).slice(2)}.zip`,
  );
  const response = await axios.get<NodeJS.ReadableStream>(url, {
    responseType: 'stream',
  });
  await pipeline(response.data, createWriteStream(zipPath));

  // Exact match, not a suffix check: alternateNamesV2.zip ships a second
  // `.txt` entry (`iso-languagecodes.txt`) alongside the one we want.
  const directory = await unzipper.Open.file(zipPath);
  const entry = directory.files.find((file) => file.path === entryName);
  if (!entry) throw new Error(`Entry "${entryName}" not found in ${url}`);
  return entry.stream();
}

async function* iterateLines(
  stream: NodeJS.ReadableStream,
): AsyncGenerator<string> {
  const rl = createInterface({ input: stream, crlfDelay: Infinity });
  for await (const line of rl) yield line;
}

function parseCountryArg(argv: string[]): string | undefined {
  const arg = argv.find((a) => a.startsWith('--country='));
  return arg ? arg.split('=')[1]?.toUpperCase() : undefined;
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
