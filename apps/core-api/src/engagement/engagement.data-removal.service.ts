import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CommentAutoReplyEntity } from 'src/publishing/comment-auto-reply.entity';
import { EngagementCommentEntity } from './engagement-comment.entity';

/** Internal operator primitive for an accepted, identity-verified deletion request. */
@Injectable()
export class EngagementDataRemovalService {
  constructor(private readonly em: EntityManager) {}

  async eraseParticipant(
    agencyId: number,
    accountId: number,
    participantId: string,
  ): Promise<{ comments: number; claims: number }> {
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

    return { comments: participantRows + replyRows, claims };
  }
}
