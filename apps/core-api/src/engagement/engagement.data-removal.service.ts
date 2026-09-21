import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CommentAutoReplyEntity } from 'src/publishing/comment-auto-reply.entity';
import { ConversationEntity } from './conversation.entity';
import { EngagementCommentEntity } from './engagement-comment.entity';
import { MessageEntity } from './message.entity';

/** Internal operator primitive for an accepted, identity-verified deletion request. */
@Injectable()
export class EngagementDataRemovalService {
  constructor(private readonly em: EntityManager) {}

  async eraseParticipant(
    agencyId: number,
    accountId: number,
    participantId: string,
  ): Promise<{
    comments: number;
    claims: number;
    conversations: number;
    messages: number;
  }> {
    const erasedAt = new Date();
    const participantComments = await this.em.find(EngagementCommentEntity, {
      agency: agencyId,
      account: accountId,
      authorId: participantId,
    });
    const participantClaims = await this.em.find(CommentAutoReplyEntity, {
      agency: agencyId,
      account: accountId,
      commenterId: participantId,
    });
    const participantCommentIds = [
      ...new Set(
        [...participantComments, ...participantClaims]
          .map((record) => record.igCommentId)
          .filter((id): id is string => !!id),
      ),
    ];
    const participantRows = await this.em.nativeUpdate(
      EngagementCommentEntity,
      { agency: agencyId, account: accountId, authorId: participantId },
      {
        authorId: null,
        authorUsername: null,
        text: null,
        failureDetail: null,
        erasedAt,
        updated_at: erasedAt,
      },
    );
    const replyRows = participantCommentIds.length
      ? await this.em.nativeUpdate(
          EngagementCommentEntity,
          {
            agency: agencyId,
            account: accountId,
            parentIgCommentId: { $in: participantCommentIds },
          },
          {
            text: null,
            failureDetail: null,
            erasedAt,
            updated_at: erasedAt,
          },
        )
      : 0;
    const claims = await this.em.nativeUpdate(
      CommentAutoReplyEntity,
      { agency: agencyId, account: accountId, commenterId: participantId },
      {
        commenterId: null,
        commenterUsername: null,
        messageText: null,
        recipientId: null,
        messageId: null,
        failureDetail: null,
        erasedAt,
        updated_at: erasedAt,
      },
    );

    // `participantId` on ConversationEntity is kept, unlike EngagementComment's
    // `authorId`: it is the Send API routing address and the unique claim that
    // stops a later message from this person opening a second thread, the same
    // role `igCommentId` plays for comments. Only the readable content clears.
    const participantConversations = await this.em.find(ConversationEntity, {
      agency: agencyId,
      account: accountId,
      participantId,
    });
    const conversationIds = participantConversations.map((row) => row.id);
    const conversations = await this.em.nativeUpdate(
      ConversationEntity,
      { agency: agencyId, account: accountId, participantId },
      { lastMessagePreview: null, erasedAt, updated_at: erasedAt },
    );
    const messages = conversationIds.length
      ? await this.em.nativeUpdate(
          MessageEntity,
          { conversation: { $in: conversationIds } },
          { text: null, failureDetail: null, erasedAt, updated_at: erasedAt },
        )
      : 0;

    return {
      comments: participantRows + replyRows,
      claims,
      conversations,
      messages,
    };
  }
}
