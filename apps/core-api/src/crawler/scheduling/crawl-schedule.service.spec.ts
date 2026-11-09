import { CronJob } from 'cron';
import { CrawlRunStore } from '../testing/crawl-run-store';
import { latestOccurrence } from './crawl-schedule.occurrence';
import { CrawlScheduleEntity } from './crawl-schedule.entity';
import { CrawlScheduleService } from './crawl-schedule.service';

describe('latestOccurrence', () => {
  it.each([
    // 0 */6 in Tehran (+03:30) fires at 20:30, 02:30, 08:30, 14:30 UTC.
    [
      '0 */6 * * *',
      'Asia/Tehran',
      '2026-11-09T05:00:00Z',
      '2026-11-09T02:30:00.000Z',
    ],
    [
      '0 */6 * * *',
      'Asia/Tehran',
      '2026-11-09T02:30:00Z',
      '2026-11-09T02:30:00.000Z',
    ],
    ['0 3 * * *', 'UTC', '2026-11-09T02:59:59Z', '2026-11-08T03:00:00.000Z'],
    // Sparse crons reach the wider windows.
    ['0 3 1 * *', 'UTC', '2026-11-20T00:00:00Z', '2026-11-01T03:00:00.000Z'],
    ['0 0 1 1 *', 'UTC', '2026-11-09T00:00:00Z', '2026-01-01T00:00:00.000Z'],
    // Dense: a six-field cron with seconds.
    [
      '*/10 * * * * *',
      'UTC',
      '2026-11-09T00:00:17.500Z',
      '2026-11-09T00:00:10.000Z',
    ],
  ])('%s in %s at %s was last due %s', (cron, timezone, now, expected) => {
    expect(latestOccurrence(cron, timezone, new Date(now))?.toISOString()).toBe(
      expected,
    );
  });
});

/**
 * The occurrence claim: what many processes, repeated ticks, a restart after
 * downtime and an edited schedule each turn into. The job service is a spy —
 * what matters here is which occurrences reach it, and how often.
 */
describe('CrawlScheduleService occurrence claim', () => {
  const crons: CronJob[] = [];
  afterEach(() => crons.splice(0).forEach((job) => job.stop()));

  function build(schedule: Partial<CrawlScheduleEntity>) {
    const store = new CrawlRunStore();
    const row = store.seedSchedule({
      target: { id: 7 } as never,
      enabled: true,
      cron: '0 * * * *',
      timezone: 'UTC',
      revision: 1,
      ...schedule,
    });
    const jobs = {
      enqueue: jest.fn(async () => ({
        id: 500 + jobs.enqueue.mock.calls.length,
      })),
      cancelUnstartedForSchedule: jest.fn(async () => 0),
    };
    const registered = new Map<string, CronJob>();
    const scheduler = {
      getCronJobs: () => registered,
      addCronJob: (name: string, job: CronJob) => {
        registered.set(name, job);
        crons.push(job);
      },
      deleteCronJob: (name: string) => {
        registered.get(name)?.stop();
        registered.delete(name);
      },
    };
    const service = new CrawlScheduleService(
      store.repository(CrawlScheduleEntity) as never,
      store.orm,
      scheduler as never,
      jobs as never,
      { getByIdOrThrow: async (id: number) => ({ id }) } as never,
    );
    return { service, row, jobs };
  }

  const now = new Date('2026-11-09T05:00:20Z');
  const due = new Date('2026-11-09T05:00:00Z');

  it('gives one occurrence to one of many concurrent ticks', async () => {
    const { service, row, jobs } = build({
      lastOccurrenceAt: new Date('2026-11-09T04:00:00Z'),
    });

    await Promise.all([
      service.runScheduled(row.id, 1, now),
      service.runScheduled(row.id, 1, now),
      service.runScheduled(row.id, 1, now),
    ]);

    expect(jobs.enqueue).toHaveBeenCalledTimes(1);
    expect(jobs.enqueue).toHaveBeenCalledWith(
      7,
      { params: undefined },
      { scheduleId: row.id, scheduledFor: due },
    );
    expect(row.lastOccurrenceAt).toEqual(due);
  });

  it('does nothing on a repeated tick for an occurrence already claimed', async () => {
    const { service, row, jobs } = build({ lastOccurrenceAt: due });

    await service.runScheduled(row.id, 1, new Date('2026-11-09T05:30:00Z'));

    expect(jobs.enqueue).not.toHaveBeenCalled();
  });

  it('admits only the newest occurrence missed during downtime', async () => {
    const { service, row, jobs } = build({
      // Down since 00:00; five hourly occurrences passed unclaimed.
      lastOccurrenceAt: new Date('2026-11-09T00:00:00Z'),
    });

    jest.useFakeTimers({ now });
    try {
      await service.onApplicationBootstrap();
    } finally {
      jest.useRealTimers();
    }

    expect(jobs.enqueue).toHaveBeenCalledTimes(1);
    expect(jobs.enqueue.mock.calls[0]).toEqual([
      7,
      { params: undefined },
      { scheduleId: row.id, scheduledFor: due },
    ]);
  });

  it('lets a cron from an older revision claim nothing', async () => {
    const { service, row, jobs } = build({
      revision: 2,
      lastOccurrenceAt: new Date('2026-11-09T04:00:00Z'),
    });

    await service.runScheduled(row.id, 1, now);

    expect(jobs.enqueue).not.toHaveBeenCalled();
  });

  it('pausing invalidates the old revision and its unstarted runs', async () => {
    const { service, row, jobs } = build({
      lastOccurrenceAt: new Date('2026-11-09T04:00:00Z'),
    });

    await service.setEnabled(7, false);

    expect(row.revision).toBe(2);
    expect(jobs.cancelUnstartedForSchedule).toHaveBeenCalledWith(row.id);
    await service.runScheduled(row.id, 1, now);
    expect(jobs.enqueue).not.toHaveBeenCalled();
  });

  it('owes nothing from before a resume', async () => {
    const { service, row, jobs } = build({
      enabled: false,
      lastOccurrenceAt: new Date('2026-11-01T00:00:00Z'),
    });

    await service.setEnabled(7, true);
    await service.runScheduled(row.id, row.revision);

    // The occurrence that was due before the resume is not run on resume.
    expect(jobs.enqueue).not.toHaveBeenCalled();
  });
});
