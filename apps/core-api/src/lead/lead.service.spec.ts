import { LockMode, UniqueConstraintViolationException } from '@mikro-orm/core';
import { NotificationEvent } from 'src/notification/notification.constants';
import { Role } from 'src/roles/roles.constants';
import {
  LeadActivityEvidence,
  LeadActivityKind,
  LeadCaptureMethod,
  LeadFollowUpFilter,
  LeadInformationField,
  LeadInformationOperation,
  LeadOwnerChangeVia,
  LeadStatus,
} from './lead.constants';
import { LeadActivityEntity } from './lead-activity.entity';
import {
  eraseActivityDetails,
  LeadDataRemovalService,
} from './lead.data-removal.service';
import { LeadEntity } from './lead.entity';
import { LeadService } from './lead.service';
import { TravelerRequestEntity } from './traveler-request.entity';

const AGENCY = 9;
const actor = { id: 12 } as never;
const KEY = '1f0c8c52-6c43-4f55-9d7e-2d0d7f1b9a10';

function harness(options: {
  lead?: Partial<LeadEntity> | null;
  prior?: Partial<LeadActivityEntity> | null;
  role?: Role | null;
}) {
  const lead =
    options.lead === null
      ? null
      : ({
          id: 5,
          agency: { id: AGENCY },
          entries: [],
          ownerDecisionExplicit: false,
          // The entity's own defaults.
          status: LeadStatus.OPEN,
          nextActionAllDay: false,
          ...options.lead,
        } as LeadEntity);
  const persisted: Record<string, unknown>[] = [];
  const em = {
    transactional: jest.fn((callback) => callback(em)),
    fork: jest.fn(() => em),
    findOne: jest.fn(async (entity) =>
      entity === LeadEntity ? lead : options.prior ?? null,
    ),
    create: jest.fn((entity, data) => {
      const created = { ...data, id: entity === LeadEntity ? 77 : undefined };
      if (entity === LeadActivityEntity) persisted.push(created);
      return created;
    }),
    persist: jest.fn(),
    flush: jest.fn(),
    getReference: jest.fn((_entity, id) => ({ id })),
    findAndCount: jest.fn(async () => [[], 0]),
  };
  const members = {
    getUserRole: jest.fn(async () =>
      options.role === undefined ? Role.AGENCY_MEMBER : options.role,
    ),
    listMembers: jest.fn(async () => []),
  };
  const notifier = { notifyUser: jest.fn(async () => undefined) };
  const service = new LeadService(
    em as never,
    members as never,
    notifier as never,
  );
  return { service, em, lead, persisted, members, notifier };
}

