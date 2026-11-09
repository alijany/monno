import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { AgencyEntity } from 'src/agency/agency.entity';
import { InstagramAccountStatus } from 'src/instagram/instagram.constants';
import { InstagramSendError } from 'src/instagram/instagram.messaging.service';
import { OutboundTransportError } from 'src/libs/outbound/outbound.error.transport';
import { ConversationEntity } from './conversation.entity';
import { EngagementMessageService } from './engagement-message.service';
import {
  EngagementMessageDirection,
  EngagementMessageSendStatus,
} from './engagement.constants';
import { MessageEntity } from './message.entity';

describe('EngagementMessageService policy', () => {
  const entityManager = {
    persistAndFlush: jest.fn(),
    clear: jest.fn(),
  };
  const conversations = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    create: jest.fn((value) => Object.assign(new ConversationEntity(), value)),
    getEntityManager: jest.fn(() => entityManager),
  };
  const messages = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    create: jest.fn((value) => Object.assign(new MessageEntity(), value)),
    getEntityManager: jest.fn(() => entityManager),
  };
  const comments = { findOne: jest.fn() };
  const accounts = {
    findForAgency: jest.fn(),
    findOne: jest.fn(),
    getCapability: jest.fn(() => ({ status: 'ready' })),
    getAccessTokenForCapability: jest.fn(() => 'token'),
  };
  const messaging = { sendText: jest.fn() };

  const service = new EngagementMessageService(
    conversations as never,
    messages as never,
    comments as never,
    accounts as never,
    messaging as never,
    {
      instagram: true,
      assertInstagram: jest.fn(),
      isEligibleInstagramPlan: () => true,
    } as never,
  );

  beforeEach(() => jest.clearAllMocks());

  const account = {
    id: 3,
    agency: { id: 1 },
    igUserId: 'business-1',
    appScopedId: 'business-app-1',
    status: InstagramAccountStatus.CONNECTED,
  };

  describe('ingestWebhook', () => {
    it('converges a duplicate delivery of the same mid onto one row', async () => {
      accounts.findOne.mockResolvedValue(account);
      const conversation = Object.assign(new ConversationEntity(), {
        id: 5,
        account,
        participantId: 'customer-1',
      });
      conversations.findOne.mockResolvedValue(conversation);
      const stored = Object.assign(new MessageEntity(), {
        id: 9,
        platformMessageId: 'mid-1',
      });
      messages.findOne.mockResolvedValue(stored);

      const result = await service.ingestWebhook({
        igUserId: 'business-1',
        senderId: 'customer-1',
        recipientId: 'business-1',
        platformMessageId: 'mid-1',
        timestamp: Date.parse('2026-09-21T10:00:00Z'),
        text: 'hi',
        isEcho: false,
      });

      expect(result).toBe(stored);
      expect(messages.create).not.toHaveBeenCalled();
    });

    it('never moves latestInboundAt backwards for a late out-of-order delivery', async () => {
      accounts.findOne.mockResolvedValue(account);
      const conversation = Object.assign(new ConversationEntity(), {
        id: 5,
        account,
        participantId: 'customer-1',
        latestInboundAt: new Date('2026-09-21T12:00:00Z'),
      });
      conversations.findOne.mockResolvedValue(conversation);
      messages.findOne.mockResolvedValue(null);

      await service.ingestWebhook({
        igUserId: 'business-1',
        senderId: 'customer-1',
        recipientId: 'business-1',
        platformMessageId: 'mid-late',
        // Earlier than the conversation's already-recorded latest inbound time.
        timestamp: Date.parse('2026-09-21T09:00:00Z'),
        text: 'delayed',
        isEcho: false,
      });

      expect(conversation.latestInboundAt).toEqual(
        new Date('2026-09-21T12:00:00Z'),
      );
    });

    it('never opens the window from an echo, regardless of its timestamp', async () => {
      accounts.findOne.mockResolvedValue(account);
      const conversation = Object.assign(new ConversationEntity(), {
        id: 5,
        account,
        participantId: 'customer-1',
        latestInboundAt: undefined,
      });
      conversations.findOne.mockResolvedValue(conversation);
      messages.findOne.mockResolvedValue(null);

      await service.ingestWebhook({
        igUserId: 'business-1',
        senderId: 'business-1',
        recipientId: 'customer-1',
        platformMessageId: 'mid-echo',
        timestamp: Date.parse('2026-09-21T12:00:00Z'),
        text: 'our own reply',
        isEcho: true,
      });

      expect(conversation.latestInboundAt).toBeUndefined();
    });

    it('rejects a future timestamp rather than trusting it', async () => {
      accounts.findOne.mockResolvedValue(account);
      const conversation = Object.assign(new ConversationEntity(), {
        id: 5,
        account,
        participantId: 'customer-1',
      });
      conversations.findOne.mockResolvedValue(conversation);
      messages.findOne.mockResolvedValue(null);

      await service.ingestWebhook({
        igUserId: 'business-1',
        senderId: 'customer-1',
        recipientId: 'business-1',
        platformMessageId: 'mid-future',
        timestamp: Date.now() + 60 * 60 * 1000,
        text: 'from the future',
        isEcho: false,
      });

      expect(conversation.latestInboundAt).toBeUndefined();
    });
  });

  it('does not expose a conversation belonging to another agency', async () => {
    conversations.findOne.mockResolvedValueOnce(null);

    await expect(
      service.sendMessage({ id: 1 } as AgencyEntity, 99, 'سلام', 'r-cross'),
    ).rejects.toMatchObject({ code: 'engagement.conversation.not_found' });
    expect(conversations.findOne).toHaveBeenCalledWith(
      { id: 99, agency: 1 },
      expect.anything(),
    );
    expect(messaging.sendText).not.toHaveBeenCalled();
  });

  describe('sendMessage', () => {
    function eligibleConversation() {
      return Object.assign(new ConversationEntity(), {
        id: 5,
        agency: { id: 1 },
        account,
        participantId: 'customer-1',
        latestInboundAt: new Date(Date.now() - 60 * 60 * 1000),
      });
    }

    it('returns a completed request key without sending twice', async () => {
      const conversation = eligibleConversation();
      conversations.findOne.mockResolvedValue(conversation);
      const sent = Object.assign(new MessageEntity(), {
        id: 11,
        agency: { id: 1 },
        conversation,
        requestKey: 'request-1',
        text: 'سلام',
        sendStatus: EngagementMessageSendStatus.SENT,
        direction: EngagementMessageDirection.BUSINESS,
      });
      messages.findOne.mockResolvedValue(sent);

      await expect(
        service.sendMessage({ id: 1 } as AgencyEntity, 5, 'سلام', 'request-1'),
      ).resolves.toMatchObject({ id: 11, sendStatus: 'sent' });
      expect(messaging.sendText).not.toHaveBeenCalled();
    });

    it('refuses a send exactly at the 24h boundary', async () => {
      const conversation = Object.assign(new ConversationEntity(), {
        id: 5,
        agency: { id: 1 },
        account,
        participantId: 'customer-1',
        latestInboundAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      });
      conversations.findOne.mockResolvedValue(conversation);
      messages.findOne.mockResolvedValue(null);

      await expect(
        service.sendMessage({ id: 1 } as AgencyEntity, 5, 'سلام', 'r-2'),
      ).rejects.toMatchObject({ code: 'engagement.message.window_expired' });
      expect(messaging.sendText).not.toHaveBeenCalled();
    });

    it('refuses a send on a revoked or disconnected account even inside the window', async () => {
      const conversation = Object.assign(new ConversationEntity(), {
        id: 5,
        agency: { id: 1 },
        account: { ...account, status: InstagramAccountStatus.REVOKED },
        participantId: 'customer-1',
        latestInboundAt: new Date(Date.now() - 60 * 60 * 1000),
      });
      conversations.findOne.mockResolvedValue(conversation);
      messages.findOne.mockResolvedValue(null);

      await expect(
        service.sendMessage({ id: 1 } as AgencyEntity, 5, 'سلام', 'r-revoked'),
      ).rejects.toMatchObject({
        code: 'engagement.message.window_account_unavailable',
      });
      expect(messaging.sendText).not.toHaveBeenCalled();
    });

    it('records a connect failure as FAILED and an inflight failure as UNKNOWN', async () => {
      const conversation = eligibleConversation();
      conversations.findOne.mockResolvedValue(conversation);
      messages.findOne.mockResolvedValue(null);
      messaging.sendText.mockRejectedValueOnce(
        new OutboundTransportError('connect', 'no route'),
      );

      await expect(
        service.sendMessage({ id: 1 } as AgencyEntity, 5, 'سلام', 'r-3'),
      ).rejects.toMatchObject({ code: 'engagement.message.send_unavailable' });
      const failed = entityManager.persistAndFlush.mock.calls
        .map(([entity]) => entity)
        .find((entity) => entity instanceof MessageEntity);
      expect(failed).toMatchObject({
        sendStatus: EngagementMessageSendStatus.FAILED,
        failureRetryable: true,
      });
    });

    it('marks an ambiguous inflight outcome unknown and never retryable', async () => {
      const conversation = eligibleConversation();
      conversations.findOne.mockResolvedValue(conversation);
      messages.findOne.mockResolvedValue(null);
      messaging.sendText.mockRejectedValueOnce(
        new OutboundTransportError('inflight', 'dropped after send'),
      );

      await expect(
        service.sendMessage({ id: 1 } as AgencyEntity, 5, 'سلام', 'r-4'),
      ).rejects.toMatchObject({ code: 'engagement.message.send_unavailable' });
      const unknown = entityManager.persistAndFlush.mock.calls
        .map(([entity]) => entity)
        .find((entity) => entity instanceof MessageEntity);
      expect(unknown).toMatchObject({
        sendStatus: EngagementMessageSendStatus.UNKNOWN,
        failureRetryable: false,
      });
    });

    it('refuses a definite policy rejection without offering retry', async () => {
      const conversation = eligibleConversation();
      conversations.findOne.mockResolvedValue(conversation);
      messages.findOne.mockResolvedValue(null);
      messaging.sendText.mockRejectedValueOnce(
        new InstagramSendError('refused', false, 'window closed'),
      );

      await expect(
        service.sendMessage({ id: 1 } as AgencyEntity, 5, 'سلام', 'r-5'),
      ).rejects.toMatchObject({ code: 'engagement.message.send_refused' });
    });

    it('reports a concurrent double-submit as already in progress', async () => {
      const conversation = eligibleConversation();
      conversations.findOne.mockResolvedValue(conversation);
      messages.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 99 });
      entityManager.persistAndFlush.mockImplementationOnce(() => {
        throw new UniqueConstraintViolationException(new Error('duplicate'));
      });

      await expect(
        service.sendMessage({ id: 1 } as AgencyEntity, 5, 'سلام', 'r-6'),
      ).rejects.toMatchObject({
        code: 'engagement.message.send_in_progress',
      });
    });

    it('refuses a cross-agency request key reuse', async () => {
      const conversation = eligibleConversation();
      conversations.findOne.mockResolvedValue(conversation);
      messages.findOne.mockResolvedValue({
        agency: { id: 2 },
        text: 'سلام',
      });

      await expect(
        service.sendMessage({ id: 1 } as AgencyEntity, 5, 'سلام', 'r-7'),
      ).rejects.toMatchObject({ code: 'engagement.message.request_conflict' });
    });
  });
});
