import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { EntityRepository } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { InstagramAccountService } from 'src/instagram/instagram.account.service';
import {
  InstagramAccountStatus,
  InstagramMessageEvent,
} from 'src/instagram/instagram.constants';
import {
  InstagramMessagingService,
  InstagramSendError,
} from 'src/instagram/instagram.messaging.service';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedForbiddenException,
  CodedNotFoundException,
  CodedServiceUnavailableException,
} from 'src/libs/error/error.exception.coded';
import { OutboundTransportError } from 'src/libs/outbound/outbound.error.transport';
import { ConversationEntity } from './conversation.entity';
import { EngagementCommentEntity } from './engagement-comment.entity';
import {
  EngagementConversationResponse,
  EngagementConversationsResponse,
  EngagementMessageResponse,
  EngagementMessagesResponse,
  EngagementWindowResponse,
} from './dtos/engagement-message.dto';
import {
  EngagementCommentDirection,
  EngagementConversationFilter,
  EngagementMessageDirection,
  EngagementMessageKind,
  EngagementMessageSendStatus,
  RESPONSE_WINDOW_MS,
} from './engagement.constants';
import { MessageEntity } from './message.entity';

/** Persistence and policy for the agency's manual direct-message inbox. */
@Injectable()
export class EngagementMessageService {
  constructor(
    @InjectRepository(ConversationEntity)
    private readonly conversations: EntityRepository<ConversationEntity>,
    @InjectRepository(MessageEntity)
    private readonly messages: EntityRepository<MessageEntity>,
    @InjectRepository(EngagementCommentEntity)
    private readonly comments: EntityRepository<EngagementCommentEntity>,
    private readonly accounts: InstagramAccountService,
    private readonly messaging: InstagramMessagingService,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  async listConversations(
    agencyId: number,
    filter: EngagementConversationFilter,
    page: number,
    limit: number,
  ): Promise<EngagementConversationsResponse> {
    const account = await this.accounts.findForAgency(agencyId);
    const connected = !!account && account.status === 'connected';
    const messagesReady =
      !!account &&
      this.accounts.getCapability(account, 'messages').status === 'ready';

    if (!account) {
      return { connected, messagesReady, items: [], total: 0, page, limit };
    }

    const rows = await this.conversations.find(
      { account: account.id },
      {
        populate: ['sourceMedia', 'sourceMedia.scheduledPost'],
        orderBy: { lastMessageAt: 'DESC', created_at: 'DESC' },
      },
    );

    let selected = rows;
    if (filter === EngagementConversationFilter.NEEDS_REPLY) {
      selected = rows.filter((row) => this.needsReply(row));
    } else if (filter === EngagementConversationFilter.AWAITING_CUSTOMER) {
      selected = rows.filter((row) => !this.needsReply(row));
    }

    const total = selected.length;
    const pageItems = selected.slice((page - 1) * limit, page * limit);

    return {
      connected,
      messagesReady,
      items: pageItems.map((row) => this.toConversationResponse(row, account)),
      total,
      page,
      limit,
    };
  }

  async listMessages(
    agencyId: number,
    conversationId: number,
    page: number,
    limit: number,
  ): Promise<EngagementMessagesResponse> {
    const conversation = await this.getConversationOrThrow(
      agencyId,
      conversationId,
    );
    const account = conversation.account;

    const all = await this.messages.find(
      { conversation: conversation.id },
      { orderBy: { sourceTimestamp: 'ASC', created_at: 'ASC' } },
    );

    const total = all.length;
    const end = total - (page - 1) * limit;
    const start = Math.max(0, end - limit);
    const slice = end > 0 ? all.slice(start, end) : [];

    return {
      conversation: this.toConversationResponse(conversation, account),
      items: slice.map((message) => this.toMessageResponse(message)),
      total,
      page,
      limit,
    };
  }

  /**
   * Persist one webhook messaging event, durably and idempotently, before any
   * policy decision is made about it. Mirrors
   * `EngagementService.ingestWebhook` — persistence is the first consequence
   * of every supported event, not a side effect of it being actionable.
   */
  async ingestWebhook(
    event: InstagramMessageEvent,
  ): Promise<MessageEntity | null> {
    if (!this.availability.instagram) return null;
    const account = await this.accounts.findOne({ igUserId: event.igUserId });
    if (!account) return null;

    const isBusinessSender =
      event.senderId === account.igUserId ||
      event.senderId === account.appScopedId;
    const direction =
      event.isEcho || isBusinessSender
        ? EngagementMessageDirection.BUSINESS
        : EngagementMessageDirection.CUSTOMER;
    const participantId =
      direction === EngagementMessageDirection.BUSINESS
        ? event.recipientId
        : event.senderId;

    const conversation = await this.getOrCreateConversation(
      account,
      participantId,
    );
    const timestamp = this.verifiedTimestamp(event.timestamp);
    const kind = event.text
      ? EngagementMessageKind.TEXT
      : EngagementMessageKind.UNSUPPORTED;

    let entity = await this.messages.findOne({
      platformMessageId: event.platformMessageId,
    });
    if (!entity) {
      entity = this.messages.create({
        conversation,
        agency: account.agency,
        account,
        direction,
        kind,
        sendStatus:
          direction === EngagementMessageDirection.BUSINESS
            ? EngagementMessageSendStatus.SENT
            : EngagementMessageSendStatus.RECEIVED,
        platformMessageId: event.platformMessageId,
        text: event.text,
        sourceTimestamp: timestamp,
        sentAt:
          direction === EngagementMessageDirection.BUSINESS
            ? timestamp
            : undefined,
      });
      try {
        await this.messages.getEntityManager().persistAndFlush(entity);
      } catch (error) {
        if (!(error instanceof UniqueConstraintViolationException)) throw error;
        this.messages.getEntityManager().clear();
        entity = await this.messages.findOneOrFail({
          platformMessageId: event.platformMessageId,
        });
      }
    }

    // Only a verified, non-echo customer timestamp may move the window, and
    // only forward: a late or duplicate delivery can never move it backwards.
    if (
      direction === EngagementMessageDirection.CUSTOMER &&
      timestamp &&
      (!conversation.latestInboundAt ||
        timestamp > conversation.latestInboundAt)
    ) {
      conversation.latestInboundAt = timestamp;
    }
    if (
      direction === EngagementMessageDirection.BUSINESS &&
      timestamp &&
      (!conversation.latestBusinessSentAt ||
        timestamp > conversation.latestBusinessSentAt)
    ) {
      conversation.latestBusinessSentAt = timestamp;
    }
    if (
      !conversation.lastMessageAt ||
      (timestamp && timestamp > conversation.lastMessageAt)
    ) {
      conversation.lastMessageAt = timestamp ?? conversation.lastMessageAt;
      conversation.lastMessagePreview = event.text;
      conversation.lastMessageDirection = direction;
      conversation.lastMessageKind = kind;
    }
    await this.conversations.getEntityManager().persistAndFlush(conversation);

    return entity;
  }

  async sendMessage(
    agency: AgencyEntity,
    conversationId: number,
    message: string,
    requestKey: string,
  ): Promise<EngagementMessageResponse> {
    this.availability.assertInstagram();
    const conversation = await this.getConversationOrThrow(
      agency.id,
      conversationId,
    );
    const account = conversation.account;
    const text = message.trim();
    if (!text) {
      throw new CodedBadRequestException(
        'engagement.message.send_empty',
        'Write a message before sending.',
      );
    }

    const window = this.computeEligibility(conversation, account);
    if (!window.eligible) {
      throw new CodedForbiddenException(
        `engagement.message.window_${window.reason}`,
        'This conversation cannot be replied to right now.',
      );
    }

    let token!: string;
    let intent = await this.messages.findOne({ requestKey });
    if (intent) {
      if (intent.agency.id !== agency.id) {
        throw new CodedConflictException(
          'engagement.message.request_conflict',
          'This send request key is already in use.',
        );
      }
      if (intent.text !== text || intent.conversation.id !== conversation.id) {
        throw new CodedConflictException(
          'engagement.message.request_changed',
          'A send request cannot be changed after it is submitted.',
        );
      }
      if (intent.sendStatus === EngagementMessageSendStatus.SENT) {
        return this.toMessageResponse(intent);
      }
      if (
        intent.sendStatus === EngagementMessageSendStatus.PENDING ||
        intent.sendStatus === EngagementMessageSendStatus.UNKNOWN ||
        !intent.failureRetryable
      ) {
        throw new CodedConflictException(
          'engagement.message.send_not_repeatable',
          'This message may already exist and cannot be sent again safely.',
        );
      }
      token = this.accounts.getAccessTokenForCapability(account, 'messages');
      intent.sendStatus = EngagementMessageSendStatus.PENDING;
      intent.failureDetail = undefined;
      intent.failureRetryable = undefined;
      await this.messages.getEntityManager().persistAndFlush(intent);
    } else {
      token = this.accounts.getAccessTokenForCapability(account, 'messages');
      intent = this.messages.create({
        conversation,
        agency,
        account,
        direction: EngagementMessageDirection.BUSINESS,
        kind: EngagementMessageKind.TEXT,
        sendStatus: EngagementMessageSendStatus.PENDING,
        requestKey,
        text,
      });
      try {
        await this.messages.getEntityManager().persistAndFlush(intent);
      } catch (error) {
        if (!(error instanceof UniqueConstraintViolationException)) throw error;
        this.messages.getEntityManager().clear();
        const concurrent = await this.messages.findOne({ requestKey });
        if (!concurrent) throw error;
        throw new CodedConflictException(
          'engagement.message.send_in_progress',
          'This message is already being sent.',
        );
      }
    }

    try {
      const result = await this.messaging.sendText(
        token,
        conversation.participantId,
        text,
      );
      intent.platformMessageId = result.messageId;
      intent.sendStatus = EngagementMessageSendStatus.SENT;
      intent.sentAt = new Date();
      await this.messages.getEntityManager().persistAndFlush(intent);

      conversation.latestBusinessSentAt = intent.sentAt;
      if (
        !conversation.lastMessageAt ||
        intent.sentAt > conversation.lastMessageAt
      ) {
        conversation.lastMessageAt = intent.sentAt;
        conversation.lastMessagePreview = text;
        conversation.lastMessageDirection = EngagementMessageDirection.BUSINESS;
        conversation.lastMessageKind = EngagementMessageKind.TEXT;
      }
      await this.conversations.getEntityManager().persistAndFlush(conversation);

      return this.toMessageResponse(intent);
    } catch (error) {
      await this.recordMutationFailure(intent, error);
      this.throwMutationError(error);
    }
  }

  private async getOrCreateConversation(
    account: InstagramAccountEntity,
    participantId: string,
  ): Promise<ConversationEntity> {
    let conversation = await this.conversations.findOne(
      { account: account.id, participantId },
      { populate: ['sourceMedia'] },
    );
    if (conversation) return conversation;

    const origin = await this.comments.findOne(
      {
        agency: account.agency.id,
        account: account.id,
        authorId: participantId,
        direction: EngagementCommentDirection.CUSTOMER,
        parentIgCommentId: null,
      },
      { populate: ['publishedMedia'], orderBy: { commentedAt: 'DESC' } },
    );

    conversation = this.conversations.create({
      agency: account.agency,
      account,
      participantId,
      sourceMedia: origin?.publishedMedia,
      sourceIgCommentId: origin?.igCommentId,
    });
    try {
      await this.conversations.getEntityManager().persistAndFlush(conversation);
      return conversation;
    } catch (error) {
      if (!(error instanceof UniqueConstraintViolationException)) throw error;
      this.conversations.getEntityManager().clear();
      return this.conversations.findOneOrFail(
        { account: account.id, participantId },
        { populate: ['sourceMedia'] },
      );
    }
  }

  private async getConversationOrThrow(
    agencyId: number,
    conversationId: number,
  ): Promise<ConversationEntity> {
    const conversation = await this.conversations.findOne(
      { id: conversationId, agency: agencyId },
      { populate: ['account', 'sourceMedia', 'sourceMedia.scheduledPost'] },
    );
    if (!conversation) {
      throw new CodedNotFoundException(
        'engagement.conversation.not_found',
        'This conversation was not found.',
      );
    }
    return conversation;
  }

  /** Only a message actually written by the customer since our latest reply reopens it. */
  private needsReply(conversation: ConversationEntity): boolean {
    if (!conversation.latestInboundAt) return false;
    if (!conversation.latestBusinessSentAt) return true;
    return conversation.latestInboundAt > conversation.latestBusinessSentAt;
  }

  private computeEligibility(
    conversation: ConversationEntity,
    account: InstagramAccountEntity,
  ): EngagementWindowResponse {
    if (account.status !== InstagramAccountStatus.CONNECTED) {
      return { eligible: false, reason: 'account_unavailable' };
    }
    if (!conversation.latestInboundAt) {
      return { eligible: false, reason: 'no_inbound' };
    }
    const expiresAt = new Date(
      conversation.latestInboundAt.getTime() + RESPONSE_WINDOW_MS,
    );
    if (expiresAt.getTime() <= Date.now()) {
      return { eligible: false, reason: 'expired', expiresAt };
    }
    return { eligible: true, expiresAt };
  }

  /**
   * Reject an unusable timestamp rather than trust it: missing, non-numeric or
   * in the future (beyond generous clock skew) never opens or moves the
   * response window (engine doc §"Webhook ingestion and response-window
   * decisions").
   */
  private verifiedTimestamp(raw?: number): Date | undefined {
    if (!raw || !Number.isFinite(raw)) return undefined;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return undefined;
    if (date.getTime() > Date.now() + 60_000) return undefined;
    return date;
  }

  private async recordMutationFailure(
    intent: MessageEntity,
    error: unknown,
  ): Promise<void> {
    if (error instanceof OutboundTransportError) {
      intent.sendStatus =
        error.phase === 'connect'
          ? EngagementMessageSendStatus.FAILED
          : EngagementMessageSendStatus.UNKNOWN;
      intent.failureRetryable = error.phase === 'connect';
      intent.failureDetail = error.message;
    } else if (error instanceof InstagramSendError) {
      intent.sendStatus = EngagementMessageSendStatus.FAILED;
      intent.failureRetryable = error.retryable;
      intent.failureDetail = error.detail ?? error.message;
    } else {
      intent.sendStatus = EngagementMessageSendStatus.UNKNOWN;
      intent.failureRetryable = false;
      intent.failureDetail = (error as Error)?.message;
    }
    await this.messages.getEntityManager().persistAndFlush(intent);
  }

  private throwMutationError(error: unknown): never {
    if (
      error instanceof OutboundTransportError ||
      (error instanceof InstagramSendError && error.retryable)
    ) {
      throw new CodedServiceUnavailableException(
        'engagement.message.send_unavailable',
        'Instagram messaging is unavailable right now.',
      );
    }
    throw new CodedBadRequestException(
      'engagement.message.send_refused',
      'Instagram refused this message.',
    );
  }

  private toConversationResponse(
    conversation: ConversationEntity,
    account: InstagramAccountEntity,
  ): EngagementConversationResponse {
    const source = conversation.sourceMedia
      ? {
          igMediaId: conversation.sourceMedia.igMediaId,
          scheduledPostId: conversation.sourceMedia.scheduledPost?.id,
          caption: conversation.sourceMedia.caption,
          permalink: conversation.sourceMedia.permalink,
        }
      : undefined;

    return {
      id: conversation.id,
      needsReply: this.needsReply(conversation),
      lastMessageAt: conversation.lastMessageAt,
      lastMessagePreview: conversation.lastMessagePreview,
      lastMessageDirection: conversation.lastMessageDirection,
      lastMessageKind: conversation.lastMessageKind,
      window: this.computeEligibility(conversation, account),
      source,
    };
  }

  private toMessageResponse(message: MessageEntity): EngagementMessageResponse {
    return {
      id: message.id,
      direction: message.direction,
      kind: message.kind,
      sendStatus: message.sendStatus,
      text: message.text,
      sourceTimestamp: message.sourceTimestamp,
      sentAt: message.sentAt,
    };
  }
}
