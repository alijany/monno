import { ConfigService } from '@nestjs/config';
import crypto from 'crypto';
import { InstagramOAuthService } from 'src/instagram/instagram.oauth.service';
import { InstagramOAuthController } from 'src/instagram/instagram.oauth.controller';
import { InstagramAccountController } from 'src/instagram/instagram.account.controller';
import { InstagramAccountService } from 'src/instagram/instagram.account.service';
import { InstagramCapabilityService } from 'src/instagram/instagram.capability.service';
import { InstagramCommentsService } from 'src/instagram/instagram.comments.service';
import { InstagramMessagingService } from 'src/instagram/instagram.messaging.service';
import { InstagramPublishService } from 'src/instagram/instagram.publish.service';
import { InstagramWebhookController } from 'src/instagram/instagram.controller';
import { PublishingService } from 'src/publishing/publishing.service';
import { PublishingController } from 'src/publishing/publishing.controller';
import { PublishingDispatcher } from 'src/publishing/publishing.dispatcher';
import { PublishingProcessor } from 'src/publishing/publishing.processor';
import { CommentAutoReplyProcessor } from 'src/publishing/comment-auto-reply.processor';
import { EngagementMessageProcessor } from 'src/engagement/engagement-message.processor';
import { EngagementService } from 'src/engagement/engagement.service';
import { EngagementMessageService } from 'src/engagement/engagement-message.service';
import { ProductCapabilitiesService } from './product-capabilities.service';

jest.mock('@mikro-orm/core', () => ({
  ...jest.requireActual('@mikro-orm/core'),
  CreateRequestContext:
    () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) =>
      descriptor,
}));

const off = new ProductCapabilitiesService(new ConfigService({}));
// Any dependency use before the policy refusal is a failure (including token,
// storage, cache/state, persistence, queue and send-claim access).
function entry(prototype: object) {
  return Object.assign(Object.create(prototype), { availability: off });
}

