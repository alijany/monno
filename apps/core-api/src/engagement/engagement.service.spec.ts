import { AgencyEntity } from 'src/agency/agency.entity';
import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { CommentReplyStatus } from 'src/publishing/publishing.constants';
import { EngagementCommentEntity } from './engagement-comment.entity';
import {
  EngagementCommentDirection,
  EngagementCommentFilter,
  EngagementCommentSendStatus,
} from './engagement.constants';
import { EngagementService } from './engagement.service';

describe('EngagementService policy', () => {
  const entityManager = {
    persistAndFlush: jest.fn(),
    clear: jest.fn(),
  };
  const comments = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    create: jest.fn((value) => value),
    getEntityManager: jest.fn(() => entityManager),
  };
  const media = { find: jest.fn(), findOne: jest.fn() };
  const autoReplies = { find: jest.fn() };
  const accounts = {
    getAccessTokenForCapability: jest.fn(() => 'token'),
  };
  const instagram = {
    listComments: jest.fn(),
    readComment: jest.fn(),
    reply: jest.fn(),
    delete: jest.fn(),
  };
  const service = new EngagementService(
    comments as never,
    media as never,
    autoReplies as never,
    accounts as never,
    instagram as never,
    {
      instagram: true,
      assertInstagram: jest.fn(),
      isEligibleInstagramPlan: () => true,
    } as never,
  );

  beforeEach(() => jest.clearAllMocks());

  it('does not expose or mutate a comment belonging to another agency', async () => {
    comments.findOne.mockResolvedValueOnce(null);

    await expect(service.delete(2, 10)).rejects.toThrow('not found');
    expect(media.findOne).not.toHaveBeenCalled();
    expect(instagram.delete).not.toHaveBeenCalled();
  });

  it('returns a completed request key without sending the public reply twice', async () => {
    const post = {
      id: 20,
      agency: { id: 1 },
      account: { id: 3 },
      scheduledPost: { id: 4 },
      igMediaId: 'media-1',
    };
    const parent = {
      id: 10,
      agency: { id: 1 },
      publishedMedia: post,
      igCommentId: 'comment-1',
      direction: EngagementCommentDirection.CUSTOMER,
    };
    const sent = Object.assign(new EngagementCommentEntity(), {
      id: 11,
      agency: { id: 1 },
      publishedMedia: post,
      parentIgCommentId: 'comment-1',
      requestKey: 'request-1',
      text: 'پاسخ',
      direction: EngagementCommentDirection.BUSINESS,
      sendStatus: EngagementCommentSendStatus.SENT,
    });
    comments.findOne.mockResolvedValueOnce(parent).mockResolvedValueOnce(sent);
    media.findOne.mockResolvedValueOnce(post);

    await expect(
      service.reply({ id: 1 } as AgencyEntity, 10, 'پاسخ', 'request-1'),
    ).resolves.toMatchObject({ id: 11, sendStatus: 'sent' });
    expect(instagram.reply).not.toHaveBeenCalled();
  });

  it('keeps a private automation result in needs-reply until a public reply exists', async () => {
    const post = { id: 20 };
    const customer = Object.assign(new EngagementCommentEntity(), {
      id: 10,
      igCommentId: 'comment-1',
      publishedMedia: post,
      direction: EngagementCommentDirection.CUSTOMER,
      sendStatus: EngagementCommentSendStatus.RECEIVED,
      text: 'قیمت؟',
    });
    media.findOne.mockResolvedValue(post);
    comments.find.mockResolvedValue([customer]);
    autoReplies.find.mockResolvedValue([
      {
        igCommentId: 'comment-1',
        status: CommentReplyStatus.SENT,
        messageText: 'پیام خصوصی',
      },
    ]);

    const result = await service.listComments(
      1,
      20,
      EngagementCommentFilter.NEEDS_REPLY,
      1,
      20,
    );

    expect(result.total).toBe(1);
    expect(result.items[0].automation).toMatchObject({
      status: 'sent',
      message: 'پیام خصوصی',
    });
  });

  it('ignores webhook comments for media outside planner ownership', async () => {
    media.findOne.mockResolvedValue(null);

    await expect(
      service.ingestWebhook({
        igUserId: 'business',
        igMediaId: 'unknown-media',
        igCommentId: 'comment-1',
        text: 'hello',
      }),
    ).resolves.toBeNull();
    expect(comments.findOne).not.toHaveBeenCalled();
    expect(instagram.readComment).not.toHaveBeenCalled();
  });

  it('converges concurrent refreshes and a business echo on one row per Instagram id', async () => {
    const stored = new Map<string, EngagementCommentEntity>();
    const racingComments = {
      findOne: jest.fn(async ({ igCommentId }: { igCommentId: string }) =>
        stored.get(igCommentId),
      ),
      findOneOrFail: jest.fn(async ({ igCommentId }: { igCommentId: string }) =>
        stored.get(igCommentId),
      ),
      create: jest.fn((value) => value as EngagementCommentEntity),
      getEntityManager: jest.fn(() => ({
        clear: jest.fn(),
        persistAndFlush: jest.fn(async (entity: EngagementCommentEntity) => {
          const id = entity.igCommentId as string;
          if (stored.has(id)) {
            throw new UniqueConstraintViolationException(
              new Error('duplicate'),
            );
          }
          stored.set(id, entity);
        }),
      })),
    };
    const post = {
      id: 20,
      agency: { id: 1 },
      account: {
        id: 3,
        igUserId: 'business-1',
        appScopedId: 'business-app-1',
      },
      scheduledPost: { id: 4 },
      igMediaId: 'media-1',
    };
    const racingMedia = { findOne: jest.fn().mockResolvedValue(post) };
    const records = [
      {
        id: 'comment-1',
        mediaId: 'media-1',
        text: 'hello',
        timestamp: new Date('2026-09-21T10:00:00Z'),
        authorId: 'customer-1',
      },
      {
        id: 'reply-1',
        mediaId: 'media-1',
        parentId: 'comment-1',
        text: 'business reply',
        timestamp: new Date('2026-09-21T10:01:00Z'),
        authorId: 'business-app-1',
      },
    ];
    const racingInstagram = {
      listComments: jest.fn().mockResolvedValue(records),
    };
    const racingService = new EngagementService(
      racingComments as never,
      racingMedia as never,
      autoReplies as never,
      accounts as never,
      racingInstagram as never,
      {
        instagram: true,
        assertInstagram: jest.fn(),
        isEligibleInstagramPlan: () => true,
      } as never,
    );

    await Promise.all([
      racingService.refreshPost(1, 20),
      racingService.refreshPost(1, 20),
    ]);

    expect([...stored.keys()]).toEqual(['comment-1', 'reply-1']);
    expect(stored.get('reply-1')).toMatchObject({
      direction: EngagementCommentDirection.BUSINESS,
      parentIgCommentId: 'comment-1',
      sendStatus: EngagementCommentSendStatus.SENT,
    });
  });

  it('does not detach an existing public reply when echo read-back omits its parent', async () => {
    const post = {
      id: 20,
      agency: { id: 1 },
      account: {
        id: 3,
        igUserId: 'business-1',
        appScopedId: 'business-app-1',
      },
      igMediaId: 'media-1',
    };
    const existing = Object.assign(new EngagementCommentEntity(), {
      id: 11,
      agency: post.agency,
      account: post.account,
      publishedMedia: post,
      igMediaId: 'media-1',
      igCommentId: 'reply-1',
      parentIgCommentId: 'comment-1',
      direction: EngagementCommentDirection.BUSINESS,
      sendStatus: EngagementCommentSendStatus.SENT,
      text: 'reply',
    });
    media.findOne.mockResolvedValue(post);
    comments.findOne.mockResolvedValue(existing);
    instagram.readComment.mockResolvedValue({
      id: 'reply-1',
      mediaId: 'media-1',
      text: 'reply',
      timestamp: new Date('2026-09-21T10:02:00Z'),
      authorId: 'business-app-1',
    });

    await service.ingestWebhook({
      igUserId: 'business-1',
      igMediaId: 'media-1',
      igCommentId: 'reply-1',
      text: 'reply',
      commenterId: 'business-app-1',
    });

    expect(existing.parentIgCommentId).toBe('comment-1');
    expect(entityManager.persistAndFlush).toHaveBeenCalledTimes(2);
  });
});
