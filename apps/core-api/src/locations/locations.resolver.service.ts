import { EntityManager, EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { CityEntity } from './city.entity';
import { CountryEntity } from './country.entity';
import { LocationAliasEntity } from './location-alias.entity';
import { LocationAliasSource } from './locations.constants';
import { normalizeLocationName } from './locations.util.normalize';

/** Outcome of resolving one free-text place name. */
export enum LocationResolutionStatus {
  /** Exactly one distinct place matched — safe to apply. */
  RESOLVED = 'resolved',
  /** Two or more distinct places matched — never applied, always flagged. */
  AMBIGUOUS = 'ambiguous',
  /** Nothing matched. */
  UNMATCHED = 'unmatched',
}

/** One place an ambiguous lookup could have meant. */
export interface LocationCandidate {
  kind: 'city' | 'country';
  id: number;
  /** Absent for a manually added city. */
  geonameId?: number;
  name: string;
}

export interface LocationResolution {
  status: LocationResolutionStatus;
  /** Set only when status is RESOLVED. */
  city?: CityEntity;
  /** Set when a city resolved (its country) or a country resolved directly. */
  country?: CountryEntity;
  /** Populated only for AMBIGUOUS — the colliding places, for review. */
  candidates?: LocationCandidate[];
}

/**
 * Resolves free-text place names to structured locations
 * (docs/engine/tour-destination-resolution.md §3).
 *
 * Exact matching only, against the normalized alias index. Contains/fuzzy
 * matching is deliberately absent: auto-applying a "close enough" match is how
 * a wrong extraction ("عمان" on a Kashmir tour) becomes permanently-trusted
 * structured data. An unresolvable name leaves the FK null and keeps the raw
 * text — explicit unknown, never guessed (Invariant 4).
 */
@Injectable()
export class LocationResolverService {
  constructor(
    @InjectRepository(LocationAliasEntity)
    private readonly aliasRepository: EntityRepository<LocationAliasEntity>,
  ) {}

  /** Find distinct city targets after scoping aliases to the verified locality. */
  async findExactCities(
    text: string,
    countryId: number,
    provinceId: number | undefined,
    em: EntityManager = this.aliasRepository.getEntityManager(),
  ): Promise<CityEntity[]> {
    const aliases = await em.find(
      LocationAliasEntity,
      {
        normalizedName: normalizeLocationName(text),
        city: {
          country: countryId,
          ...(provinceId ? { province: provinceId } : {}),
        },
      },
      { populate: ['city', 'city.country', 'city.province'] },
    );
    return [...new Map(aliases.map(({ city }) => [city.id, city])).values()];
  }

  /** Every normalized name the alias index holds for one city. */
  async cityNames(
    cityId: number,
    em: EntityManager = this.aliasRepository.getEntityManager(),
  ): Promise<string[]> {
    const aliases = await em.find(
      LocationAliasEntity,
      { city: cityId },
      { fields: ['normalizedName'] },
    );
    return [...new Set(aliases.map((alias) => alias.normalizedName))];
  }

  async resolve(text?: string | null): Promise<LocationResolution> {
    const normalized = normalizeLocationName(text);
    if (!normalized) {
      return { status: LocationResolutionStatus.UNMATCHED };
    }

    const aliases = await this.aliasRepository.find(
      { normalizedName: normalized },
      { populate: ['city', 'city.country', 'country'] },
    );
    if (!aliases.length) {
      return { status: LocationResolutionStatus.UNMATCHED };
    }

    // Several aliases can point at the *same* place (canonical name plus an
    // alternate spelling that normalizes identically) — that is not ambiguity.
    // Collapse by target first, then judge.
    const byTarget = new Map<string, LocationAliasEntity>();
    for (const alias of aliases) {
      const key = alias.city
        ? `city:${alias.city.id}`
        : alias.country
        ? `country:${alias.country.id}`
        : null;
      // An alias pointing at neither is a data bug from the importer; skip it
      // rather than let it dilute the match count.
      if (!key) continue;
      // A provider row speaks for its place over an administrator's, because
      // `disambiguate` treats the two differently.
      const seen = byTarget.get(key);
      if (!seen || seen.source !== LocationAliasSource.GEONAMES) {
        byTarget.set(key, alias);
      }
    }

    let targets = [...byTarget.values()];
    if (!targets.length) {
      return { status: LocationResolutionStatus.UNMATCHED };
    }

    if (targets.length > 1) {
      targets = this.disambiguate(targets);
    }

    if (targets.length > 1) {
      return {
        status: LocationResolutionStatus.AMBIGUOUS,
        candidates: targets.map(toCandidate),
      };
    }

    const [match] = targets;
    if (match.city) {
      return {
        status: LocationResolutionStatus.RESOLVED,
        city: match.city,
        // Denormalized so country-level filtering is one predicate regardless
        // of how deep the match went.
        country: match.city.country,
      };
    }
    return {
      status: LocationResolutionStatus.RESOLVED,
      country: match.country,
    };
  }

  /**
   * Narrow a set of same-named places, or return it unchanged so the caller
   * reports AMBIGUOUS. Two rules, both about telling a real destination apart
   * from gazetteer noise — neither picks between plausible rivals.
   *
   * Both compare *cities only*. A city and a country sharing a name is a
   * genuine granularity question ("عمان" — the Iranian village 'Omman, or Oman
   * the country?) that population can't answer, so those always stay ambiguous.
   *
   * Neither rule applies when a place carries the name only because an
   * administrator said so: that is a stated fact, not gazetteer noise, and a
   * manual city's population is often simply not filled in.
   */
  private disambiguate(targets: LocationAliasEntity[]): LocationAliasEntity[] {
    if (targets.some((alias) => alias.country)) return targets;
    if (targets.some((a) => a.source !== LocationAliasSource.GEONAMES)) {
      return targets;
    }

    const cities = targets.filter((alias) => alias.city);
    if (cities.length !== targets.length) return targets;

    // 1. A city with no recorded population cannot be a destination. Without
    //    this, Iran's مشهد (pop 2.3M) loses to a same-named Afghan place at 0.
    const populated = cities.filter((alias) => alias.city.population > 0);
    if (!populated.length) return targets;
    if (populated.length === 1) return populated;

    // 2. A city dwarfing every rival wins. شیراز/Fars (1.25M) vs a village of
    //    1,995 is not a real ambiguity; 100x is where that stops being a call
    //    a human needs to make.
    const sorted = [...populated].sort(
      (a, b) => b.city.population - a.city.population,
    );
    const [top, runnerUp] = sorted;
    if (
      top.city.population >=
      runnerUp.city.population * POPULATION_DOMINANCE_RATIO
    ) {
      return [top];
    }
    return populated;
  }
}

/**
 * How much larger a city must be than every rival before it wins outright.
 * Deliberately steep: at 100x one candidate is a city and the other is a
 * hamlet that shares its name, which is not a judgment call. Anything closer
 * stays ambiguous for a human — measured on the full world import, that leaves
 * ~7,200 genuinely comparable collisions flagged and resolves ~630.
 */
const POPULATION_DOMINANCE_RATIO = 100;

function toCandidate(alias: LocationAliasEntity): LocationCandidate {
  if (alias.city) {
    return {
      kind: 'city',
      id: alias.city.id,
      geonameId: alias.city.geonameId ?? undefined,
      name: alias.city.nameEn,
    };
  }
  return {
    kind: 'country',
    id: alias.country.id,
    geonameId: alias.country.geonameId,
    name: alias.country.nameEn,
  };
}
