import { ConfigService } from '@nestjs/config';
import { PublishingService } from 'src/publishing/publishing.service';
import { PublishingDispatcher } from 'src/publishing/publishing.dispatcher';
import { PublishingProcessor } from 'src/publishing/publishing.processor';
import {
  PublishFailureReason as Failure,
  ScheduledPostStatus as Status,
} from 'src/publishing/publishing.constants';
import { ScheduledPostEntity } from 'src/publishing/scheduled-post.entity';
import { ProductCapabilitiesService } from './product-capabilities.service';

jest.mock('@mikro-orm/core', () => ({
  ...jest.requireActual('@mikro-orm/core'),
  CreateRequestContext:
    () => (_target: unknown, _key: string, descriptor: PropertyDescriptor) =>
      descriptor,
}));

const cutoff = new Date('2026-01-01T00:00:00Z');
const on = () =>
  new ProductCapabilitiesService(
    new ConfigService({
      INSTAGRAM_ENABLED: 'true',
      INSTAGRAM_ACTIVATED_AT: cutoff.toISOString(),
    }),
  );
const off = new ProductCapabilitiesService(new ConfigService({}));

// Isolated legacy-plan store: execute the service's conditional updates against
// a mix of unsent, ambiguous and historical rows, including duplicate deliveries.
function matches(row: object, where: object): boolean {
  return Object.entries(where).every(([key, value]) => {
    if (key === '$or')
      return value.some((clause: object) => matches(row, clause));
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      return Object.entries(value).every(([op, expected]) => {
        const actual = row[key];
        switch (op) {
          case '$in':
            return (expected as unknown[]).includes(actual);
          case '$gt':
            return actual > expected;
          case '$lt':
            return actual < expected;
          case '$gte':
            return actual >= expected;
          case '$lte':
            return actual <= expected;
          default:
            throw new Error('Unexpected predicate ' + op);
        }
      });
    }
    return row[key] === value;
  });
}
function fixture(policy = on()) {
  const rows: Partial<ScheduledPostEntity>[] = [
    {
      id: 1,
      status: Status.SCHEDULED,
      attemptCount: 0,
      created_at: new Date('2025-01-01'),
      scheduledAt: new Date('2025-12-01'),
    },
    {
      id: 2,
      status: Status.PUBLISHING,
      attemptCount: 1,
      created_at: new Date('2025-01-01'),
    },
    {
      id: 3,
      status: Status.FAILED,
      failureReason: Failure.INTERRUPTED,
      attemptCount: 1,
      created_at: new Date('2025-01-01'),
    },
    {
      id: 4,
      status: Status.PUBLISHED,
      attemptCount: 1,
      created_at: new Date('2025-01-01'),
    },
    {
      id: 5,
      status: Status.SCHEDULED,
      attemptCount: 0,
      created_at: new Date('2026-01-02'),
      scheduledAt: new Date('2027-01-01'),
    },
    {
      id: 6,
      status: Status.SCHEDULED,
      attemptCount: 0,
      created_at: new Date('2026-01-02'),
      scheduledAt: new Date('2026-01-03'),
      agency: { id: 7 } as never,
      account: { id: 8, status: 'connected' } as never,
    },
    {
      id: 7,
      status: Status.SCHEDULED,
      attemptCount: 2,
      created_at: new Date('2025-01-01'),
    },
  ];
  const em = {
    nativeUpdate: jest.fn(async (_entity, where, data) => {
      const found = rows.filter((row) => matches(row, where));
      for (const row of found) {
        const attemptCount = row.attemptCount;
        Object.assign(row, data);
        if (data.attemptCount && typeof data.attemptCount === 'object')
          row.attemptCount = attemptCount + 1;
      }
      return found.length;
    }),
    persistAndFlush: jest.fn(),
  };
  const repository = {
    getEntityManager: () => em,
    findOne: jest.fn(
      async (where) => rows.find((row) => matches(row, where)) ?? null,
    ),
  };
  const service = new PublishingService(
    repository as never,
    {} as never,
    {} as never,
    {} as never,
    policy,
  );
  return { service, rows, em };
}

