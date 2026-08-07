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
import { AgencyService } from 'src/agency/agency.service';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { InstagramAccountService } from 'src/instagram/instagram.account.service';
import { NormalizeNumbersPipe } from 'src/libs/utils/pipe.normalizeNumbers';
import { UserEntity } from 'src/user/user.entity';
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

/**
 * The agency's publishing calendar (E2-M5).
 *
 * Agency-scoped like `/agencies/me` and for the same reason: an endpoint that
 * *cannot* address another agency's row is a stronger guarantee than one that
 * checks. Every handler resolves the caller's agency first and every query is
 * filtered by it — a post id from another agency reads as "not found", which is
 * also the honest answer.
 */
@Controller('publishing/posts')
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class PublishingController {
  constructor(
    private readonly posts: PublishingService,
    private readonly dispatcher: PublishingDispatcher,
    private readonly agencyService: AgencyService,
    private readonly accounts: InstagramAccountService,
    private readonly autoReplies: CommentAutoReplyService,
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
  async list(
    @CurrentUser() user: UserEntity,
    @Query() query: ListScheduledPostsDto,
  ): Promise<PlannerBoardResponse> {
    const agency = await this.agencyService.findByOwner(user.id);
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
  async create(
    @CurrentUser() user: UserEntity,
    @Body(NormalizeNumbersPipe) dto: CreateScheduledPostDto,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<{ post: ScheduledPostResponse }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    const account = await this.accounts.findForAgency(agency.id);

    if (!account) {
      throw new BadRequestException(
        'برای انتشار پست، ابتدا حساب اینستاگرام آژانس را متصل کنید.',
      );
    }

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
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body(NormalizeNumbersPipe) dto: UpdateScheduledPostDto,
  ): Promise<{ post: ScheduledPostResponse }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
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
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ post: ScheduledPostResponse }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    const post = await this.posts.retryForAgency(agency.id, id);

    await this.dispatcher.claimAndEnqueue(post.id);

    return { post: toScheduledPostResponse(post) };
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ removed: boolean }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    await this.posts.removeForAgency(agency.id, id);

    return { removed: true };
  }
}
