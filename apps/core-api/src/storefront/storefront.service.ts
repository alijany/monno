import { EntityManager } from '@mikro-orm/core';
import { Injectable } from '@nestjs/common';
import { CodedNotFoundException } from 'src/libs/error/error.exception.coded';
import { resolveLocale } from 'src/libs/i18n/i18n.constants';
import {
  PartnerStatus,
  normalizePartnerSlug,
  partnerSlugProblem,
} from 'src/partner/partner.constants';
import { PartnerEntity } from 'src/partner/partner.entity';
import { listedOfferWhere } from 'src/partner-offer/partner-offer.listing';
import { PartnerSelectionEntity } from 'src/partner-selection/partner-selection.entity';
import { publicTourWhere, toPublicTour } from 'src/tour/tour.public.service';
import { TourEntity } from 'src/tour/tour.entity';
import {
  PublicStorefront,
  StorefrontOrigin,
  StorefrontTour,
  StorefrontToursQueryDto,
  StorefrontToursResponse,
} from './dtos/storefront.dto';

const DEFAULT_PAGE_SIZE = 12;

const TOUR_POPULATE = [
  'offer.tour',
  'offer.tour.agency',
  'offer.tour.variants',
  'offer.tour.destinationCity',
  'offer.tour.destinationCountry',
] as const;

/**
 * The public read model behind partner storefronts (E10-4).
 *
 * A storefront exists only for an `approved` partner, and lists only the
 * partner's selections that are listed to partners right now — the same
 * `listedOfferWhere()` the partner's own "My selection" uses to call a row
 * available, so the dashboard and the storefront can never disagree about
 * which tours are on show. Anything else answers 404, and nothing here reveals
 * why: a suspended partner and a name nobody holds look the same.
 */
@Injectable()
export class StorefrontService {
  constructor(private readonly em: EntityManager) {}

  async get(slug: string): Promise<PublicStorefront> {
    const partner = await this.requireStorefront(slug);
    return {
      slug: partner.slug,
      displayName: partner.displayName,
      bio: partner.bio ?? undefined,
      channels: partner.channels,
    };
  }

  async tours(
    slug: string,
    query: StorefrontToursQueryDto,
  ): Promise<StorefrontToursResponse> {
    const partner = await this.requireStorefront(slug);
    const language = resolveLocale(query.language);

    const tourWhere = publicTourWhere({
      language,
      departureFrom: query.departureFrom,
      departureTo: query.departureTo,
    });
    // Price bounds join the open `$and`: `listedOfferWhere` sets its own
    // `priceAmount` condition on the tour, which a sibling key would replace.
    const and = tourWhere.$and as Record<string, unknown>[];
    if (query.priceMin != null) {
      and.push({ priceAmount: { $gte: query.priceMin } });
    }
    if (query.priceMax != null) {
      and.push({ priceAmount: { $lte: query.priceMax } });
    }
    if (query.originCityId) tourWhere.originCity = query.originCityId;

    const [rows, total] = await this.em.findAndCount(
      PartnerSelectionEntity,
      { partner: partner.id, offer: listedOfferWhere(tourWhere) },
      {
        populate: TOUR_POPULATE,
        orderBy: [{ position: 'ASC' }, { id: 'ASC' }],
        limit: query.limit ?? DEFAULT_PAGE_SIZE,
        offset: query.offset ?? 0,
      },
    );

    return {
      items: rows.map((row) => toStorefrontTour(row.offer.tour)),
      total,
      origins: await this.origins(partner.id, language),
    };
  }

  /**
   * One tour, only while it is a listed selection of this partner. Not
   * filtered by language, like the public detail view: a shared link keeps
   * working and the page moves the reader to the tour's own locale.
   */
  async tour(slug: string, tourId: number): Promise<StorefrontTour> {
    const partner = await this.requireStorefront(slug);
    const row = await this.em.findOne(
      PartnerSelectionEntity,
      {
        partner: partner.id,
        offer: listedOfferWhere({ ...publicTourWhere({}), id: tourId }),
      },
      { populate: TOUR_POPULATE },
    );
    if (!row) {
      throw new CodedNotFoundException(
        'storefront.tour_not_found',
        `Tour ${tourId} is not on this storefront`,
        { tourId },
      );
    }
    return toStorefrontTour(row.offer.tour);
  }

  /** Distinct origin cities over every listed selection in `language`. */
  private async origins(
    partnerId: number,
    language: ReturnType<typeof resolveLocale>,
  ): Promise<StorefrontOrigin[]> {
    const rows = await this.em.find(
      PartnerSelectionEntity,
      {
        partner: partnerId,
        offer: listedOfferWhere({
          ...publicTourWhere({ language }),
          originCity: { $ne: null },
        }),
      },
      { populate: ['offer.tour.originCity'] },
    );

    const byId = new Map<number, StorefrontOrigin>();
    for (const row of rows) {
      const city = row.offer.tour.originCity;
      if (city && !byId.has(city.id)) {
        byId.set(city.id, {
          cityId: city.id,
          nameEn: city.nameEn,
          nameFa: city.nameFa ?? undefined,
        });
      }
    }
    return [...byId.values()].sort((a, b) => a.nameEn.localeCompare(b.nameEn));
  }

  private async requireStorefront(raw: string): Promise<PartnerEntity> {
    const slug = normalizePartnerSlug(raw);
    const partner = partnerSlugProblem(slug)
      ? null
      : await this.em.findOne(PartnerEntity, {
          slug,
          status: PartnerStatus.APPROVED,
        });
    if (!partner) {
      throw new CodedNotFoundException(
        'storefront.not_found',
        `No storefront at ${slug}`,
        { slug },
      );
    }
    return partner;
  }
}

/**
 * The public projection minus the agency's direct contacts. Built from the
 * shared projection and then narrowed field by field, so the storefront gains
 * every new public fact without ever gaining a contact path.
 */
function toStorefrontTour(tour: TourEntity): StorefrontTour {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { sourceUrl, agency, ...rest } = toPublicTour(tour);
  return { ...rest, agency: { name: agency.name } };
}
