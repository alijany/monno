import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { EntityRepository } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { InstagramAccountService } from 'src/instagram/instagram.account.service';
import {
  InstagramCommentError,
  InstagramCommentRecord,
  InstagramCommentsService,
} from 'src/instagram/instagram.comments.service';
import { InstagramCommentEvent } from 'src/instagram/instagram.constants';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedNotFoundException,
  CodedServiceUnavailableException,
} from 'src/libs/error/error.exception.coded';
import { OutboundTransportError } from 'src/libs/outbound/outbound.error.transport';
import { CommentAutoReplyEntity } from 'src/publishing/comment-auto-reply.entity';
import {
  CommentReplyStatus,
  PublishedMediaSource,
} from 'src/publishing/publishing.constants';
import { PublishedMediaEntity } from 'src/publishing/published-media.entity';
import {
  EngagementCommentResponse,
  EngagementCommentsResponse,
  EngagementPostResponse,
  EngagementPostsResponse,
} from './dtos/engagement-comment.dto';
import { EngagementCommentEntity } from './engagement-comment.entity';
import {
  EngagementCommentDirection,
  EngagementCommentFilter,
  EngagementCommentSendStatus,
} from './engagement.constants';

/** Persistence and policy for the agency's planner-owned comment workspace. */
@Injectable()
export class EngagementService {
  constructor(
    @InjectRepository(EngagementCommentEntity)
    private readonly comments: EntityRepository<EngagementCommentEntity>,
    @InjectRepository(PublishedMediaEntity)
    private readonly media: EntityRepository<PublishedMediaEntity>,
    @InjectRepository(CommentAutoReplyEntity)
    private readonly autoReplies: EntityRepository<CommentAutoReplyEntity>,
    private readonly accounts: InstagramAccountService,
    private readonly instagram: InstagramCommentsService,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  async listPosts(agencyId: number): Promise<EngagementPostsResponse> {
    const account = await this.accounts.findForAgency(agencyId);
    const connected = !!account && account.status === 'connected';
    const commentsReady =
      !!account &&
      this.accounts.getCapability(account, 'comments').status === 'ready';
    const media = await this.media.find(
      {
        agency: agencyId,
        source: PublishedMediaSource.PLANNER,
        scheduledPost: { $ne: null },
      },
      {
        populate: ['scheduledPost'],
        orderBy: { publishedAt: 'DESC' },
      },
    );

    const result: EngagementPostResponse[] = [];
    for (const item of media) {
      if (!item.scheduledPost) continue;
      const rows = await this.comments.find({ publishedMedia: item.id });
      const topLevel = rows.filter(
        (comment) =>
          !comment.parentIgCommentId &&
          comment.direction === EngagementCommentDirection.CUSTOMER,
      );
      const answered = new Set(
        rows
          .filter(
            (comment) =>
              comment.parentIgCommentId &&
              comment.direction === EngagementCommentDirection.BUSINESS &&
              comment.sendStatus === EngagementCommentSendStatus.SENT,
          )
          .map((comment) => comment.parentIgCommentId),
      );

      result.push({
        id: item.id,
        scheduledPostId: item.scheduledPost.id,
        igMediaId: item.igMediaId,
        caption: item.caption,
        permalink: item.permalink,
        assetUrl: item.scheduledPost.assetUrl,
        publishedAt: item.publishedAt,
        commentCount: topLevel.length,
        needsReplyCount: topLevel.filter(
          (comment) =>
            !comment.deletedAt &&
            !!comment.igCommentId &&
            !answered.has(comment.igCommentId),
        ).length,
      });
    }

    return { connected, commentsReady, items: result };
  }

  async listComments(
    agencyId: number,
    postId: number,
    filter: EngagementCommentFilter,
    page: number,
    limit: number,
  ): Promise<EngagementCommentsResponse> {
    const media = await this.getMediaOrThrow(agencyId, postId);
    const rows = await this.comments.find(
      { publishedMedia: media.id },
      { orderBy: { commentedAt: 'ASC', created_at: 'ASC' } },
    );
    const businessReplyParents = new Set(
      rows
        .filter(
          (comment) =>
            comment.parentIgCommentId &&
            comment.direction === EngagementCommentDirection.BUSINESS &&
            comment.sendStatus === EngagementCommentSendStatus.SENT,
        )
        .map((comment) => comment.parentIgCommentId),
    );

    let topLevel = rows.filter(
      (comment) =>
        !comment.parentIgCommentId &&
        comment.direction === EngagementCommentDirection.CUSTOMER,
    );
    if (filter === EngagementCommentFilter.NEEDS_REPLY) {
      topLevel = topLevel.filter(
        (comment) =>
          !comment.deletedAt &&
          !!comment.igCommentId &&
          !businessReplyParents.has(comment.igCommentId),
      );
    }
    topLevel.reverse();

    const total = topLevel.length;
    const selected = topLevel.slice((page - 1) * limit, page * limit);
    const commentIds = selected
      .map((comment) => comment.igCommentId)
      .filter((id): id is string => !!id);
    const claims = commentIds.length
      ? await this.autoReplies.find({ igCommentId: { $in: commentIds } })
      : [];
    const claimsByComment = new Map(
      claims.map((claim) => [claim.igCommentId, claim]),
    );

    return {
      items: selected.map((comment) =>
        this.toResponse(
          comment,
          rows.filter(
            (reply) => reply.parentIgCommentId === comment.igCommentId,
          ),
          comment.igCommentId
            ? claimsByComment.get(comment.igCommentId)
            : undefined,
        ),
      ),
      total,
      page,
      limit,
    };
  }

  async refreshPost(agencyId: number, postId: number): Promise<number> {
    this.availability.assertInstagram();
    const media = await this.getMediaOrThrow(agencyId, postId);
    const token = this.accounts.getAccessTokenForCapability(
      media.account,
      'comments',
    );
    let records: InstagramCommentRecord[];
    try {
      records = await this.instagram.listComments(token, media.igMediaId);
    } catch {
      throw new CodedServiceUnavailableException(
        'engagement.comment.refresh_unavailable',
        'Instagram comments cannot be refreshed right now.',
      );
    }

    for (const record of records) {
      if (record.mediaId !== media.igMediaId) continue;
      await this.upsertExternal(media, record);
    }
    return records.length;
  }

  /**
   * Persist every supported webhook comment, even when no keyword matches.
   * A Graph read then supplies the real creation timestamp required by the
   * private-reply window; notification time is never promoted to that fact.
   */
  async ingestWebhook(
    event: InstagramCommentEvent,
  ): Promise<EngagementCommentEntity | null> {
    if (!this.availability.instagram) return null;
    const media = await this.media.findOne(
      {
        igMediaId: event.igMediaId,
        account: { igUserId: event.igUserId },
        source: PublishedMediaSource.PLANNER,
      },
      { populate: ['account'] },
    );
    if (!media) return null;

    let stored = await this.upsertWebhook(media, event);
    try {
      const token = this.accounts.getAccessTokenForCapability(
        media.account,
        'comments',
      );
      const verified = await this.instagram.readComment(
        token,
        event.igCommentId,
      );
      if (verified.mediaId !== media.igMediaId) return stored;
      stored = await this.upsertExternal(media, verified);
    } catch {
      // Persistence is still useful and a later explicit refresh can hydrate
      // the timestamp. Auto-reply refuses below until that timestamp exists.
    }

    return stored;
  }

  async reply(
    agency: AgencyEntity,
    commentId: number,
    message: string,
    requestKey: string,
  ): Promise<EngagementCommentResponse> {
    this.availability.assertInstagram();
    const parent = await this.getCustomerCommentOrThrow(agency.id, commentId);
    const media = await this.getMediaOrThrow(
      agency.id,
      parent.publishedMedia.id,
    );
    const text = message.trim();
    if (!text) {
      throw new CodedBadRequestException(
        'engagement.comment.reply_empty',
        'Write a public reply before sending.',
      );
    }

    let token!: string;
    let intent = await this.comments.findOne({ requestKey });
    if (intent) {
      if (intent.agency.id !== agency.id || intent.id === parent.id) {
        throw new CodedConflictException(
          'engagement.comment.request_conflict',
          'This reply request key is already in use.',
        );
      }
      if (
        intent.text !== text ||
        intent.parentIgCommentId !== parent.igCommentId
      ) {
        throw new CodedConflictException(
          'engagement.comment.request_changed',
          'A reply request cannot be changed after it is submitted.',
        );
      }
      if (intent.sendStatus === EngagementCommentSendStatus.SENT) {
        return this.toResponse(intent, []);
      }
      if (
        intent.sendStatus === EngagementCommentSendStatus.PENDING ||
        intent.sendStatus === EngagementCommentSendStatus.UNKNOWN ||
        !intent.failureRetryable
      ) {
        throw new CodedConflictException(
          'engagement.comment.reply_not_repeatable',
          'This reply may already exist and cannot be sent again safely.',
        );
      }
      token = this.accounts.getAccessTokenForCapability(
        media.account,
        'comments',
      );
      intent.sendStatus = EngagementCommentSendStatus.PENDING;
      intent.failureDetail = undefined;
      intent.failureRetryable = undefined;
      await this.comments.getEntityManager().persistAndFlush(intent);
    } else {
      token = this.accounts.getAccessTokenForCapability(
        media.account,
        'comments',
      );
      intent = this.comments.create({
        agency,
        account: media.account,
        publishedMedia: media,
        igMediaId: media.igMediaId,
        parentIgCommentId: parent.igCommentId,
        requestKey,
        direction: EngagementCommentDirection.BUSINESS,
        sendStatus: EngagementCommentSendStatus.PENDING,
        authorId: media.account.appScopedId ?? media.account.igUserId,
        authorUsername: media.account.username,
        text,
      });
      try {
        await this.comments.getEntityManager().persistAndFlush(intent);
      } catch (error) {
        if (!(error instanceof UniqueConstraintViolationException)) throw error;
        this.comments.getEntityManager().clear();
        const concurrent = await this.comments.findOne({ requestKey });
        if (!concurrent) throw error;
        throw new CodedConflictException(
          'engagement.comment.reply_in_progress',
          'This public reply is already being sent.',
        );
      }
    }

    try {
      const result = await this.instagram.reply(
        token,
        parent.igCommentId,
        text,
      );
      intent.igCommentId = result.id;
      intent.sendStatus = EngagementCommentSendStatus.SENT;
      intent.sentAt = new Date();
      intent.commentedAt = intent.sentAt;
      await this.comments.getEntityManager().persistAndFlush(intent);
      return this.toResponse(intent, []);
    } catch (error) {
      await this.recordMutationFailure(intent, error);
      this.throwMutationError('reply', error);
    }
  }

  async delete(agencyId: number, commentId: number): Promise<void> {
    this.availability.assertInstagram();
    const comment = await this.getCustomerCommentOrThrow(agencyId, commentId);
    const media = await this.getMediaOrThrow(
      agencyId,
      comment.publishedMedia.id,
    );
    const token = this.accounts.getAccessTokenForCapability(
      media.account,
      'comments',
    );

    try {
      await this.instagram.delete(token, comment.igCommentId);
    } catch (error) {
      this.throwMutationError('delete', error);
    }

    comment.text = undefined;
    comment.authorId = undefined;
    comment.authorUsername = undefined;
    comment.deletedAt = new Date();
    await this.comments.getEntityManager().persistAndFlush(comment);
  }

  private async getMediaOrThrow(
    agencyId: number,
    postId: number,
  ): Promise<PublishedMediaEntity> {
    const media = await this.media.findOne(
      {
        id: postId,
        agency: agencyId,
        source: PublishedMediaSource.PLANNER,
        scheduledPost: { $ne: null },
      },
      { populate: ['account', 'scheduledPost'] },
    );
    if (!media) {
      throw new CodedNotFoundException(
        'engagement.post.not_found',
        'This published post was not found.',
      );
    }
    return media;
  }

  private async getCustomerCommentOrThrow(
    agencyId: number,
    commentId: number,
  ): Promise<EngagementCommentEntity> {
    const comment = await this.comments.findOne(
      {
        id: commentId,
        agency: agencyId,
        direction: EngagementCommentDirection.CUSTOMER,
        parentIgCommentId: null,
      },
      { populate: ['publishedMedia'] },
    );
    if (!comment || !comment.igCommentId || comment.deletedAt) {
      throw new CodedNotFoundException(
        'engagement.comment.not_found',
        'This comment was not found.',
      );
    }
    return comment;
  }

  private async upsertWebhook(
    media: PublishedMediaEntity,
    event: InstagramCommentEvent,
  ): Promise<EngagementCommentEntity> {
    return this.upsert(media, {
      id: event.igCommentId,
      mediaId: event.igMediaId,
      text: event.text,
      timestamp: undefined,
      authorId: event.commenterId,
      authorUsername: event.commenterUsername,
    });
  }

  private async upsertExternal(
    media: PublishedMediaEntity,
    record: InstagramCommentRecord,
  ): Promise<EngagementCommentEntity> {
    return this.upsert(media, record);
  }

  private async upsert(
    media: PublishedMediaEntity,
    record: Omit<InstagramCommentRecord, 'timestamp'> & {
      timestamp?: Date;
    },
  ): Promise<EngagementCommentEntity> {
    let entity = await this.comments.findOne({ igCommentId: record.id });
    const direction = this.isBusinessAuthor(media.account, record.authorId)
      ? EngagementCommentDirection.BUSINESS
      : EngagementCommentDirection.CUSTOMER;

    if (!entity) {
      entity = this.comments.create({
        agency: media.agency,
        account: media.account,
        publishedMedia: media,
        igMediaId: media.igMediaId,
        igCommentId: record.id,
        parentIgCommentId: record.parentId,
        direction,
        sendStatus:
          direction === EngagementCommentDirection.BUSINESS
            ? EngagementCommentSendStatus.SENT
            : EngagementCommentSendStatus.RECEIVED,
        authorId: record.authorId,
        authorUsername: record.authorUsername,
        text: record.text,
        commentedAt: record.timestamp,
        sentAt:
          direction === EngagementCommentDirection.BUSINESS
            ? record.timestamp
            : undefined,
      });
    } else if (entity.publishedMedia.id === media.id && !entity.deletedAt) {
      entity.parentIgCommentId = record.parentId ?? entity.parentIgCommentId;
      entity.direction = direction;
      entity.authorId = record.authorId;
      entity.authorUsername = record.authorUsername;
      entity.text = record.text;
      entity.commentedAt = record.timestamp ?? entity.commentedAt;
      if (direction === EngagementCommentDirection.BUSINESS) {
        entity.sendStatus = EngagementCommentSendStatus.SENT;
        entity.sentAt = record.timestamp ?? entity.sentAt;
      }
    }

    try {
      await this.comments.getEntityManager().persistAndFlush(entity);
      return entity;
    } catch (error) {
      if (!(error instanceof UniqueConstraintViolationException)) throw error;
      this.comments.getEntityManager().clear();
      const concurrent = await this.comments.findOneOrFail({
        igCommentId: record.id,
      });
      return concurrent;
    }
  }

  private isBusinessAuthor(
    account: InstagramAccountEntity,
    authorId?: string,
  ): boolean {
    return (
      !!authorId &&
      (authorId === account.igUserId || authorId === account.appScopedId)
    );
  }

  private async recordMutationFailure(
    intent: EngagementCommentEntity,
    error: unknown,
  ): Promise<void> {
    if (error instanceof OutboundTransportError) {
      intent.sendStatus =
        error.phase === 'connect'
          ? EngagementCommentSendStatus.FAILED
          : EngagementCommentSendStatus.UNKNOWN;
      intent.failureRetryable = error.phase === 'connect';
      intent.failureDetail = error.message;
    } else if (error instanceof InstagramCommentError) {
      intent.sendStatus = EngagementCommentSendStatus.FAILED;
      intent.failureRetryable = error.retryable;
      intent.failureDetail = error.detail ?? error.message;
    } else {
      intent.sendStatus = EngagementCommentSendStatus.UNKNOWN;
      intent.failureRetryable = false;
      intent.failureDetail = (error as Error)?.message;
    }
    await this.comments.getEntityManager().persistAndFlush(intent);
  }

  private throwMutationError(
    operation: 'reply' | 'delete',
    error: unknown,
  ): never {
    if (
      error instanceof OutboundTransportError ||
      (error instanceof InstagramCommentError && error.retryable)
    ) {
      throw new CodedServiceUnavailableException(
        `engagement.comment.${operation}_unavailable`,
        `Instagram ${operation} is unavailable right now.`,
      );
    }
    throw new CodedBadRequestException(
      `engagement.comment.${operation}_refused`,
      `Instagram refused this comment ${operation}.`,
    );
  }

  private toResponse(
    comment: EngagementCommentEntity,
    replies: EngagementCommentEntity[],
    claim?: CommentAutoReplyEntity,
  ): EngagementCommentResponse {
    return {
      id: comment.id,
      igCommentId: comment.igCommentId,
      parentIgCommentId: comment.parentIgCommentId,
      direction: comment.direction,
      sendStatus: comment.sendStatus,
      authorUsername: comment.authorUsername,
      text: comment.text,
      commentedAt: comment.commentedAt,
      sentAt: comment.sentAt,
      deleted: !!comment.deletedAt,
      automation: claim
        ? {
            status:
              claim.status === CommentReplyStatus.UNKNOWN
                ? 'unknown'
                : claim.status,
            message: claim.messageText,
            sentAt: claim.sentAt,
          }
        : undefined,
      replies: replies.map((reply) => this.toResponse(reply, [])),
    };
  }
}