describe('activation schedule quarantine', () => {
  it('quarantines unsent schedules off without attempts/notifications, preserving unknown outcomes and published history', async () => {
    const { service, rows } = fixture(off);
    await service.reconcileAvailability();
    expect(rows[0]).toMatchObject({
      status: Status.FAILED,
      failureReason: Failure.FEATURE_DISABLED,
      attemptCount: 0,
    });
    expect(rows[1]).toMatchObject({
      status: Status.FAILED,
      failureReason: Failure.INTERRUPTED,
      attemptCount: 1,
    });
    expect(rows[2]).toMatchObject({
      status: Status.FAILED,
      failureReason: Failure.INTERRUPTED,
    });
    expect(rows[3].status).toBe(Status.PUBLISHED);
    const snapshot = JSON.stringify(rows);
    await service.reconcileAvailability();
    expect(JSON.stringify(rows)).toBe(snapshot);
    expect(await service.claim(1)).toBe(false);
    expect(await service.findDueIds()).toEqual([]);
  });

  it('quarantines pre-cutoff plans even if no process ran during the off period, preserving new future schedules across restarts', async () => {
    const { service, rows } = fixture();
    await service.reconcileAvailability();
    expect(rows[0].failureReason).toBe(Failure.FEATURE_DISABLED);
    expect(rows[1].failureReason).toBe(Failure.INTERRUPTED);
    expect(rows[6].failureReason).toBe(Failure.INTERRUPTED);
    expect(rows[4].status).toBe(Status.SCHEDULED);
    const snapshot = JSON.stringify(rows);
    await service.reconcileAvailability();
    expect(JSON.stringify(rows)).toBe(snapshot);
    expect(await service.claim(1)).toBe(false);
    expect(await service.claim(5)).toBe(true);
  });

  it.each(['retryForAgency', 'updateForAgency', 'replaceAssetForAgency'])(
    'refuses pre-cutoff rearming through %s',
    async (name) => {
      const { service, rows } = fixture();
      jest
        .spyOn(service, 'getForAgencyOrThrow')
        .mockResolvedValue(rows[0] as ScheduledPostEntity);
      await expect(
        service[name](7, 1, { scheduledAt: '2027-01-01T00:00:00Z' }),
      ).rejects.toMatchObject({ code: 'publishing.post.before_activation' });
      expect(rows[0].attemptCount).toBe(0);
    },
  );

  it('runs a new post through the existing single-attempt dispatch and mock-publish path', async () => {
    const availability = on();
    const { service, rows } = fixture(availability);
    const queue = { add: jest.fn().mockResolvedValue(undefined) };
    const dispatcher = new PublishingDispatcher(
      {} as never,
      queue as never,
      service,
      availability,
    );
    await expect(dispatcher.claimAndEnqueue(6)).resolves.toBe(true);
    expect(queue.add).toHaveBeenCalledWith(
      { postId: 6 },
      { attempts: 1, removeOnComplete: true },
    );
    const publisher = {
      publishImage: jest.fn().mockResolvedValue({
        containerId: 'c',
        igMediaId: 'm',
        permalink: 'url',
      }),
    };
    const accounts = {
      getAccessTokenForCapability: jest.fn().mockReturnValue('mock-token'),
    };
    jest.spyOn(service, 'publishedCountLast24h').mockResolvedValue(0);
    const markPublished = jest
      .spyOn(service, 'markPublished')
      .mockResolvedValue();
    const processor = new PublishingProcessor(
      {} as never,
      service,
      accounts as never,
      publisher as never,
      {} as never,
      availability,
    );
    await processor.handle({ data: { postId: 6 } } as never);
    expect(publisher.publishImage).toHaveBeenCalledTimes(1);
    expect(markPublished).toHaveBeenCalledWith(rows[5], {
      igContainerId: 'c',
      igMediaId: 'm',
      permalink: 'url',
    });
    expect(rows[5].attemptCount).toBe(1);
  });

  it('checks the cutoff again at worker entry for a stale queued claim', async () => {
    const availability = on();
    const { service, rows } = fixture(availability);
    const publisher = { publishImage: jest.fn() };
    const accounts = { getAccessTokenForCapability: jest.fn() };
    const processor = new PublishingProcessor(
      {} as never,
      service,
      accounts as never,
      publisher as never,
      {} as never,
      availability,
    );
    await processor.handle({ data: { postId: 2 } } as never);
    expect(rows[1].failureReason).toBe(Failure.INTERRUPTED);
    expect(accounts.getAccessTokenForCapability).not.toHaveBeenCalled();
    expect(publisher.publishImage).not.toHaveBeenCalled();
  });
});
