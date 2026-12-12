import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AgencyStatus } from 'src/agency/agency.constants';
import { CurrentAgency } from 'src/agency/decorators/current-agency.decorator';
import {
  AgencyScoped,
  RequireAgencyPermission,
} from 'src/agency/decorators/require-agency-permission.decorator';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyPermission } from 'src/agency/agency.permissions';
import {
  CreateMyTourDto,
  MyTour,
  MyToursQueryDto,
  MyToursResponse,
  RemoveTourImageDto,
  SetMyTourSeatsDto,
  toMyTour,
  UpdateMyTourDto,
} from './dtos/my-tour.dto';
import {
  SetDeparturesAvailabilityDto,
  SetVariantAvailabilityDto,
} from './dtos/tour.dto';
import { TourAssetService } from './tour.asset.service';
import { TOUR_IMAGE_MAX_BYTES, TOUR_IMAGE_MAX_COUNT } from './tour.constants';
import { TourService } from './tour.service';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';
import { UploadTooLargeFilter } from 'src/libs/error/error.filter.upload-limit';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';

/**
 * The agency's own tours (E4-4, "تورهای من") — what the crawler read from
 * their site plus what they entered by hand, in one list.
 *
 * Agency-scoped like `/agencies/me` and `/publishing/posts`, and for the same
 * reason: an endpoint that *cannot* address another agency's row is a stronger
 * guarantee than one that checks. The caller's agency comes from their
 * membership, never from the request — and writing a tour is a member's job,
 * so it needs `TOUR_WRITE` rather than ownership.
 *
 * Registered ahead of the admin {@link TourController} in the module so
 * `/tours/me` matches before `/tours/:id`.
 */
@Controller('tours/me')
@AgencyScoped(AgencyPermission.TOUR_WRITE)
export class TourMeController {
  constructor(
    private readonly tourService: TourService,
    private readonly assets: TourAssetService,
  ) {}

  /**
   * Always 200 — a user who hasn't registered an agency yet is at an ordinary
   * point in the setup flow, not an error (the pattern `/agencies/me` and the
   * planner board both use).
   */
  @Get()
  @RequireAgencyPermission()
  async list(
    @CurrentAgency({ optional: true }) agency: AgencyEntity | null,
    @Query(...validationPipes) query: MyToursQueryDto,
  ): Promise<MyToursResponse> {
    if (!agency) {
      return { agencyStatus: null, items: [], total: 0 };
    }

    const { items, total } = await this.tourService.listForAgency(
      agency.id,
      query,
    );
    const isActive = agency.status === AgencyStatus.ACTIVE;
    const ids = items.map((tour) => tour.id);
    const [offers, held] = await Promise.all([
      this.tourService.partnerOffersFor(ids),
      this.tourService.heldSeatsFor(items),
    ]);

    return {
      agencyStatus: agency.status,
      items: items.map((tour) =>
        toMyTour(tour, isActive, offers.get(tour.id), held),
      ),
      total,
    };
  }

  /**
   * One own tour, in the same projection as the list — the read-only reference
   * a lead's detail opens (docs/engine/e2-engagement-agent.md §2026-10 manual
   * tour reference). Agency read, not `TOUR_WRITE`: every member who handles
   * leads may look. Another agency's id reads as not found, and a tour the
   * source stopped showing stays readable with its warning.
   */
  @Get(':id')
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  detail(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ tour: MyTour }> {
    return this.present(agency, id);
  }

  @Post()
  async create(
    @CurrentAgency() agency: AgencyEntity,
    @Body(...formPipes) dto: CreateMyTourDto,
  ): Promise<{ tour: MyTour }> {
    const tour = await this.tourService.createOwnManual(agency.id, dto);

    return this.present(agency, tour.id);
  }

  /** Hand-entered tours only — a crawled row is refused with 409. */
  @Patch(':id')
  async update(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: UpdateMyTourDto,
  ): Promise<{ tour: MyTour }> {
    const tour = await this.tourService.updateOwnManual(agency.id, id, dto);

    return this.present(agency, tour.id);
  }

  /**
   * Mark dates full, or put them back on sale (E4-4). Allowed on crawled tours
   * too: capacity is a fact about *now* that a site usually doesn't carry, and
   * once the agency states it the crawl stops overwriting it (`tour.sink.ts`).
   */
  @Put(':id/availability')
  async setDeparturesAvailability(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: SetDeparturesAvailabilityDto,
  ): Promise<{ tour: MyTour }> {
    await this.tourService.setOwnDeparturesSoldOut(
      agency.id,
      id,
      dto.departureIds,
      dto.soldOut,
    );
    return this.present(agency, id);
  }

