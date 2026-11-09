import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import {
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
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyPermission } from 'src/agency/agency.permissions';
import { CurrentAgency } from 'src/agency/decorators/current-agency.decorator';
import {
  AgencyScoped,
  RequireAgencyPermission,
} from 'src/agency/decorators/require-agency-permission.decorator';
import { InstagramAccountService } from 'src/instagram/instagram.account.service';
import {
  CreateScheduledPostDto,
  ListScheduledPostsDto,
  PlannerBoardResponse,
  ScheduledPostResponse,
  toPlannerAccountResponse,
  toPlannerQuotaResponse,
  toScheduledPostResponse,
  UpdateScheduledPostDto,
} from './dtos/scheduled-post.dto';
import { CommentAutoReplyService } from './comment-auto-reply.service';
import { PUBLISH_ASSET_MAX_BYTES } from './publishing.constants';
import { PublishingDispatcher } from './publishing.dispatcher';
import { PublishingService } from './publishing.service';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';
import { UploadTooLargeFilter } from 'src/libs/error/error.filter.upload-limit';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';

/**
 * The agency's publishing calendar (E2-M5).
 *
 * Agency-scoped like `/agencies/me` and for the same reason: an endpoint that
 * *cannot* address another agency's row is a stronger guarantee than one that
 * checks. The agency comes from the caller's membership and every query is
 * filtered by it — a post id from another agency reads as "not found", which is
 * also the honest answer. Running the calendar is a member's job, so these
 * routes ask for `POST_WRITE` rather than for ownership.
 */
@Controller('publishing/posts')
@AgencyScoped(AgencyPermission.POST_WRITE)
export class PublishingController {
  constructor(
    private readonly posts: PublishingService,
    private readonly dispatcher: PublishingDispatcher,
    private readonly accounts: InstagramAccountService,
    private readonly autoReplies: CommentAutoReplyService,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  /**
   * Everything one calendar screen needs in one response: the window's posts,
   * the connection behind them and how much of today's cap is spent. Split
   * across three endpoints the panel would render a calendar before knowing
   * whether the agency can publish at all.
   *
   * Always 200 — "no agency" and "no connection" are ordinary setup states.
   */
  @Get()
  @RequireAgencyPermission()
  async list(
    @CurrentAgency({ optional: true }) agency: AgencyEntity | null,
    @Query(...validationPipes) query: ListScheduledPostsDto,
  ): Promise<PlannerBoardResponse> {
    if (!agency) {
      return {
        account: toPlannerAccountResponse(null),
        quota: toPlannerQuotaResponse(0),
        posts: [],
      };
    }

    const account = await this.accounts.findForAgency(agency.id);
    const posts = await this.posts.listForAgency(agency.id, {
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    });

    // One grouped query for the whole window rather than a counter column that
    // can drift away from the rows it claims to count.
    const replyCounts = await this.autoReplies.sentCountsByPost(
      posts.map((post) => post.id),
    );

    return {
      account: toPlannerAccountResponse(account),
      quota: toPlannerQuotaResponse(
        account ? await this.posts.publishedCountLast24h(account.id) : 0,
      ),
      posts: posts.map((post) =>
        toScheduledPostResponse(post, replyCounts.get(post.id) ?? 0),
      ),
    };
  }

  /**
   * Compose. Multipart, because Meta fetches the image from a URL of ours and
   * that URL has to exist before a container can be created — so the upload and
   * the plan are one act, not two.
   */
  @Post()
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: PUBLISH_ASSET_MAX_BYTES } }),
  )
  @UseFilters(
    new UploadTooLargeFilter(
      'publishing.image.too_large',
      PUBLISH_ASSET_MAX_BYTES,
    ),
  )
  async create(
    @CurrentAgency() agency: AgencyEntity,
    @Body(...formPipes) dto: CreateScheduledPostDto,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<{ post: ScheduledPostResponse }> {
    this.availability.assertInstagram();
    const account = await this.accounts.findForAgency(agency.id);

    if (!account) {
      throw new CodedBadRequestException(
        'publishing.instagram.not_connected',
        'Connect the agency Instagram account before publishing a post.',
      );
    }

    // A stored token is not enough: publishing must have verified basic and
    // content-publish grants before a post can enter the durable schedule.
    this.accounts.getAccessTokenForCapability(account, 'publishing');

    const post = await this.posts.createForAgency(agency, account, dto, file);

    // Publish-now takes the same path a scheduled post takes; it only skips the
    // wait. If the enqueue does not take, the post stays scheduled for now and
    // the next tick picks it up — never a lost post, at worst a late one.
    if (dto.publishNow) {
      await this.dispatcher.claimAndEnqueue(post.id);
    }

    return { post: toScheduledPostResponse(post) };
  }

  @Patch(':id')
  async update(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: UpdateScheduledPostDto,
  ): Promise<{ post: ScheduledPostResponse }> {
    const post = await this.posts.updateForAgency(agency.id, id, dto);
    const counts = await this.autoReplies.sentCountsByPost([post.id]);

    return { post: toScheduledPostResponse(post, counts.get(post.id) ?? 0) };
  }

  /**
   * Re-arm a failed post, now. Separate from {@link update} because it is a
   * different decision: the agency has read why it failed and is asking for
   * another attempt. Nothing retries without passing through here.
   */
  @Post(':id/retry')
  async retry(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ post: ScheduledPostResponse }> {
    const post = await this.posts.retryForAgency(agency.id, id);

    await this.dispatcher.claimAndEnqueue(post.id);

    return { post: toScheduledPostResponse(post) };
  }

  /**
   * Give a media-rejected post a different image. Multipart for the same reason
   * compose is: Meta fetches the file from a URL of ours, so it has to be stored
   * before it can mean anything. Nothing is enqueued here — the post stays
   * failed until the agency picks {@link retry} or a new slot.
   */
  @Post(':id/asset')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: PUBLISH_ASSET_MAX_BYTES } }),
  )
  @UseFilters(
    new UploadTooLargeFilter(
      'publishing.image.too_large',
      PUBLISH_ASSET_MAX_BYTES,
    ),
  )
  async replaceAsset(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<{ post: ScheduledPostResponse }> {
    const post = await this.posts.replaceAssetForAgency(agency.id, id, file);
    const counts = await this.autoReplies.sentCountsByPost([post.id]);

    return { post: toScheduledPostResponse(post, counts.get(post.id) ?? 0) };
  }

  @Delete(':id')
  async remove(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ removed: boolean }> {
    await this.posts.removeForAgency(agency.id, id);

    return { removed: true };
  }
}
