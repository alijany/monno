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
  const messageQueue = { add: jest.fn().mockResolvedValue(undefined) };
  const controller = new InstagramWebhookController(
    config as never,
    queue as never,
    messageQueue as never,
    {
      instagram: true,
      assertInstagram: jest.fn(),
      isEligibleInstagramPlan: () => true,
    } as never,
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

  describe('messaging events', () => {
    function messagingRequest(entry: Record<string, unknown>) {
      const messagingBody = { object: 'instagram', entry: [entry] };
      const rawBody = Buffer.from(JSON.stringify(messagingBody));
      return {
        body: messagingBody,
        rawBody,
        headers: {
          'x-hub-signature-256': `sha256=${crypto
            .createHmac('sha256', secret)
            .update(rawBody)
            .digest('hex')}`,
        },
      };
    }

    it('queues an ordinary inbound message keyed by account and mid', async () => {
      await controller.receive(
        messagingRequest({
          id: 'business-1',
          messaging: [
            {
              sender: { id: 'customer-1' },
              recipient: { id: 'business-1' },
              timestamp: 1_795_000_000_000,
              message: { mid: 'mid-1', text: 'hi' },
            },
          ],
        }) as never,
      );

      expect(messageQueue.add).toHaveBeenCalledWith(
        expect.objectContaining({
          senderId: 'customer-1',
          recipientId: 'business-1',
          platformMessageId: 'mid-1',
          text: 'hi',
          isEcho: false,
        }),
        expect.objectContaining({
          jobId: 'message:business-1:mid-1',
          attempts: 1,
        }),
      );
    });

    it('queues an outgoing echo with isEcho set', async () => {
      await controller.receive(
        messagingRequest({
          id: 'business-1',
          messaging: [
            {
              sender: { id: 'business-1' },
              recipient: { id: 'customer-1' },
              timestamp: 1_795_000_001_000,
              message: { mid: 'mid-2', text: 'reply', is_echo: true },
            },
          ],
        }) as never,
      );

      expect(messageQueue.add).toHaveBeenCalledWith(
        expect.objectContaining({ platformMessageId: 'mid-2', isEcho: true }),
        expect.objectContaining({ jobId: 'message:business-1:mid-2' }),
      );
    });

    it('drops a self-test event where sender equals recipient', async () => {
      await controller.receive(
        messagingRequest({
          id: 'business-1',
          messaging: [
            {
              sender: { id: 'business-1' },
              recipient: { id: 'business-1' },
              timestamp: 1_795_000_002_000,
              message: { mid: 'mid-3', text: 'self test' },
            },
          ],
        }) as never,
      );

      expect(messageQueue.add).not.toHaveBeenCalled();
    });
  });
});
