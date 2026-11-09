import {
  CRAWL_LEASE_MS,
  CRAWL_LEASE_RENEW_MS,
  CRAWL_RUN_DEADLINE_MS,
  CrawlJobFailureReason,
  CrawlJobStatus,
  CrawlTargetStatus,
} from '../crawler.constants';
import { CrawlContext } from '../providers/crawler-provider.interface';
import { CrawlSinkContext } from '../sink/crawl-sink.interface';
import { CrawlRunStore } from '../testing/crawl-run-store';
import { CrawlJobEntity } from './crawl-job.entity';
import { CrawlJobProcessor } from './crawl-job.processor';
import { CrawlJobService } from './crawl-job.service';

/**
 * The worker across the boundaries the brief names: a second delivery after
 * the sink committed, a delivery for a run already running, a run canceled,
 * reaped or past its deadline mid-crawl, and a sink that throws. The sink is a
 * recorder, so "nothing was written" is asserted, not assumed.
 */
function build() {
  const store = new CrawlRunStore();
  const targets = {
    getByIdOrThrow: async (id: number) => ({ id, siteKey: 'agency-site' }),
    setStatus: jest.fn(async () => undefined),
    markCrawled: jest.fn(async () => undefined),
  };
  const queue = {
    add: async () => ({}),
    getJob: async () => null,
  };
  const jobs = new CrawlJobService(
    store.repository(CrawlJobEntity) as never,
    queue as never,
    targets as never,
    { blockReason: async () => null } as never,
  );

  const events: string[] = [];
  let crawl: (ctx: CrawlContext) => Promise<unknown[]> = async () => [
    { externalId: 'a' },
  ];
  const consumed: CrawlSinkContext[] = [];
  let consume = async (_items: unknown[], ctx: CrawlSinkContext) => {
    events.push(`consume locked=${store.locked.has(ctx.job.id)}`);
    ctx.afterCommit?.(async () => {
      events.push(`after-commit status=${store.job(ctx.job.id).status}`);
    });
    return { created: 1, updated: 0, skipped: 0 };
  };

  const processor = new CrawlJobProcessor(
    store.orm,
    jobs,
    targets as never,
    {
      getOrCreate: async () => ({ sessionData: undefined }),
      saveSession: async () => undefined,
    } as never,
    {
      get: () => ({ crawl: (ctx: CrawlContext) => crawl(ctx) }),
    } as never,
    {
      get: () => ({
        consume: (items: unknown[], ctx: CrawlSinkContext) => {
          consumed.push(ctx);
          return consume(items, ctx);
        },
      }),
    } as never,
    { blockReason: async () => null } as never,
    {} as never,
    {
      // A deadline that names its anchor, so a test can see which one was used.
      deadlineFor: async (_targetId: number, anchor: Date) =>
        new Date(anchor.getTime() + 12 * 3_600_000),
    } as never,
  );

  store.targets.push({ id: 7 } as never);

  async function queued(targetId = 7) {
    const job = await jobs.enqueue(targetId, {});
    // `findOne` in the worker populates the target; the store keeps a ref.
    store.job(job.id).target = {
      id: targetId,
      siteKey: 'agency-site',
      baseUrl: 'https://agency.example',
    } as never;
    return job.id;
  }
  const deliver = (jobId: number) =>
    processor.handle({ data: { jobId } } as never);

  return {
    store,
    jobs,
    targets,
    events,
    consumed,
    queued,
    deliver,
    setCrawl: (fn: typeof crawl) => (crawl = fn),
    setConsume: (fn: typeof consume) => (consume = fn),
  };
}

/** A crawl the test finishes when it chooses, exposing the context it got. */
function heldCrawl() {
  let release!: (items: unknown[]) => void;
  let ctx!: CrawlContext;
  let crawlStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    crawlStarted = resolve;
  });
  const crawl = (given: CrawlContext) => {
    ctx = given;
    crawlStarted();
    return new Promise<unknown[]>((resolve) => (release = resolve));
  };
  return {
    crawl,
    started,
    release: (items: unknown[] = [{ externalId: 'a' }]) => release(items),
    get signal() {
      return ctx.signal!;
    },
  };
}