  /**
   * A date's seat count for Monno bookings (E10-7); null clears it. A member's
   * job like the sold-out switch, on crawled and hand-entered tours alike: the
   * crawl never writes it.
   */
  @Put(':id/seats')
  async setSeats(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: SetMyTourSeatsDto,
  ): Promise<{ tour: MyTour }> {
    await this.tourService.setOwnSeatCapacity(
      agency.id,
      id,
      dto.departureId,
      dto.capacity,
    );
    return this.present(agency, id);
  }

  /**
   * The sold-out switch of one hotel option, for every date. Allowed on
   * crawled tours for the same reason the dates are: the channel decides who
   * owns *content*, nothing else.
   */
  @Put(':id/variants/:variantId/availability')
  async setVariantAvailability(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body(...formPipes) dto: SetVariantAvailabilityDto,
  ): Promise<{ tour: MyTour }> {
    await this.tourService.setOwnVariantSoldOut(
      agency.id,
      id,
      variantId,
      dto.soldOut,
    );
    return this.present(agency, id);
  }

  /**
   * Add one photo to a hand-entered tour (E4-4).
   *
   * Its own endpoint rather than a field on the create/edit form: unlike the
   * planner — where the upload and the plan *must* be one act because Meta
   * fetches the image from a URL that has to exist first — nothing couples a
   * photo to the tour's other fields here, and adding or dropping one later is
   * its own act. The form stays JSON; this stays multipart.
   *
   * Crawled tours are refused: their `images` come from the agency's own site
   * and every recipe we run extracts them, so an upload would survive exactly
   * until the next crawl.
   */
  @Post(':id/images')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: TOUR_IMAGE_MAX_BYTES } }),
  )
  @UseFilters(
    new UploadTooLargeFilter('tour.image.too_large', TOUR_IMAGE_MAX_BYTES),
  )
  async addImage(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<{ tour: MyTour }> {
    // Ownership and the crawled-row refusal both resolve before anything is
    // uploaded, so a rejected request never leaves an orphaned object.
    const tour = await this.tourService.getOwnEditableOrThrow(agency.id, id);

    if ((tour.images?.length ?? 0) >= TOUR_IMAGE_MAX_COUNT) {
      throw new CodedBadRequestException(
        'tour.image.limit_reached',
        `You can upload at most ${TOUR_IMAGE_MAX_COUNT} images per tour.`,
        { limit: TOUR_IMAGE_MAX_COUNT },
      );
    }

    const url = await this.assets.store(file, agency.id);
    await this.tourService.addImage(tour, url);

    return this.present(agency, tour.id);
  }

  /**
   * Drop a photo. The URL travels as a query parameter rather than a body: a
   * DELETE with a body is awkward for every client in between, and the panel's
   * shared `deleteFetcher` doesn't send one.
   */
  @Delete(':id/images')
  async removeImage(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @Query(...validationPipes) query: RemoveTourImageDto,
  ): Promise<{ tour: MyTour }> {
    const tour = await this.tourService.getOwnEditableOrThrow(agency.id, id);

    const { removed } = await this.tourService.removeImage(tour, query.url);
    // Only an image this tour actually referenced reaches storage — a repeated
    // delete must not remove an object some later upload has taken over.
    if (removed) await this.assets.discard(query.url, agency.id);

    return this.present(agency, tour.id);
  }

  /**
   * Re-reads through the scoped getter so the response carries the populated
   * variants and destination the projection needs — a freshly written entity
   * has neither, and a card rendered from a half-loaded row would report a tour
   * with no hotel options.
   */
  private async present(
    agency: AgencyEntity,
    tourId: number,
  ): Promise<{ tour: MyTour }> {
    const loaded = await this.tourService.getOwnOrThrow(agency.id, tourId);
    const [offers, held] = await Promise.all([
      this.tourService.partnerOffersFor([loaded.id]),
      this.tourService.heldSeatsFor([loaded]),
    ]);

    return {
      tour: toMyTour(
        loaded,
        agency.status === AgencyStatus.ACTIVE,
        offers.get(loaded.id),
        held,
      ),
    };
  }
}
