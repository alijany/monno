import {
  CRAWL_DISPATCH_RETRY_MS,
  CRAWL_LEASE_MS,
  CRAWL_LEASE_RENEW_MS,
  CRAWL_RUN_DEADLINE_MS,
  CrawlJobFailureReason,
  CrawlJobStatus,
} from '../crawler.constants';
import { CrawlRunStore } from '../testing/crawl-run-store';
import { CrawlJobEntity } from './crawl-job.entity';
import { CrawlJobService, crawlQueueJobId } from './crawl-job.service';

/**
 * Run claiming, dispatch and ownership against the in-memory run store and a
 * scripted queue. Every case is a race or a crash the brief names: two
 * callers, a queue that fails before or after acknowledging, a worker faster
 * than its enqueue response, a lease nobody renews.
 */

type QueueState = 'waiting' | 'active' | 'completed' | 'failed';

function queueDouble() {
  const entries = new Map<string, QueueState>();
  const behaviour = {
    /** Reject the next N adds without storing them. */
    rejectAdds: 0,
    /** Store the next add, then reject as if the response was lost. */
    loseAck: false,
    /** Every inspection call throws (Redis unreachable). */
    unreachable: false,
  };
  const adds: { jobId: string; payload: unknown }[] = [];
  const queue = {
    add: jest.fn(async (payload: unknown, opts: { jobId: string }) => {
      if (behaviour.rejectAdds > 0) {
        behaviour.rejectAdds -= 1;
        throw new Error('Connection is closed.');
      }
      adds.push({ jobId: opts.jobId, payload });
      if (!entries.has(opts.jobId)) entries.set(opts.jobId, 'waiting');
      if (behaviour.loseAck) {
        behaviour.loseAck = false;
        throw new Error('Command timed out');
      }
      return { id: opts.jobId };
    }),
    getJob: jest.fn(async (id: string) => {
      if (behaviour.unreachable) throw new Error('Connection is closed.');
      const state = entries.get(id);
      return state
        ? {
            getState: async () => entries.get(id),
            remove: async () => void entries.delete(id),
          }
        : null;
    }),
  };
  return { queue, entries, behaviour, adds };
}

function build() {
  const store = new CrawlRunStore();
  const { queue, entries, behaviour, adds } = queueDouble();
  const targets = {
    getByIdOrThrow: jest.fn(async (id: number) => ({
      id,
      siteKey: 'agency-site',
    })),
    setStatus: jest.fn(async () => undefined),
  };
  const service = new CrawlJobService(
    store.repository(CrawlJobEntity) as never,
    queue as never,
    targets as never,
    { blockReason: async () => null } as never,
  );
  return { store, service, queue, entries, behaviour, adds, targets };
}

const at = (ms: number) => new Date(Date.UTC(2026, 10, 9, 3, 0, 0) + ms);

describe('crawl run claim', () => {
  it('gives two concurrent callers for one target the same run', async () => {
    const { service, store, adds } = build();

    const [a, b] = await Promise.all([
      service.enqueue(7, {}),
      service.enqueue(7, {}),
    ]);

    expect(a.id).toBe(b.id);
    expect(store.jobs).toHaveLength(1);
    expect(adds).toEqual([
      { jobId: crawlQueueJobId(a.id), payload: { jobId: a.id } },
    ]);
    expect(store.job(a.id).status).toBe(CrawlJobStatus.QUEUED);
  });

  it('keeps different targets independently runnable', async () => {
    const { service, store } = build();

    const [a, b] = await Promise.all([
      service.enqueue(7, {}),
      service.enqueue(8, {}),
    ]);

    expect(a.id).not.toBe(b.id);
    expect(store.jobs.map((job) => job.status)).toEqual([
      CrawlJobStatus.QUEUED,
      CrawlJobStatus.QUEUED,
    ]);
  });

  it('returns the in-flight run to a repeated run-now, even while running', async () => {
    const { service } = build();
    const first = await service.enqueue(7, {});
    await service.start(first.id);

    const again = await service.enqueue(7, {});

    expect(again.id).toBe(first.id);
    expect(again.status).toBe(CrawlJobStatus.RUNNING);
  });

  it('never claims a completed occurrence a second time', async () => {
    const { service, store } = build();
    const occurrence = { scheduleId: 3, scheduledFor: at(0) };
    const run = await service.enqueue(7, {}, occurrence);
    store.job(run.id).status = CrawlJobStatus.COMPLETED;

    const late = await service.enqueue(7, {}, { ...occurrence });

    expect(late.id).toBe(run.id);
    expect(late.status).toBe(CrawlJobStatus.COMPLETED);
    expect(store.jobs).toHaveLength(1);
  });

  it('starts a new run once the previous one is over', async () => {
    const { service, store } = build();
    const first = await service.enqueue(7, {});
    store.job(first.id).status = CrawlJobStatus.FAILED;

    const next = await service.enqueue(7, {});

    expect(next.id).not.toBe(first.id);
  });
});

