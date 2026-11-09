import {
  CrawlCoverageService,
  freshnessDeadline,
} from './crawl-coverage.service';

/**
 * Deadlines are the second real expected occurrence after the evidence, read
 * with the schedule in effect then. Expected instants are worked out by hand
 * from the cron, zone and calendar, not from the code under test.
 */
describe('freshnessDeadline', () => {
  const schedule = (cron: string, timezone = 'UTC', enabled = true) => ({
    cron,
    timezone,
    enabled,
  });

  it('is the second occurrence after the evidence, not a fixed interval', () => {
    // Weekdays at 09:00 and 17:00 Tehran (+03:30). Evidence Thursday 17:30:
    // next Friday 09:00 (05:30Z), then Friday 17:00 (13:30Z).
    expect(
      freshnessDeadline(
        schedule('0 9,17 * * 1-5', 'Asia/Tehran'),
        new Date('2026-11-12T14:00:00Z'),
      )?.toISOString(),
    ).toBe('2026-11-13T13:30:00.000Z');
    // Evidence Friday 18:00: the weekend has no occurrence; Monday 09:00 and
    // Monday 17:00 are the two expected refreshes.
    expect(
      freshnessDeadline(
        schedule('0 9,17 * * 1-5', 'Asia/Tehran'),
        new Date('2026-11-13T14:30:00Z'),
      )?.toISOString(),
    ).toBe('2026-11-16T13:30:00.000Z');
  });

  it('follows the instants the scheduler actually fires across a DST change', () => {
    // 02:30 Berlin daily. On 29 March 2026 clocks jump 02:00 → 03:00, so that
    // day fires at 03:00 CEST (01:00Z); 30 March is 02:30 CEST (00:30Z).
    expect(
      freshnessDeadline(
        schedule('30 2 * * *', 'Europe/Berlin'),
        new Date('2026-03-28T12:00:00Z'),
      )?.toISOString(),
    ).toBe('2026-03-30T00:30:00.000Z');
  });

  it('counts an occurrence exactly at the anchor as already past', () => {
    expect(
      freshnessDeadline(
        schedule('0 */6 * * *'),
        new Date('2026-11-09T06:00:00Z'),
      )?.toISOString(),
    ).toBe('2026-11-09T18:00:00.000Z');
  });

  it('has no deadline without an enabled schedule', () => {
    expect(freshnessDeadline(null, new Date())).toBeUndefined();
    expect(
      freshnessDeadline(schedule('0 * * * *', 'UTC', false), new Date()),
    ).toBeUndefined();
  });
});

describe('CrawlCoverageService.enroll', () => {
  const now = new Date('2026-11-09T12:00:00Z');

  function build(
    targets: Record<string, any>[],
    schedules: Record<string, any>[],
    evidence: Map<number, Date> = new Map(),
  ) {
    const nativeUpdate = jest.fn(
      async (_entity: unknown, where: any, data: any) => {
        const target = targets.find((t) => t.id === where.id);
        if (!target || target.coverageDueAt) return 0;
        Object.assign(target, data);
        return 1;
      },
    );
    const service = new CrawlCoverageService(
      {
        find: async (where: any) =>
          targets.filter(
            (t) => where.id.$in.includes(t.id) && t.coverageDueAt == null,
          ),
        getEntityManager: () => ({ nativeUpdate }),
      } as never,
      {
        findAll: async () => [
          schedules.filter((s) => s.enabled),
          schedules.length,
        ],
      } as never,
      { latestCompleteCoverage: async () => evidence } as never,
    );
    return { service, nativeUpdate };
  }

  const hourly = (targetId: number, enabled = true) => ({
    target: { id: targetId },
    cron: '0 * * * *',
    timezone: 'UTC',
    enabled,
  });

  it('anchors on the stored complete coverage, without inventing a read', async () => {
    const target: Record<string, any> = { id: 1 };
    const { service } = build(
      [target],
      [hourly(1)],
      new Map([[1, new Date('2026-11-01T10:20:00Z')]]),
    );

    await service.enroll(now);

    expect(target).toMatchObject({
      coverageVerifiedAt: new Date('2026-11-01T10:20:00Z'),
      coverageDueAt: new Date('2026-11-01T12:00:00Z'),
    });
    expect(target.coverageEnrolledAt).toBeUndefined();
  });

  it('counts a never-verified source from its enrollment, labelled as such', async () => {
    const target: Record<string, any> = { id: 1 };
    const { service } = build([target], [hourly(1)]);

    await service.enroll(now);

    expect(target.coverageVerifiedAt).toBeUndefined();
    expect(target).toMatchObject({
      coverageEnrolledAt: now,
      coverageDueAt: new Date('2026-11-09T14:00:00Z'),
    });
  });

  it('never moves a frozen deadline, whatever the schedule now says', async () => {
    const frozen = new Date('2026-11-02T00:00:00Z');
    const target: Record<string, any> = { id: 1, coverageDueAt: frozen };
    const { service, nativeUpdate } = build([target], [hourly(1)]);

    await service.enroll(now);
    await service.enroll(new Date('2026-12-01T00:00:00Z'));

    expect(target.coverageDueAt).toBe(frozen);
    expect(nativeUpdate).not.toHaveBeenCalled();
  });

  it('leaves a paused or unscheduled source unknown', async () => {
    const paused: Record<string, any> = { id: 1 };
    const unscheduled: Record<string, any> = { id: 2 };
    const { service } = build([paused, unscheduled], [hourly(1, false)]);

    await service.enroll(now);

    expect(paused.coverageDueAt).toBeUndefined();
    expect(unscheduled.coverageDueAt).toBeUndefined();
  });
});
