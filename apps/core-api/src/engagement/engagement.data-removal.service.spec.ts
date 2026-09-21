import { CommentAutoReplyEntity } from 'src/publishing/comment-auto-reply.entity';
import { EngagementCommentEntity } from './engagement-comment.entity';
import { EngagementDataRemovalService } from './engagement.data-removal.service';

describe('EngagementDataRemovalService', () => {
  it('erases participant text, related outgoing snapshots and private-send data', async () => {
    const em = {
      find: jest
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ igCommentId: 'comment-1' }]),
      nativeUpdate: jest
        .fn()
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(1),
    };
    const service = new EngagementDataRemovalService(em as never);

    await expect(
      service.eraseParticipant(7, 8, 'participant-1'),
    ).resolves.toEqual({ comments: 2, claims: 1 });

    expect(em.find).toHaveBeenNthCalledWith(1, EngagementCommentEntity, {
      agency: 7,
      account: 8,
      authorId: 'participant-1',
    });
    expect(em.find).toHaveBeenNthCalledWith(2, CommentAutoReplyEntity, {
      agency: 7,
      account: 8,
      commenterId: 'participant-1',
    });

    expect(em.nativeUpdate).toHaveBeenNthCalledWith(
      1,
      EngagementCommentEntity,
      { agency: 7, account: 8, authorId: 'participant-1' },
      expect.objectContaining({
        authorId: null,
        authorUsername: null,
        text: null,
      }),
    );
    expect(em.nativeUpdate).toHaveBeenNthCalledWith(
      2,
      EngagementCommentEntity,
      {
        agency: 7,
        account: 8,
        parentIgCommentId: { $in: ['comment-1'] },
      },
      expect.objectContaining({ text: null }),
    );
    expect(em.nativeUpdate).toHaveBeenNthCalledWith(
      3,
      CommentAutoReplyEntity,
      { agency: 7, account: 8, commenterId: 'participant-1' },
      expect.objectContaining({
        commenterId: null,
        messageText: null,
        recipientId: null,
        messageId: null,
      }),
    );
  });
});
