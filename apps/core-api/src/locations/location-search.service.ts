import { MikroORM } from '@mikro-orm/core';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SearchReport, SearchReportPlace } from './dtos/locations-admin.dto';
import { RecordPlaceSearchDto } from './dtos/locations.dto';
import { LocationSearchEntity } from './location-search.entity';
import {
  LOCATION_SEARCH_REPORT_DAYS,
  LOCATION_SEARCH_REPORT_LIMIT,
  LOCATION_SEARCH_RETENTION_DAYS,
  LocationSearchOutcome,
} from './locations.constants';
import { normalizeLocationName } from './locations.util.normalize';

const DAY_MS = 24 * 60 * 60 * 1000;

interface QueryRow {
  query: string;
  searches: number;
  picked: number;
  top_pick: string | null;
  average_index: number | null;
}

/**
 * What travelers type in the destination box and which suggestion they pick
 * (docs/engine/locations.md §Search insights). Anonymous by construction: the
 * record has no column that could hold who searched.
 *
 * Runs outside HTTP too (the retention cron), so it works on its own forks.
 */
@Injectable()
export class LocationSearchService {
  private readonly logger = new Logger(LocationSearchService.name);

  constructor(private readonly orm: MikroORM) {}

  async record(dto: RecordPlaceSearchDto): Promise<void> {
    const normalizedQuery = normalizeLocationName(dto.query);
    // Only spaces or invisible characters: nothing a report could group on.
    if (!normalizedQuery) return;

    const picked = dto.outcome === LocationSearchOutcome.PICKED;
    const em = this.fork();
    em.persist(
      em.create(LocationSearchEntity, {
        normalizedQuery,
        results: dto.results.map((place) => `${place.kind}:${place.id}`),
        outcome: dto.outcome,
        pickedIndex: picked ? dto.pickedIndex : undefined,
        locale: dto.locale,
      }),
    );
    await em.flush();
  }

  /** Deletes records past the retention window. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeExpired(): Promise<number> {
    const cutoff = new Date(
      Date.now() - LOCATION_SEARCH_RETENTION_DAYS * DAY_MS,
    );
    const deleted = await this.fork().nativeDelete(LocationSearchEntity, {
      created_at: { $lt: cutoff },
    });
    if (deleted) this.logger.log(`Deleted ${deleted} expired search records`);
    return deleted;
  }

  async report(): Promise<SearchReport> {
    const em = this.fork();
    const since = new Date(Date.now() - LOCATION_SEARCH_REPORT_DAYS * DAY_MS);

    const [totals] = await em.execute<SearchReport['totals'][]>(
      `SELECT count(*)::int AS searches,
              count(*) FILTER (WHERE outcome = 'picked')::int AS picked,
              count(*) FILTER (WHERE outcome = 'typed')::int AS typed,
              count(*) FILTER (WHERE outcome = 'cleared')::int AS cleared
         FROM location_searches
        WHERE created_at >= ?`,
      [since],
    );

    // Arrays are 1-based in SQL; picked_index is 0-based.
    const queries = await em.execute<QueryRow[]>(
      `SELECT normalized_query AS query,
              count(*)::int AS searches,
              count(*) FILTER (WHERE outcome = 'picked')::int AS picked,
              mode() WITHIN GROUP (ORDER BY results[picked_index + 1])
                FILTER (WHERE outcome = 'picked') AS top_pick,
              avg(picked_index) FILTER (WHERE outcome = 'picked')::float AS average_index
         FROM location_searches
        WHERE created_at >= ?
        GROUP BY normalized_query
        ORDER BY searches DESC, normalized_query
        LIMIT ?`,
      [since, LOCATION_SEARCH_REPORT_LIMIT],
    );

    const emptyQueries = await em.execute<SearchReport['emptyQueries']>(
      `SELECT normalized_query AS query, count(*)::int AS searches
         FROM location_searches
        WHERE created_at >= ? AND cardinality(results) = 0
        GROUP BY normalized_query
        ORDER BY searches DESC, normalized_query
        LIMIT ?`,
      [since, LOCATION_SEARCH_REPORT_LIMIT],
    );

    const places = await this.places(
      em,
      queries.flatMap((row) => (row.top_pick ? [row.top_pick] : [])),
    );

    return {
      days: LOCATION_SEARCH_REPORT_DAYS,
      totals,
      topQueries: queries.map((row) => ({
        query: row.query,
        searches: row.searches,
        picked: row.picked,
        topPick: row.top_pick ? places.get(row.top_pick) ?? null : null,
        averagePosition:
          row.average_index == null ? null : row.average_index + 1,
      })),
      emptyQueries,
    };
  }

  /** Names for `city:12` / `country:3` keys; one no longer stored is `removed`. */
  private async places(
    em: SqlEntityManager,
    keys: string[],
  ): Promise<Map<string, SearchReportPlace>> {
    const ids = { city: [] as number[], country: [] as number[] };
    const parsed = new Map<string, SearchReportPlace>();
    for (const key of new Set(keys)) {
      const [kind, id] = key.split(':');
      if ((kind !== 'city' && kind !== 'country') || !Number(id)) continue;
      ids[kind].push(Number(id));
      parsed.set(key, { kind, id: Number(id), removed: true });
    }

    const named = async (kind: 'city' | 'country', table: string) => {
      if (!ids[kind].length) return;
      const rows = await em.execute<
        { id: number; name_en: string; name_fa: string | null }[]
      >(`SELECT id, name_en, name_fa FROM ${table} WHERE id = ANY(?::int[])`, [
        `{${ids[kind].join(',')}}`,
      ]);
      for (const row of rows) {
        parsed.set(`${kind}:${row.id}`, {
          kind,
          id: row.id,
          nameEn: row.name_en,
          nameFa: row.name_fa ?? undefined,
          removed: false,
        });
      }
    };
    await named('city', 'location_cities');
    await named('country', 'location_countries');
    return parsed;
  }

  private fork(): SqlEntityManager {
    return this.orm.em.fork() as SqlEntityManager;
  }
}
