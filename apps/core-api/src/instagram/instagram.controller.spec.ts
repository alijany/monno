import { ForbiddenException } from '@nestjs/common';
import crypto from 'crypto';
import { InstagramWebhookController } from './instagram.controller';

describe('InstagramWebhookController signed ingestion', () => {
  const secret = 'test-app-secret';
  const config = {
    get: jest.fn((key: string) =>
      key === 'INSTAGRAM_APP_SECRET' ? secret : undefined,
    ),
  };
  const queue = { add: jest.fn().mockResolvedValue(undefined) };
  const controller = new InstagramWebhookController(
    config as never,
    queue as never,
  );
  const body = {
    object: 'instagram',
    entry: [
      {
        id: 'business-1',
        time: 1_795_000_000,
        changes: [
          {
            field: 'comments',
            value: {
              id: 'comment-1',
              text: 'hello',
              from: { id: 'customer-1', username: 'traveler' },
              media: { id: 'media-1' },
            },
          },
        ],
      },
    ],
  };

  beforeEach(() => jest.clearAllMocks());

  function request(signature?: string) {
    const rawBody = Buffer.from(JSON.stringify(body));
    return {
      body,
      rawBody,
      headers: {
        'x-hub-signature-256':
          signature ??
          `sha256=${crypto
            .createHmac('sha256', secret)
            .update(rawBody)
            .digest('hex')}`,
      },
    };
  }

  it('queues signed replay deliveries with the same idempotency key', async () => {
    await controller.receive(request() as never);
    await controller.receive(request() as never);

    expect(queue.add).toHaveBeenCalledTimes(2);
    expect(queue.add).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        igCommentId: 'comment-1',
        igMediaId: 'media-1',
      }),
      expect.objectContaining({ jobId: 'comment:comment-1', attempts: 1 }),
    );
    expect(queue.add.mock.calls[1][1].jobId).toBe('comment:comment-1');
  });

  it('rejects a tampered signature before queueing', async () => {
    await expect(
      controller.receive(request('sha256=bad') as never),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(queue.add).not.toHaveBeenCalled();
  });
});
