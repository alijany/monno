import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AgencyStatus } from 'src/agency/agency.constants';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyService } from 'src/agency/agency.service';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { NormalizeNumbersPipe } from 'src/libs/utils/pipe.normalizeNumbers';
import { UserEntity } from 'src/user/user.entity';
import {
  CreateMyTourDto,
  MyTour,
  MyToursQueryDto,
  MyToursResponse,
  RemoveTourImageDto,
  SetMyTourCapacityDto,
  toMyTour,
  UpdateMyTourDto,
} from './dtos/my-tour.dto';
import { TourAssetService } from './tour.asset.service';
import { TOUR_IMAGE_MAX_BYTES, TOUR_IMAGE_MAX_COUNT } from './tour.constants';
import { TourService } from './tour.service';

/**
 * The agency's own tours (E4-4, "تورهای من") — what the crawler read from
 * their site plus what they entered by hand, in one list.
 *
 * Agency-scoped like `/agencies/me` and `/publishing/posts`, and for the same
 * reason: an endpoint that *cannot* address another agency's row is a stronger
 * guarantee than one that checks. The caller's agency is resolved from the
 * session on every handler and never read from the request.
 *
 * Registered ahead of the admin {@link TourController} in the module so
 * `/tours/me` matches before `/tours/:id`.
 */
@Controller('tours/me')
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class TourMeController {
  constructor(
    private readonly tourService: TourService,
    private readonly agencyService: AgencyService,
    private readonly assets: TourAssetService,
  ) {}

  /**
   * Always 200 — a user who hasn't registered an agency yet is at an ordinary
   * point in the setup flow, not an error (the pattern `/agencies/me` and the
   * planner board both use).
   */
  @Get()
  async list(
    @CurrentUser() user: UserEntity,
    @Query() query: MyToursQueryDto,
  ): Promise<MyToursResponse> {
    const agency = await this.agencyService.findByOwner(user.id);
    if (!agency) {
      return { agencyStatus: null, items: [], total: 0 };
    }

    const { items, total } = await this.tourService.listForAgency(
      agency.id,
      query,
    );
    const isActive = agency.status === AgencyStatus.ACTIVE;

    return {
      agencyStatus: agency.status,
      items: items.map((tour) => toMyTour(tour, isActive)),
      total,
    };
  }

  @Post()
  async create(
    @CurrentUser() user: UserEntity,
    @Body(NormalizeNumbersPipe) dto: CreateMyTourDto,
  ): Promise<{ tour: MyTour }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    const tour = await this.tourService.createOwnManual(agency.id, dto);

    return this.present(agency, tour.id);
  }

  /** Hand-entered tours only — a crawled row is refused with 409. */
  @Patch(':id')
  async update(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(NormalizeNumbersPipe) dto: UpdateMyTourDto,
  ): Promise<{ tour: MyTour }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    const tour = await this.tourService.updateOwnManual(agency.id, id, dto);

    return this.present(agency, tour.id);
  }

  /**
   * "این تور پر شد / تمدید شد" (E4-4). Allowed on crawled tours too: capacity
   * is a fact about *now* that a site usually doesn't carry, and once the agency
   * states it the crawl stops overwriting it (`tour.sink.ts`).
   */
  @Post(':id/capacity')
  async setCapacity(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SetMyTourCapacityDto,
  ): Promise<{ tour: MyTour }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    const tour = await this.tourService.setOwnCapacity(
      agency.id,
      id,
      dto.status,
    );

    return this.present(agency, tour.id);
  }

  /**
   * The same flip, one hotel option deep. Allowed on crawled tours for the same
   * reason the tour-level one is: capacity is the agency's on every tour of
   * theirs — the channel decides who owns *content*, nothing else.
   */
  @Post(':id/variants/:variantId/capacity')
  async setVariantCapacity(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body() dto: SetMyTourCapacityDto,
  ): Promise<{ tour: MyTour }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    await this.tourService.setOwnVariantCapacity(
      agency.id,
      id,
      variantId,
      dto.status,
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
  async addImage(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<{ tour: MyTour }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    // Ownership and the crawled-row refusal both resolve before anything is
    // uploaded, so a rejected request never leaves an orphaned object.
    const tour = await this.tourService.getOwnEditableOrThrow(agency.id, id);

    if ((tour.images?.length ?? 0) >= TOUR_IMAGE_MAX_COUNT) {
      throw new BadRequestException(
        `برای هر تور حداکثر ${TOUR_IMAGE_MAX_COUNT} تصویر می‌توانید ثبت کنید.`,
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
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: RemoveTourImageDto,
  ): Promise<{ tour: MyTour }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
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

    return {
      tour: toMyTour(loaded, agency.status === AgencyStatus.ACTIVE),
    };
  }
}