describe('crawl dispatch', () => {
  it('is not downgraded by an acknowledgement that arrives after the worker started', async () => {
    const { service, store, queue } = build();
    // The worker picks the job up while `add` is still in flight.
    queue.add.mockImplementationOnce(async (payload: any) => {
      await service.start(payload.jobId);
      return { id: 'x' };
    });

    const run = await service.enqueue(7, {});

    expect(store.job(run.id).status).toBe(CrawlJobStatus.RUNNING);
  });

  it('leaves a run whose add was stored but never acknowledged to the queue it is in', async () => {
    const { service, store, behaviour, adds } = build();
    behaviour.loseAck = true;

    const run = await service.enqueue(7, {});
    expect(store.job(run.id).status).toBe(CrawlJobStatus.PENDING);

    const result = await service.reconcileDispatch(at(10 * 60_000));

    expect(result.redispatched).toEqual([]);
    expect(adds).toHaveLength(1);
    expect(store.job(run.id).dispatchAttempts).toBe(1);
  });

  it('retries a refused add with the same id, spaced, and gives up after three attempts', async () => {
    const { service, store, behaviour, adds } = build();
    behaviour.rejectAdds = 3;
    const t0 = new Date();

    const run = await service.enqueue(7, {});
    const claim = store.job(run.id);
    expect(claim).toMatchObject({
      status: CrawlJobStatus.PENDING,
      dispatchAttempts: 1,
    });

    // Too soon: the second attempt waits a full interval.
    const soon = new Date(t0.getTime() + CRAWL_DISPATCH_RETRY_MS - 1_000);
    expect((await service.reconcileDispatch(soon)).redispatched).toEqual([]);

    const second = new Date(t0.getTime() + CRAWL_DISPATCH_RETRY_MS + 1_000);
    await service.reconcileDispatch(second);
    const third = new Date(second.getTime() + CRAWL_DISPATCH_RETRY_MS);
    await service.reconcileDispatch(third);
    expect(claim.dispatchAttempts).toBe(3);
    expect(claim.status).toBe(CrawlJobStatus.PENDING);

    const fourth = new Date(third.getTime() + CRAWL_DISPATCH_RETRY_MS);
    const final = await service.reconcileDispatch(fourth);

    expect(final.exhausted).toEqual([run.id]);
    expect(claim).toMatchObject({
      status: CrawlJobStatus.FAILED,
      failureReason: CrawlJobFailureReason.DISPATCH_FAILED,
      dispatchAttempts: 3,
    });
    expect(adds).toEqual([]);
    // The claim is released: the target can be run again.
    const next = await service.enqueue(7, {});
    expect(next.id).not.toBe(run.id);
  });

  it('re-adds a run the queue lost, under the same stable id', async () => {
    const { service, store, entries, adds } = build();
    const run = await service.enqueue(7, {});
    entries.clear(); // e.g. Redis restarted without persistence

    const later = new Date(Date.now() + CRAWL_DISPATCH_RETRY_MS + 1_000);
    const result = await service.reconcileDispatch(later);

    expect(result.redispatched).toEqual([run.id]);
    expect(adds.map((add) => add.jobId)).toEqual([
      crawlQueueJobId(run.id),
      crawlQueueJobId(run.id),
    ]);
    expect(store.job(run.id).dispatchAttempts).toBe(2);
  });

  it('decides nothing while the queue cannot be inspected', async () => {
    const { service, store, entries, behaviour } = build();
    const run = await service.enqueue(7, {});
    entries.clear();
    behaviour.unreachable = true;

    const result = await service.reconcileDispatch(
      new Date(Date.now() + 10 * CRAWL_DISPATCH_RETRY_MS),
    );

    expect(result).toEqual({
      uncertain: true,
      redispatched: [],
      exhausted: [],
    });
    expect(store.job(run.id)).toMatchObject({
      status: CrawlJobStatus.QUEUED,
      dispatchAttempts: 1,
    });
  });
});