describe('LeadService', () => {
  describe('first-response claims', () => {
    it('locks the lead row without a join, so a waiting claim sees the committed owner', async () => {
      const { service, em } = harness({});
      await service.recordResponse(AGENCY, actor, 5, { requestKey: KEY });

      expect(em.findOne).toHaveBeenCalledWith(
        LeadEntity,
        { id: 5, agency: AGENCY, erasedAt: null },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
    });

    it('claims an unowned lead for the reporter, in the same flush as the response', async () => {
      const { service, lead, persisted, em } = harness({});
      await service.recordResponse(AGENCY, actor, 5, { requestKey: KEY });

      expect(persisted).toEqual([
        expect.objectContaining({
          kind: LeadActivityKind.RESPONSE_RECORDED,
          evidence: LeadActivityEvidence.STAFF_REPORTED,
          requestKey: KEY,
        }),
        expect.objectContaining({
          kind: LeadActivityKind.OWNER_CHANGED,
          newOwner: { id: 12 },
          details: { via: LeadOwnerChangeVia.RESPONSE },
        }),
      ]);
      expect(persisted[1].requestKey).toBeUndefined();
      expect(lead.owner).toEqual({ id: 12 });
      expect(em.flush).toHaveBeenCalledTimes(1);
    });

    it('never replaces an existing owner', async () => {
      const { service, lead, persisted } = harness({
        lead: { owner: { id: 1 } as never },
      });
      await service.recordResponse(AGENCY, actor, 5, { requestKey: KEY });

      expect(lead.owner).toEqual({ id: 1 });
      expect(persisted.map((activity) => activity.kind)).toEqual([
        LeadActivityKind.RESPONSE_RECORDED,
      ]);
    });

    it('leaves an explicitly cleared lead unassigned', async () => {
      const { service, lead, persisted } = harness({
        lead: { owner: null, ownerDecisionExplicit: true },
      });
      await service.recordResponse(AGENCY, actor, 5, { requestKey: KEY });

      expect(lead.owner).toBeNull();
      expect(persisted).toHaveLength(1);
    });

    it('refuses a reported time in the future before touching the lead', async () => {
      const { service, em } = harness({});
      await expect(async () =>
        service.recordResponse(AGENCY, actor, 5, {
          requestKey: KEY,
          occurredAt: new Date(Date.now() + 86_400_000).toISOString(),
        }),
      ).rejects.toMatchObject({
        response: { code: 'lead.response.future_time' },
      });
      expect(em.transactional).not.toHaveBeenCalled();
    });
  });

  describe('idempotency', () => {
    const prior = (overrides: Partial<LeadActivityEntity> = {}) =>
      ({
        agency: { id: AGENCY },
        kind: LeadActivityKind.RESPONSE_RECORDED,
        lead: { id: 5, erasedAt: undefined },
        ...overrides,
      } as never);

    it('answers a repeated key from its first result without writing', async () => {
      const { service, persisted, em } = harness({ prior: prior() });
      await expect(
        service.recordResponse(AGENCY, actor, 5, { requestKey: KEY }),
      ).resolves.toBe(5);
      expect(persisted).toHaveLength(0);
      expect(em.flush).not.toHaveBeenCalled();
    });

    it('refuses a key reused for another command', async () => {
      const { service } = harness({
        prior: prior({ kind: LeadActivityKind.OWNER_CHANGED }),
      });
      await expect(
        service.recordResponse(AGENCY, actor, 5, { requestKey: KEY }),
      ).rejects.toMatchObject({ response: { code: 'lead.request_conflict' } });
    });

    it('refuses a key that belongs to another agency', async () => {
      const { service } = harness({
        prior: prior({ agency: { id: 3 } as never }),
      });
      await expect(
        service.recordResponse(AGENCY, actor, 5, { requestKey: KEY }),
      ).rejects.toMatchObject({ response: { code: 'lead.request_conflict' } });
    });

    it('cannot recreate an erased lead from a stale create retry', async () => {
      const { service, persisted } = harness({
        prior: prior({
          kind: LeadActivityKind.CREATED,
          lead: { id: 5, erasedAt: new Date() } as never,
        }),
      });
      await expect(
        service.create({ id: AGENCY } as never, actor, {
          requestKey: KEY,
          title: 'Again',
        }),
      ).rejects.toMatchObject({ response: { code: 'lead.not_found' } });
      expect(persisted).toHaveLength(0);
    });

    it('answers a concurrent duplicate create from the committed winner', async () => {
      const { service, em } = harness({});
      em.transactional.mockRejectedValueOnce(
        new UniqueConstraintViolationException(new Error('duplicate')),
      );
      em.findOne.mockResolvedValueOnce(
        prior({ kind: LeadActivityKind.CREATED, lead: { id: 41 } as never }),
      );
      await expect(
        service.create({ id: AGENCY } as never, actor, {
          requestKey: KEY,
          title: 'Twice',
        }),
      ).resolves.toBe(41);
    });
  });

  describe('responsibility and authorization', () => {
    it('starts a created lead unassigned unless an owner is chosen', async () => {
      const { service, persisted, em } = harness({});
      await service.create({ id: AGENCY } as never, actor, {
        requestKey: KEY,
        title: 'Kish',
      });

      const created = em.create.mock.calls.find(
        ([entity]) => entity === LeadEntity,
      )[1];
      expect(created.owner).toBeUndefined();
      expect(created.captureMethod).toBe(LeadCaptureMethod.MANUAL);
      expect(persisted.map((activity) => activity.kind)).toEqual([
        LeadActivityKind.CREATED,
      ]);
    });

    it('refuses an assignee who is not an accepted member of this agency', async () => {
      const { service, persisted, members } = harness({ role: null });
      await expect(
        service.assign(AGENCY, actor, 5, { requestKey: KEY, ownerUserId: 13 }),
      ).rejects.toMatchObject({
        response: { code: 'lead.assignee.not_member' },
      });
      expect(members.getUserRole).toHaveBeenCalledWith(13, AGENCY);
      expect(persisted).toHaveLength(0);
    });

    it('records an explicit clear and marks the decision explicit', async () => {
      const { service, lead, persisted } = harness({
        lead: { owner: { id: 12 } as never },
      });
      await service.assign(AGENCY, actor, 5, {
        requestKey: KEY,
        ownerUserId: null,
      });

      expect(lead.owner).toBeNull();
      expect(lead.ownerDecisionExplicit).toBe(true);
      expect(persisted).toEqual([
        expect.objectContaining({
          kind: LeadActivityKind.OWNER_CHANGED,
          previousOwner: { id: 12 },
          details: { via: LeadOwnerChangeVia.EXPLICIT },
        }),
      ]);
    });

    it('treats another agency’s lead as not found', async () => {
      const { service } = harness({ lead: null });
      await expect(
        service.update(AGENCY, actor, 5, { requestKey: KEY, title: 'x' }),
      ).rejects.toMatchObject({ response: { code: 'lead.not_found' } });
    });
  });
});

describe('lead erasure', () => {
  it('erases a traveler request together with the lead it became', async () => {
    const lead = {
      id: 5,
      title: 'Kish — Sara',
      contactDetails: '0912',
      entries: [],
    } as unknown as LeadEntity;
    const request = {
      id: 7,
      contactName: 'Sara',
      phone: '+989121234567',
      message: 'two people',
      rejectNote: null,
      fingerprint: 'abc',
      lead: { id: 5 },
    } as unknown as TravelerRequestEntity;
    const connection = { execute: jest.fn(async () => ({ affectedRows: 1 })) };
    const em = {
      transactional: jest.fn((callback) => callback(em)),
      findOne: jest.fn(async (entity) =>
        entity === TravelerRequestEntity ? request : lead,
      ),
      find: jest.fn(async () => []),
      flush: jest.fn(),
      getTransactionContext: jest.fn(() => 'trx'),
      getConnection: jest.fn(() => connection),
    };
    const service = new LeadDataRemovalService(em as never);

    await expect(service.eraseTravelerRequest(AGENCY, 7)).resolves.toEqual({
      erased: true,
      notifications: 1,
      leadErased: true,
    });
    expect(request).toMatchObject({
      contactName: null,
      phone: null,
      message: null,
      fingerprint: null,
    });
    expect(request.erasedAt).toBeInstanceOf(Date);
    expect(lead.erasedAt).toBeInstanceOf(Date);
    expect(connection.execute).toHaveBeenCalledWith(
      expect.stringContaining('travelerRequestId'),
      [7, 'traveler_request_received', '7'],
      'run',
      'trx',
    );
    // A second erasure finds nothing left to clear.
    await expect(service.eraseTravelerRequest(AGENCY, 7)).resolves.toEqual({
      erased: false,
      notifications: 0,
      leadErased: false,
    });
  });

  it('keeps structural activity facts and drops every staff-typed label', () => {
    expect(
      eraseActivityDetails({
        captureMethod: LeadCaptureMethod.MANUAL,
        sourceLabel: 'Referral 09121234567',
      }),
    ).toEqual({ captureMethod: LeadCaptureMethod.MANUAL, sourceLabel: null });

    expect(
      eraseActivityDetails({
        changes: [
          {
            field: LeadInformationField.ENTRY,
            entryId: 'e1',
            label: 'Phone 0912',
            operation: LeadInformationOperation.ADDED,
          },
          {
            field: LeadInformationField.NOTES,
            operation: LeadInformationOperation.SET,
          },
        ],
      }),
    ).toEqual({
      changes: [
        {
          field: LeadInformationField.ENTRY,
          entryId: 'e1',
          operation: LeadInformationOperation.ADDED,
        },
        {
          field: LeadInformationField.NOTES,
          operation: LeadInformationOperation.SET,
        },
      ],
    });
  });

  it('clears readable content and hides the lead, once', async () => {
    const lead = {
      id: 5,
      title: 'Sara',
      nextActionText: 'Call Sara',
      outcomeLabel: 'Sara booked',
      outcomeNote: 'note',
      contactName: 'Sara',
      contactDetails: '0912',
      sourceLabel: 'Referral 0912',
      notes: 'call 0912',
      entries: [{ id: 'e1', label: 'Phone', value: '0912' }],
    } as LeadEntity;
    const activity = {
      details: { captureMethod: LeadCaptureMethod.MANUAL, sourceLabel: 'x' },
    };
    const connection = { execute: jest.fn(async () => ({ affectedRows: 2 })) };
    const em = {
      transactional: jest.fn((callback) => callback(em)),
      // A manual lead: no traveler request points at it.
      findOne: jest.fn(async (entity) => (entity === LeadEntity ? lead : null)),
      find: jest.fn(async () => [activity]),
      flush: jest.fn(),
      getTransactionContext: jest.fn(() => 'trx'),
      getConnection: jest.fn(() => connection),
    };
    const service = new LeadDataRemovalService(em as never);

    await expect(service.eraseLead(AGENCY, 5)).resolves.toEqual({
      erased: true,
      activities: 1,
      notifications: 2,
      requestErased: false,
    });
    // Assignment alerts lose their readable metadata, inside the transaction.
    expect(connection.execute).toHaveBeenCalledWith(
      expect.stringContaining('update notification_entity'),
      [5, 'lead_assigned', '5'],
      'run',
      'trx',
    );
    expect(lead).toMatchObject({
      title: null,
      contactName: null,
      contactDetails: null,
      sourceLabel: null,
      notes: null,
      entries: [],
      nextActionText: null,
      outcomeLabel: null,
      outcomeNote: null,
    });
    expect(lead.erasedAt).toBeInstanceOf(Date);
    expect(activity.details.sourceLabel).toBeNull();

    await expect(service.eraseLead(AGENCY, 5)).resolves.toEqual({
      erased: false,
      activities: 0,
      notifications: 0,
      requestErased: false,
    });
  });
});

const ACTION = '7d1f3c9e-2b4a-4c8e-9f10-1a2b3c4d5e6f';
const OTHER_ACTION = '0a9b8c7d-6e5f-4a3b-9c2d-1e0f9a8b7c6d';
const kinds = (persisted: Record<string, unknown>[]) =>
  persisted.map((activity) => activity.kind);

describe('LeadService follow-up', () => {
  describe('next action', () => {
    it('creates an action with a fresh identity and records only its schedule', async () => {
      const { service, lead, persisted } = harness({});
      await service.setNextAction(AGENCY, actor, 5, {
        requestKey: KEY,
        text: 'Call about the Kish dates',
        dueAt: '2026-11-12T06:30:00.000Z',
      });

      expect(lead.nextActionId).toMatch(/^[0-9a-f-]{36}$/);
      expect(persisted).toEqual([
        expect.objectContaining({
          kind: LeadActivityKind.NEXT_ACTION_SET,
          requestKey: KEY,
          details: {
            actionId: lead.nextActionId,
            dueAt: '2026-11-12T06:30:00.000Z',
            allDay: false,
          },
        }),
      ]);
      expect(JSON.stringify(persisted.map((a) => a.details))).not.toContain(
        'Kish',
      );
    });

    it('allows a text-only action', async () => {
      const { service, lead } = harness({});
      await service.setNextAction(AGENCY, actor, 5, {
        requestKey: KEY,
        text: 'Send the brochure',
      });
      expect(lead.nextActionDueAt).toBeNull();
      expect(lead.nextActionAllDay).toBe(false);
    });

    it('reschedules the same action in place and keeps the replaced time', async () => {
      const { service, lead, persisted } = harness({
        lead: {
          nextActionId: ACTION,
          nextActionText: 'Call',
          nextActionDueAt: new Date('2026-11-12T06:30:00.000Z'),
        },
      });
      await service.setNextAction(AGENCY, actor, 5, {
        requestKey: KEY,
        actionId: ACTION,
        text: 'Call',
        dueAt: '2026-11-13T06:30:00.000Z',
      });

      expect(lead.nextActionId).toBe(ACTION);
      expect(persisted).toEqual([
        expect.objectContaining({
          kind: LeadActivityKind.NEXT_ACTION_CHANGED,
          details: expect.objectContaining({
            actionId: ACTION,
            previousDueAt: '2026-11-12T06:30:00.000Z',
            rescheduled: true,
            textChanged: false,
          }),
        }),
      ]);
    });

    it('writes nothing for an unchanged action', async () => {
      const due = new Date('2026-11-12T06:30:00.000Z');
      const { service, persisted, em } = harness({
        lead: {
          nextActionId: ACTION,
          nextActionText: 'Call',
          nextActionDueAt: due,
        },
      });
      await service.setNextAction(AGENCY, actor, 5, {
        requestKey: KEY,
        actionId: ACTION,
        text: 'Call',
        dueAt: due.toISOString(),
      });
      expect(persisted).toHaveLength(0);
      expect(em.flush).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['a form opened before an action existed', undefined, OTHER_ACTION],
      ['a form opened on a different action', ACTION, OTHER_ACTION],
      ['a form that thinks there is none', ACTION, undefined],
    ])('refuses %s', async (_case, current, submitted) => {
      const { service, persisted } = harness({
        lead: { nextActionId: current, nextActionText: current && 'Call' },
      });
      await expect(
        service.setNextAction(AGENCY, actor, 5, {
          requestKey: KEY,
          actionId: submitted,
          text: 'Something else',
        }),
      ).rejects.toMatchObject({ response: { code: 'lead.next_action.stale' } });
      expect(persisted).toHaveLength(0);
    });

    it('refuses planning on a closed lead', async () => {
      const { service } = harness({ lead: { status: LeadStatus.CLOSED } });
      await expect(
        service.setNextAction(AGENCY, actor, 5, { requestKey: KEY, text: 'x' }),
      ).rejects.toMatchObject({ response: { code: 'lead.closed' } });
    });

    it('completes only the action the reader saw, and distinctly from clearing', async () => {
      const open = {
        nextActionId: ACTION,
        nextActionText: 'Call',
        nextActionDueAt: new Date('2026-11-12T06:30:00.000Z'),
      };

      const stale = harness({ lead: open });
      await expect(
        stale.service.completeNextAction(AGENCY, actor, 5, {
          requestKey: KEY,
          actionId: OTHER_ACTION,
        }),
      ).rejects.toMatchObject({ response: { code: 'lead.next_action.stale' } });

      const completed = harness({ lead: open });
      await completed.service.completeNextAction(AGENCY, actor, 5, {
        requestKey: KEY,
        actionId: ACTION,
      });
      const cleared = harness({ lead: open });
      await cleared.service.clearNextAction(AGENCY, actor, 5, {
        requestKey: KEY,
        actionId: ACTION,
      });

      expect(kinds(completed.persisted)).toEqual([
        LeadActivityKind.NEXT_ACTION_COMPLETED,
      ]);
      expect(kinds(cleared.persisted)).toEqual([
        LeadActivityKind.NEXT_ACTION_CLEARED,
      ]);
      for (const { lead, persisted } of [completed, cleared]) {
        expect(lead.nextActionId).toBeNull();
        expect(persisted[0].details).toEqual({
          actionId: ACTION,
          dueAt: '2026-11-12T06:30:00.000Z',
          allDay: false,
        });
      }
    });

    it('answers a retried completion without counting the work twice', async () => {
      const { service, persisted } = harness({
        lead: { nextActionId: null },
        prior: {
          agency: { id: AGENCY },
          kind: LeadActivityKind.NEXT_ACTION_COMPLETED,
          lead: { id: 5 },
        } as never,
      });
      await expect(
        service.completeNextAction(AGENCY, actor, 5, {
          requestKey: KEY,
          actionId: ACTION,
        }),
      ).resolves.toBe(5);
      expect(persisted).toHaveLength(0);
    });
  });

  describe('close, reopen and outcome', () => {
    it('cancels the pending action with its own event, then closes with outcome facts only', async () => {
      const { service, lead, persisted } = harness({
        lead: { nextActionId: ACTION, nextActionText: 'Call' },
      });
      await service.close(AGENCY, actor, 5, {
        requestKey: KEY,
        outcomeLabel: 'Booked elsewhere',
        outcomeNote: 'Found a cheaper package',
      });

      expect(kinds(persisted)).toEqual([
        LeadActivityKind.NEXT_ACTION_CANCELLED,
        LeadActivityKind.CLOSED,
      ]);
      expect(persisted[0].requestKey).toBeUndefined();
      expect(persisted[1]).toMatchObject({
        requestKey: KEY,
        details: { outcomeLabel: 'Booked elsewhere', hasNote: true },
      });
      expect(JSON.stringify(persisted.map((a) => a.details))).not.toContain(
        'cheaper',
      );
      expect(lead).toMatchObject({
        status: LeadStatus.CLOSED,
        nextActionId: null,
        lastActivityKind: LeadActivityKind.CLOSED,
      });
    });

    it('allows closing with no outcome, recorded as unknown', async () => {
      const { service, persisted } = harness({});
      await service.close(AGENCY, actor, 5, { requestKey: KEY });
      expect(persisted[0].details).toEqual({
        outcomeLabel: null,
        hasNote: false,
      });
    });

    it('refuses to close a closed lead instead of recording a second close', async () => {
      const { service, persisted } = harness({
        lead: { status: LeadStatus.CLOSED },
      });
      await expect(
        service.close(AGENCY, actor, 5, { requestKey: KEY }),
      ).rejects.toMatchObject({ response: { code: 'lead.already_closed' } });
      expect(persisted).toHaveLength(0);
    });

    it('reopens without restoring the cancelled action, and ignores reopening an open lead', async () => {
      const closed = harness({
        lead: { status: LeadStatus.CLOSED, closedAt: new Date() },
      });
      await closed.service.reopen(AGENCY, actor, 5, { requestKey: KEY });
      expect(closed.lead).toMatchObject({
        status: LeadStatus.OPEN,
        closedAt: null,
      });
      expect(closed.lead.nextActionId).toBeUndefined();
      expect(kinds(closed.persisted)).toEqual([LeadActivityKind.REOPENED]);

      const open = harness({});
      await open.service.reopen(AGENCY, actor, 5, { requestKey: KEY });
      expect(open.persisted).toHaveLength(0);
    });

    it('corrects a closed outcome as a correction, never as another close', async () => {
      const closed = harness({
        lead: { status: LeadStatus.CLOSED, outcomeLabel: 'Booked' },
      });
      await closed.service.correctOutcome(AGENCY, actor, 5, {
        requestKey: KEY,
        outcomeLabel: 'Postponed',
      });
      expect(closed.persisted).toEqual([
        expect.objectContaining({
          kind: LeadActivityKind.OUTCOME_CORRECTED,
          details: { outcomeLabel: 'Postponed', hasNote: false },
        }),
      ]);

      const open = harness({});
      await expect(
        open.service.correctOutcome(AGENCY, actor, 5, {
          requestKey: KEY,
          outcomeLabel: 'Postponed',
        }),
      ).rejects.toMatchObject({ response: { code: 'lead.not_closed' } });
    });
  });

  describe('assignment alerts', () => {
    it('alerts the colleague once, in-app only, after the transfer commits', async () => {
      const { service, notifier } = harness({
        lead: { title: 'Kish family', owner: null },
      });
      await service.assign(AGENCY, actor, 5, {
        requestKey: KEY,
        ownerUserId: 30,
      });

      expect(notifier.notifyUser).toHaveBeenCalledTimes(1);
      expect(notifier.notifyUser).toHaveBeenCalledWith(
        { id: 30 },
        NotificationEvent.LEAD_ASSIGNED,
        expect.objectContaining({
          link: '/dashboard/leads/5',
          metadata: expect.objectContaining({
            leadId: 5,
            leadTitle: 'Kish family',
          }),
        }),
      );
      const [, , notification] = notifier.notifyUser.mock.calls[0] as never[];
      expect(notification).not.toHaveProperty('escalate');
      expect((notification as { message: string }).message).not.toContain(
        'Kish',
      );
    });

    it.each([
      ['a self-assignment', { lead: {}, ownerUserId: 12 }],
      ['a no-op', { lead: { owner: { id: 30 } }, ownerUserId: 30 }],
      ['a clear', { lead: { owner: { id: 30 } }, ownerUserId: null }],
    ])('stays silent for %s', async (_case, input) => {
      const { service, notifier } = harness({ lead: input.lead as never });
      await service.assign(AGENCY, actor, 5, {
        requestKey: KEY,
        ownerUserId: input.ownerUserId,
      });
      expect(notifier.notifyUser).not.toHaveBeenCalled();
    });

    it('stays silent for a replayed or refused assignment', async () => {
      const replayed = harness({
        prior: {
          agency: { id: AGENCY },
          kind: LeadActivityKind.OWNER_CHANGED,
          lead: { id: 5 },
        } as never,
      });
      await replayed.service.assign(AGENCY, actor, 5, {
        requestKey: KEY,
        ownerUserId: 30,
      });
      expect(replayed.notifier.notifyUser).not.toHaveBeenCalled();

      const refused = harness({ role: null });
      await expect(
        refused.service.assign(AGENCY, actor, 5, {
          requestKey: KEY,
          ownerUserId: 30,
        }),
      ).rejects.toBeDefined();
      expect(refused.notifier.notifyUser).not.toHaveBeenCalled();
    });

    it('alerts an explicit owner chosen at creation, but not a self-assigned creator', async () => {
      const other = harness({});
      await other.service.create({ id: AGENCY } as never, actor, {
        requestKey: KEY,
        title: 'Kish',
        ownerUserId: 30,
      });
      expect(other.notifier.notifyUser).toHaveBeenCalledTimes(1);

      const self = harness({});
      await self.service.create({ id: AGENCY } as never, actor, {
        requestKey: KEY,
        title: 'Kish',
        ownerUserId: 12,
      });
      expect(self.notifier.notifyUser).not.toHaveBeenCalled();
    });
  });

  describe('follow-up views', () => {
    afterEach(() => jest.useRealTimers());

    const whereFor = async (
      followUp: LeadFollowUpFilter,
      tz: string,
    ): Promise<Record<string, unknown>> => {
      const { service, em } = harness({});
      await service.list(AGENCY, 12, { followUp, tz });
      return em.findAndCount.mock.calls[0][1] as Record<string, unknown>;
    };

    it.each([
      // 23:30 in Tehran: today ends 30 minutes later.
      ['Asia/Tehran', '2026-11-11T20:00:00.000Z', '2026-11-11T20:30:00.000Z'],
      // The same instant is noon in Los Angeles, whose today ends at 08:00Z.
      [
        'America/Los_Angeles',
        '2026-11-11T20:00:00.000Z',
        '2026-11-12T08:00:00.000Z',
      ],
    ])(
      'ends "due today" at the viewer’s midnight in %s',
      async (tz, now, end) => {
        jest.useFakeTimers().setSystemTime(new Date(now));
        expect(await whereFor(LeadFollowUpFilter.DUE_TODAY, tz)).toMatchObject({
          status: LeadStatus.OPEN,
          nextActionDueAt: { $gte: new Date(now), $lt: new Date(end) },
        });
      },
    );

    it('lists only open, dated, past-due work as overdue', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-11-11T20:00:00.000Z'));
      expect(
        await whereFor(LeadFollowUpFilter.OVERDUE, 'Asia/Tehran'),
      ).toMatchObject({
        status: LeadStatus.OPEN,
        nextActionDueAt: { $lt: new Date('2026-11-11T20:00:00.000Z') },
      });
    });
  });
});

describe('lead erasure of follow-up content', () => {
  it('drops outcome labels from close and correction history', () => {
    expect(
      eraseActivityDetails({ outcomeLabel: 'Ali 0912', hasNote: true }),
    ).toEqual({ outcomeLabel: null, hasNote: true });
    expect(
      eraseActivityDetails({ actionId: ACTION, dueAt: null, allDay: false }),
    ).toEqual({ actionId: ACTION, dueAt: null, allDay: false });
  });
});