describe('CrawlJobProcessor', () => {
  afterEach(() => jest.useRealTimers());

  it('commits the sink and the completion together, then runs post-commit work', async () => {
    const { store, events, queued, deliver, targets } = build();
    const id = await queued();

    await deliver(id);

    expect(events).toEqual([
      'consume locked=true',
      'after-commit status=completed',
    ]);
    expect(store.job(id)).toMatchObject({
      status: CrawlJobStatus.COMPLETED,
      stats: { found: 1, created: 1 },
      leaseToken: undefined,
    });
    expect(store.locked.size).toBe(0);
    expect(targets.setStatus).toHaveBeenLastCalledWith(
      7,
      CrawlTargetStatus.READY,
    );
  });

  it('freezes coverage evidence and observation deadlines inside the commit', async () => {
    const { store, consumed, queued, deliver, setCrawl } = build();
    setCrawl(async (ctx) => {
      ctx.reportHealth?.({
        pages: { fetched: 3, failed: 0 },
        itemsFound: 1,
        traversal: { complete: true, reasons: [] },
        failures: [],
      });
      return [{ externalId: 'a' }];
    });
    const id = await queued();

    await deliver(id);

    const startedAt = store.job(id).startedAt!;
    const { observedAt, freshUntil } = consumed[0];
    expect(freshUntil).toEqual(
      new Date(observedAt!.getTime() + 12 * 3_600_000),
    );
    expect(store.targets[0]).toMatchObject({
      coverageVerifiedAt: startedAt,
      coverageDueAt: new Date(startedAt.getTime() + 12 * 3_600_000),
    });
  });

  it('leaves source coverage alone after a partial traversal', async () => {
    const { store, consumed, queued, deliver, setCrawl } = build();
    setCrawl(async (ctx) => {
      ctx.reportHealth?.({
        pages: { fetched: 3, failed: 1 },
        itemsFound: 1,
        traversal: { complete: false, reasons: [] },
        failures: [],
      });
      return [{ externalId: 'a' }];
    });
    const id = await queued();

    await deliver(id);

    // The tours it did see are still observed now; the source is not covered.
    expect(consumed[0].freshUntil).toBeDefined();
    expect(store.targets[0].coverageVerifiedAt).toBeUndefined();
    expect(store.job(id).status).toBe(CrawlJobStatus.COMPLETED);
  });

  it('does nothing when the same job is delivered again after its commit', async () => {
    const { consumed, queued, deliver } = build();
    const id = await queued();
    await deliver(id);

    // The process died after committing and before Bull heard back.
    await deliver(id);

    expect(consumed).toHaveLength(1);
  });

  it('leaves a run another delivery is executing to that delivery', async () => {
    const { jobs, consumed, queued, deliver, setCrawl } = build();
    const crawl = jest.fn(async () => []);
    setCrawl(crawl);
    const id = await queued();
    await jobs.start(id);

    await deliver(id);

    expect(crawl).not.toHaveBeenCalled();
    expect(consumed).toHaveLength(0);
  });

  it('stops page work and writes nothing once a running run is canceled', async () => {
    jest.useFakeTimers();
    const { store, jobs, consumed, queued, deliver, setCrawl } = build();
    const held = heldCrawl();
    setCrawl(held.crawl);
    const id = await queued();

    const run = deliver(id);
    await held.started;
    await jobs.cancel(id);
    await jest.advanceTimersByTimeAsync(CRAWL_LEASE_RENEW_MS);

    expect(held.signal.aborted).toBe(true);
    held.release();
    await run;
    expect(consumed).toHaveLength(0);
    expect(store.job(id).status).toBe(CrawlJobStatus.CANCELED);
  });

  it('cannot commit after being reaped while it was still crawling', async () => {
    jest.useFakeTimers();
    const { store, jobs, consumed, queued, deliver, setCrawl } = build();
    const held = heldCrawl();
    setCrawl(held.crawl);
    const id = await queued();

    const run = deliver(id);
    await held.started;
    // The worker stalls past its lease; the reconciler on another process
    // finalizes the run before the worker's next renewal.
    await jobs.reapAbandoned(new Date(Date.now() + CRAWL_LEASE_MS + 1));
    held.release();
    await run;

    expect(consumed).toHaveLength(0);
    expect(store.job(id)).toMatchObject({
      status: CrawlJobStatus.FAILED,
      failureReason: CrawlJobFailureReason.INTERRUPTED,
    });
  });

  it('times out a hung crawl at its deadline and records why', async () => {
    jest.useFakeTimers();
    const { store, consumed, queued, deliver, setCrawl, targets } = build();
    const held = heldCrawl();
    setCrawl(held.crawl);
    const id = await queued();

    const run = deliver(id);
    await held.started;
    await jest.advanceTimersByTimeAsync(CRAWL_RUN_DEADLINE_MS);

    expect(held.signal.aborted).toBe(true);
    // A provider that ignores the signal still returns nothing to the sink.
    held.release();
    await run;
    expect(consumed).toHaveLength(0);
    expect(store.job(id)).toMatchObject({
      status: CrawlJobStatus.FAILED,
      failureReason: CrawlJobFailureReason.TIMED_OUT,
      leaseToken: undefined,
    });
    expect(targets.setStatus).toHaveBeenLastCalledWith(
      7,
      CrawlTargetStatus.ERROR,
      expect.stringContaining('deadline'),
    );
  });

  it('records a failing sink as an error, never as a completed crawl', async () => {
    const { store, events, queued, deliver, setConsume } = build();
    setConsume(async () => {
      throw new Error('connection lost');
    });
    const id = await queued();

    await deliver(id);

    expect(store.job(id)).toMatchObject({
      status: CrawlJobStatus.FAILED,
      failureReason: CrawlJobFailureReason.ERROR,
      error: 'connection lost',
    });
    expect(events).toEqual([]);
  });
});