describe('crawl run ownership', () => {
  async function running() {
    const ctx = build();
    const run = await ctx.service.enqueue(7, {});
    const startedAt = at(0);
    const { token } = (await ctx.service.start(run.id, startedAt))!;
    return { ...ctx, id: run.id, token, startedAt };
  }

  it('lets exactly one delivery start a run', async () => {
    const { service, id } = await running();

    expect(await service.start(id)).toBeNull();
  });

  it('renews every 30 seconds while the lease is live', async () => {
    const { service, store, id, token } = await running();

    for (let tick = 1; tick <= 6; tick++) {
      expect(
        await service.renew(id, token, at(tick * CRAWL_LEASE_RENEW_MS)),
      ).toBe(true);
    }
    expect(store.job(id).leaseExpiresAt).toEqual(
      at(6 * CRAWL_LEASE_RENEW_MS + CRAWL_LEASE_MS),
    );
  });

  it('refuses to revive a lapsed lease', async () => {
    const { service, id, token } = await running();

    expect(await service.renew(id, token, at(CRAWL_LEASE_MS + 1))).toBe(false);
  });

  it('refuses renewal past the deadline however faithfully it renewed', async () => {
    const { service, id, token } = await running();
    let now = 0;
    while (now + CRAWL_LEASE_RENEW_MS < CRAWL_RUN_DEADLINE_MS) {
      now += CRAWL_LEASE_RENEW_MS;
      expect(await service.renew(id, token, at(now))).toBe(true);
    }

    expect(await service.renew(id, token, at(CRAWL_RUN_DEADLINE_MS))).toBe(
      false,
    );
  });

  it('reaps a lapsed lease as interrupted, and fences the old worker', async () => {
    const { service, store, id, token } = await running();

    const reaped = await service.reapAbandoned(at(CRAWL_LEASE_MS + 1));

    expect(reaped).toEqual([
      { jobId: id, targetId: 7, reason: CrawlJobFailureReason.INTERRUPTED },
    ]);
    expect(store.job(id)).toMatchObject({
      status: CrawlJobStatus.FAILED,
      failureReason: CrawlJobFailureReason.INTERRUPTED,
      leaseToken: undefined,
    });
    await store.em.transactional(async (tx) => {
      expect(await service.lockOwned(tx, id, token, at(0))).toBeNull();
    });
    expect(
      await service.failOwned(id, token, {
        reason: CrawlJobFailureReason.ERROR,
        error: 'late',
      }),
    ).toBe(false);
  });

  it('reaps a run past its deadline as timed out', async () => {
    const { service, store, id, token } = await running();
    await service.renew(id, token, at(CRAWL_RUN_DEADLINE_MS - 10_000));

    await service.reapAbandoned(at(CRAWL_RUN_DEADLINE_MS));

    expect(store.job(id).failureReason).toBe(CrawlJobFailureReason.TIMED_OUT);
  });

  it('leaves a live lease alone even when the queue is unreachable', async () => {
    const { service, store, id, behaviour } = await running();
    behaviour.unreachable = true;

    const reaped = await service.reapAbandoned(at(CRAWL_LEASE_MS - 1));
    await service.reconcileDispatch(at(CRAWL_LEASE_MS - 1));

    expect(reaped).toEqual([]);
    expect(store.job(id).status).toBe(CrawlJobStatus.RUNNING);
  });

  it('skips a run whose worker holds the commit lock', async () => {
    const { service, store, id, token } = await running();

    await store.em.transactional(async (tx) => {
      expect(await service.lockOwned(tx, id, token, at(1))).not.toBeNull();
      // The lease lapses while the commit is in progress.
      expect(await service.reapAbandoned(at(CRAWL_LEASE_MS + 1))).toEqual([]);
    });
    expect(store.job(id).status).toBe(CrawlJobStatus.RUNNING);
  });

  it('records a run from before ownership as of unknown outcome', async () => {
    const { service, store } = build();
    const legacy = store.seedJob({
      target: { id: 9 },
      status: CrawlJobStatus.RUNNING,
    });

    await service.reapAbandoned(at(0));

    expect(store.job(legacy.id).failureReason).toBe(
      CrawlJobFailureReason.LEGACY_UNKNOWN,
    );
  });
});

describe('crawl run cancel', () => {
  it('keeps a canceled queued run from ever starting', async () => {
    const { service, entries } = build();
    const run = await service.enqueue(7, {});

    await service.cancel(run.id);

    expect(await service.start(run.id)).toBeNull();
    expect(entries.size).toBe(0);
  });

  it('fences a canceled running run against its commit', async () => {
    const { service, store, targets } = build();
    const run = await service.enqueue(7, {});
    const { token } = (await service.start(run.id))!;

    const canceled = await service.cancel(run.id);

    expect(canceled.status).toBe(CrawlJobStatus.CANCELED);
    expect(await service.renew(run.id, token)).toBe(false);
    await store.em.transactional(async (tx) => {
      expect(await service.lockOwned(tx, run.id, token)).toBeNull();
    });
    expect(targets.setStatus).toHaveBeenCalledWith(7, 'ready');
  });

  it('refuses to cancel what already finished', async () => {
    const { service, store } = build();
    const run = await service.enqueue(7, {});
    store.job(run.id).status = CrawlJobStatus.COMPLETED;

    await expect(service.cancel(run.id)).rejects.toThrow(
      'Job already finished',
    );
  });
});
