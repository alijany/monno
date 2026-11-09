import { AgencyStatus } from 'src/agency/agency.constants';
import { EngagementCommentDirection } from 'src/engagement/engagement.constants';
import { InstagramAccountStatus } from 'src/instagram/instagram.constants';
import { CommentAutoReplyProcessor } from './comment-auto-reply.processor';

jest.mock('@mikro-orm/core', () => ({
  ...jest.requireActual('@mikro-orm/core'),
  CreateRequestContext:
    () =>
    (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor) =>
      descriptor,
}));

describe('CommentAutoReplyProcessor comment evidence', () => {
  const event = {
    igUserId: 'business-1',
    igMediaId: 'media-1',
    igCommentId: 'comment-1',
    text: 'تور لطفا',
    commenterId: 'customer-1',
    commenterUsername: 'traveler',
  };
  const post = {
    id: 5,
    autoReplyKeyword: 'تور',
    autoReplyMessage: 'جزئیات در پیام خصوصی',
    agency: { id: 1, status: AgencyStatus.ACTIVE },
    account: { id: 2, status: InstagramAccountStatus.CONNECTED },
  };
  const engagement = { ingestWebhook: jest.fn() };
  const autoReplies = {
    findArmedPost: jest.fn().mockResolvedValue(post),
    matches: jest.fn(() => true),
    hasHourlyCapacity: jest.fn().mockResolvedValue(true),
    composeMessage: jest.fn((message) => message),
    claim: jest.fn(),
    markSent: jest.fn(),
    markFailed: jest.fn(),
    markUnknown: jest.fn(),
  };
  const accounts = {
    getAccessTokenForCapability: jest.fn(() => 'token'),
  };
  const messaging = {
    sendPrivateReply: jest.fn().mockResolvedValue({
      recipientId: 'customer-1',
      messageId: 'message-1',
    }),
  };
  const processor = new CommentAutoReplyProcessor(
    {} as never,
    autoReplies as never,
    accounts as never,
    messaging as never,
    engagement as never,
    {
      instagram: true,
      assertInstagram: jest.fn(),
      isEligibleInstagramPlan: () => true,
    } as never,
  );

  beforeEach(() => jest.clearAllMocks());

  it('does not spend a private-send claim without a verified comment timestamp', async () => {
    engagement.ingestWebhook.mockResolvedValue({
      direction: EngagementCommentDirection.CUSTOMER,
      text: event.text,
      authorId: event.commenterId,
    });

    await processor.handle({ data: event } as never);

    expect(autoReplies.claim).not.toHaveBeenCalled();
    expect(messaging.sendPrivateReply).not.toHaveBeenCalled();
  });

  it('uses the unique claim as the at-most-once gate and stores returned ids', async () => {
    const stored = {
      direction: EngagementCommentDirection.CUSTOMER,
      text: event.text,
      authorId: event.commenterId,
      authorUsername: event.commenterUsername,
      commentedAt: new Date('2026-09-21T10:00:00Z'),
    };
    const claim = { id: 9 };
    engagement.ingestWebhook.mockResolvedValue(stored);
    autoReplies.claim.mockResolvedValueOnce(claim).mockResolvedValueOnce(null);

    await processor.handle({ data: event } as never);
    await processor.handle({ data: event } as never);

    expect(messaging.sendPrivateReply).toHaveBeenCalledTimes(1);
    expect(autoReplies.markSent).toHaveBeenCalledWith(claim, {
      recipientId: 'customer-1',
      messageId: 'message-1',
    });
  });
});
