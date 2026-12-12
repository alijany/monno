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
import { PartnerAttributionService } from 'src/partner/partner-attribution.service';
import { listedOfferWhere } from 'src/partner-offer/partner-offer.listing';
import { PartnerSelectionEntity } from 'src/partner-selection/partner-selection.entity';
import { HeldSeats, heldSeatsOfTours } from 'src/tour-order/tour-order.seats';
import { publicTourWhere, toPublicTour } from 'src/tour/tour.public.service';
import { TourEntity } from 'src/tour/tour.entity';
import { StorefrontPageService } from './storefront-page.service';
import {
  PublicStorefront,
  StorefrontOrigin,
  StorefrontTour,
  StorefrontTourDetail,
  StorefrontToursQueryDto,
  StorefrontToursResponse,
} from './dtos/storefront.dto';

const DEFAULT_PAGE_SIZE = 12;

const TOUR_POPULATE = [
  'offer.tour',
  'offer.tour.agency',
  'offer.tour.variants',
  'offer.tour.departures',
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
  constructor(
    private readonly em: EntityManager,
    private readonly pages: StorefrontPageService,
    private readonly attributions: PartnerAttributionService,
  ) {}

  /**
   * The storefront and its home page document (E10-6). `language` only picks
   * the placeholder copy of the default template, for a partner who has not
   * saved a page.
   */
  async get(slug: string, language?: string): Promise<PublicStorefront> {
    const partner = await this.requireStorefront(slug);
    const { page, logoUrl, imageUrls } = await this.pages.publicPage(
      partner,
      resolveLocale(language),
    );
    return {
      slug: partner.slug,
      displayName: partner.displayName,
      bio: partner.bio ?? undefined,
      channels: partner.channels,
      page,
      logoUrl,
      imageUrls,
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
    // Bounds are toman; a foreign or mixed-currency amount cannot be compared
    // with them, so a bounded search keeps plain toman prices only.
    if (query.priceMin != null || query.priceMax != null) {
      and.push({ priceCurrency: 'IRT', priceAddOnAmount: null });
    }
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

    const tours = rows.map((row) => row.offer.tour);
    const held = await heldSeatsOfTours(this.em, tours);
    return {
      items: tours.map((tour) => toStorefrontTour(tour, held)),
      total,
      ...(await this.choices(partner.id, language)),
    };
  }

  /**
   * One tour, only while it is a listed selection of this partner. Not
   * filtered by language, like the public detail view: a shared link keeps
   * working and the page moves the reader to the tour's own locale.
   *
   * Carries the signed hand-off for the "View and book on Monno" action
   * (E10-5), minted per request so a link is never older than the page.
   */
  async tour(slug: string, tourId: number): Promise<StorefrontTourDetail> {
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
    const held = await heldSeatsOfTours(this.em, [row.offer.tour]);
    return {
      ...toStorefrontTour(row.offer.tour, held),
      handoffToken: this.attributions.issueToken(partner.id, row.offer.id),
    };
  }

  /**
   * The filter choices over every listed selection in `language`: its
   * distinct origin cities, and the span of the prices a price bound can
   * compare — plain toman amounts, as the bounded search keeps.
   */
  private async choices(
    partnerId: number,
    language: ReturnType<typeof resolveLocale>,
  ): Promise<Pick<StorefrontToursResponse, 'origins' | 'priceRange'>> {
    const rows = await this.em.find(
      PartnerSelectionEntity,
      {
        partner: partnerId,
        offer: listedOfferWhere(publicTourWhere({ language })),
      },
      { populate: ['offer.tour.originCity'] },
    );

    const byId = new Map<number, StorefrontOrigin>();
    let priceRange: StorefrontToursResponse['priceRange'] = null;
    for (const row of rows) {
      const tour = row.offer.tour;
      const price = tour.priceAmount;
      if (
        price != null &&
        tour.priceCurrency === 'IRT' &&
        tour.priceAddOnAmount == null
      ) {
        priceRange = {
          min: Math.min(priceRange?.min ?? price, price),
          max: Math.max(priceRange?.max ?? price, price),
        };
      }
      const city = tour.originCity;
      if (city && !byId.has(city.id)) {
        byId.set(city.id, {
          cityId: city.id,
          nameEn: city.nameEn,
          nameFa: city.nameFa ?? undefined,
        });
      }
    }
    const origins = [...byId.values()].sort((a, b) =>
      a.nameEn.localeCompare(b.nameEn),
    );
    return { origins, priceRange };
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
function toStorefrontTour(tour: TourEntity, held: HeldSeats): StorefrontTour {
  // Every storefront tour passes `listedOfferWhere()`, so it has an open offer.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { sourceUrl, agency, ...rest } = toPublicTour(
    tour,
    held,
    undefined,
    true,
  );
  return { ...rest, agency: { name: agency.name } };
}
