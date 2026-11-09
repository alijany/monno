import {
  CodedBadRequestException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { PublishingService } from './publishing.service';
import {
  PublishFailureReason,
  ScheduledPostStatus,
} from './publishing.constants';
import { ScheduledPostEntity } from './scheduled-post.entity';

/**
 * Asset replacement, which is the one publishing action that writes to storage
 * and to the row in the same breath. The cases below are the ones a live
 * request cannot show: the refusal matrix, and the leak that would happen if a
 * failed flush left the freshly stored object behind.
 */
describe('PublishingService.replaceAssetForAgency', () => {
  const file = { buffer: Buffer.from('x'), size: 1, mimetype: 'image/jpeg' };

  function build(
    post: Partial<ScheduledPostEntity> | null,
    { flushFails = false } = {},
  ) {
    const persistAndFlush = jest.fn(async () => {
      if (flushFails) throw new Error('flush failed');
    });

    const repository = {
      findOne: jest.fn(async () => post),
      getEntityManager: () => ({ persistAndFlush }),
    };

    const assets = {
      store: jest.fn(async () => ({ url: 'https://cdn/new.jpg', key: 'new' })),
      discard: jest.fn(async () => undefined),
    };

    const service = new PublishingService(
      repository as never,
      {} as never,
      {} as never,
      assets as never,
      {
        instagram: true,
        assertInstagram: jest.fn(),
        isEligibleInstagramPlan: () => true,
      } as never,
    );

    return { service, assets, persistAndFlush };
  }

  function failedPost(
    reason = PublishFailureReason.MEDIA_UNREACHABLE,
    status = ScheduledPostStatus.FAILED,
  ) {
    return {
      id: 7,
      status,
      failureReason: reason,
      assetUrl: 'https://cdn/old.jpg',
      assetKey: 'old',
      scheduledAt: new Date('2026-08-01T16:30:00.000Z'),
      attemptCount: 1,
    } as ScheduledPostEntity;
  }

  it('swaps the asset, discards the old object, and leaves the plan alone', async () => {
    const post = failedPost();
    const { service, assets } = build(post);

    const result = await service.replaceAssetForAgency(3, 7, file as never);

    expect(result.assetUrl).toBe('https://cdn/new.jpg');
    expect(result.assetKey).toBe('new');
    expect(assets.store).toHaveBeenCalledWith(file, 3);
    expect(assets.discard).toHaveBeenCalledWith('old');

    // The repair must not double as a re-arm: status, slot and failure stay put
    // so publishing remains an explicit second decision.
    expect(result.status).toBe(ScheduledPostStatus.FAILED);
    expect(result.failureReason).toBe(PublishFailureReason.MEDIA_UNREACHABLE);
    expect(result.scheduledAt).toEqual(new Date('2026-08-01T16:30:00.000Z'));
  });

  it('discards the new object when the row cannot be saved', async () => {
    const { service, assets } = build(failedPost(), { flushFails: true });

    await expect(
      service.replaceAssetForAgency(3, 7, file as never),
    ).rejects.toThrow('flush failed');

    expect(assets.discard).toHaveBeenCalledWith('new');
    expect(assets.discard).not.toHaveBeenCalledWith('old');
  });

  it.each([
    ['a scheduled post', failedPost(undefined, ScheduledPostStatus.SCHEDULED)],
    [
      'a publishing post',
      failedPost(undefined, ScheduledPostStatus.PUBLISHING),
    ],
    ['a published post', failedPost(undefined, ScheduledPostStatus.PUBLISHED)],
    ['a canceled post', failedPost(undefined, ScheduledPostStatus.CANCELED)],
    ['a token failure', failedPost(PublishFailureReason.TOKEN_INVALID)],
    ['a quota failure', failedPost(PublishFailureReason.QUOTA_EXCEEDED)],
    ['an interrupted attempt', failedPost(PublishFailureReason.INTERRUPTED)],
  ])('refuses %s and stores nothing', async (_name, post) => {
    const { service, assets } = build(post);

    await expect(
      service.replaceAssetForAgency(3, 7, file as never),
    ).rejects.toBeInstanceOf(CodedBadRequestException);

    expect(assets.store).not.toHaveBeenCalled();
    expect(assets.discard).not.toHaveBeenCalled();
  });

  it("reads another agency's post as not found", async () => {
    const { service, assets } = build(null);

    await expect(
      service.replaceAssetForAgency(99, 7, file as never),
    ).rejects.toBeInstanceOf(CodedNotFoundException);

    expect(assets.store).not.toHaveBeenCalled();
  });
});