describe('disabled Instagram operation boundaries', () => {
  const operations: [object, string][] = [
    [InstagramOAuthController.prototype, 'authorizeUrl'],
    [InstagramAccountController.prototype, 'repair'],
    [InstagramOAuthService.prototype, 'createAuthorizeUrl'],
    [InstagramOAuthService.prototype, 'exchangeCode'],
    [InstagramAccountService.prototype, 'connect'],
    [InstagramAccountService.prototype, 'getAccessToken'],
    [InstagramCapabilityService.prototype, 'repair'],
    [InstagramPublishService.prototype, 'getQuotaUsage'],
    [InstagramPublishService.prototype, 'publishImage'],
    ...['readComment', 'listComments', 'reply', 'delete'].map(
      (name) => [InstagramCommentsService.prototype, name] as [object, string],
    ),
    ...['sendPrivateReply', 'sendText'].map(
      (name) => [InstagramMessagingService.prototype, name] as [object, string],
    ),
    [PublishingController.prototype, 'create'],
    ...[
      'createForAgency',
      'updateForAgency',
      'retryForAgency',
      'replaceAssetForAgency',
    ].map((name) => [PublishingService.prototype, name] as [object, string]),
    ...['refreshPost', 'reply', 'delete'].map(
      (name) => [EngagementService.prototype, name] as [object, string],
    ),
    [EngagementMessageService.prototype, 'sendMessage'],
  ];
  it.each(operations)(
    'refuses %p.%s before any dependency or mutation',
    async (prototype, name) => {
      const target = entry(prototype);
      await expect(
        Promise.resolve().then(() => target[name]()),
      ).rejects.toMatchObject({
        code: 'instagram.feature.unavailable',
        status: 503,
      });
    },
  );

  it('consumes OAuth state after disable, without exchanging or connecting', async () => {
    const target = Object.assign(entry(InstagramOAuthController.prototype), {
      configService: new ConfigService({
        APP_PUBLIC_URL: 'https://example.test',
      }),
      oauthService: {
        consumeState: jest.fn().mockResolvedValue({ agencyId: 1 }),
      },
    });
    const res = { redirect: jest.fn() };
    await target.callback(res, 'code', 'state');
    expect(target.oauthService.consumeState).toHaveBeenCalledWith('state');
    expect(res.redirect).toHaveBeenCalledWith(
      'https://example.test/dashboard/agency/instagram?result=unavailable',
    );
  });

  it('authenticates disabled webhook deliveries before acknowledging, without inspecting content', async () => {
    const config = new ConfigService({
      INSTAGRAM_APP_SECRET: 'test-secret',
      INSTAGRAM_WEBHOOK_VERIFY_TOKEN: 'verify',
    });
    const queue = { add: jest.fn() };
    const controller = new InstagramWebhookController(
      config,
      queue as never,
      queue as never,
      off,
    );
    const rawBody = Buffer.from('{"secret":"customer content"}');
    const req = {
      rawBody,
      headers: {
        'x-hub-signature-256':
          'sha256=' +
          crypto
            .createHmac('sha256', 'test-secret')
            .update(rawBody)
            .digest('hex'),
      },
      get body() {
        throw new Error('disabled body was inspected');
      },
    };
    await expect(controller.receive(req as never)).resolves.toEqual({
      received: true,
    });
    expect(queue.add).not.toHaveBeenCalled();
    req.headers['x-hub-signature-256'] = 'invalid';
    await expect(controller.receive(req as never)).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      controller.receive({ rawBody, headers: {} } as never),
    ).rejects.toMatchObject({ status: 403 });
    const unconfigured = new InstagramWebhookController(
      new ConfigService({}),
      queue as never,
      queue as never,
      off,
    );
    await expect(unconfigured.receive(req as never)).rejects.toMatchObject({
      status: 403,
    });
    expect(controller.verify('subscribe', 'challenge', 'verify')).toBe(
      'challenge',
    );
    expect(() =>
      controller.verify('subscribe', 'challenge', 'wrong'),
    ).toThrow();
    expect(() =>
      unconfigured.verify('subscribe', 'challenge', undefined),
    ).toThrow();
  });

  it.each([
    CommentAutoReplyProcessor.prototype,
    EngagementMessageProcessor.prototype,
  ])(
    'discards disabled queued intake before persistence or claims',
    async (prototype) => {
      await expect(
        entry(prototype).handle({
          get data() {
            throw new Error('content accessed');
          },
        }),
      ).resolves.toBeUndefined();
    },
  );

  it.each([EngagementService.prototype, EngagementMessageService.prototype])(
    'does not ingest disabled content through a direct service call',
    async (prototype) => {
      await expect(entry(prototype).ingestWebhook({})).resolves.toBeNull();
    },
  );

  it('does not claim or enqueue from a disabled tick or explicit publish-now path', async () => {
    const reconcileAvailability = jest.fn();
    const dispatcher = Object.assign(entry(PublishingDispatcher.prototype), {
      posts: { reconcileAvailability },
    });
    await dispatcher.tick();
    await expect(dispatcher.claimAndEnqueue(7)).rejects.toMatchObject({
      code: 'instagram.feature.unavailable',
    });
    expect(reconcileAvailability.mock.calls).toEqual([[], [7]]);
  });

  it('reconciles a queued publish before any token access or send', async () => {
    const reconcileAvailability = jest.fn();
    const processor = Object.assign(entry(PublishingProcessor.prototype), {
      posts: { reconcileAvailability },
    });
    await processor.handle({ data: { postId: 7 } });
    expect(reconcileAvailability).toHaveBeenCalledWith(7);
  });

  it('retains owner-only local disconnect and scoped stored reads', async () => {
    const accounts = {
      disconnect: jest.fn(),
      findForAgency: jest.fn().mockResolvedValue(null),
    };
    const controller = new InstagramAccountController(
      accounts as never,
      {} as never,
      off,
    );
    await controller.disconnect({ id: 8 } as never);
    await controller.get({ id: 8 } as never);
    expect(accounts.disconnect).toHaveBeenCalledWith(8);
    expect(accounts.findForAgency).toHaveBeenCalledWith(8);
  });
});
