import { UniqueConstraintViolationException } from '@mikro-orm/core';
import { NotificationEvent } from 'src/notification/notification.constants';
import { AgencyChannelType } from './agency.constants';
import { AgencyCrawlFreshnessService } from './agency.crawl-freshness.service';
import {
  AgencyCrawlSummaryRow,
  bucketOf,
  compareSummaryRows,
  countHealth,
  coverageOf,
} from './dtos/agency-crawl-monitor.dto';
import { matchesHealthFilter } from './dtos/agency-crawl-monitor.query.dto';

const now = new Date('2026-11-09T12:00:00Z');

describe('source coverage in the monitor', () => {
  it.each([
    ['before', '2026-11-09T12:00:01Z', 'current'],
    ['at', '2026-11-09T12:00:00Z', 'overdue'],
    ['after', '2026-11-08T00:00:00Z', 'overdue'],
  ])('is overdue from the frozen deadline on (%s)', (_label, due, state) => {
    expect(
      coverageOf(
        { coverageDueAt: new Date(due), coverageVerifiedAt: undefined },
        now,
      ).state,
    ).toBe(state);
  });

  it('keeps never verified apart from verified, and unknown apart from fresh', () => {
    expect(coverageOf({}, now)).toEqual({ state: 'unknown' });
    expect(
      coverageOf({ coverageDueAt: new Date('2026-11-10T00:00:00Z') }, now),
    ).toEqual({ state: 'current', dueAt: '2026-11-10T00:00:00.000Z' });
  });

  function row(
    name: string,
    health: AgencyCrawlSummaryRow['health'],
    coverage: AgencyCrawlSummaryRow['coverage']['state'],
  ): AgencyCrawlSummaryRow {
    return {
      agencyId: name.length,
      agencyName: name,
      health,
      coverage: { state: coverage },
      lastSuccessAt: '2026-11-01T00:00:00.000Z',
    } as AgencyCrawlSummaryRow;
  }

  it('puts an overdue source with a clean last run under Needs attention', () => {
    const rows = [
      row('fresh', 'healthy', 'current'),
      row('old', 'healthy', 'overdue'),
      row('busy-old', 'running', 'overdue'),
      row('never', 'never_run', 'overdue'),
      row('busy', 'running', 'current'),
    ];

    // The verdict is untouched; only where the row is counted changes.
    expect(rows[1].health).toBe('healthy');
    expect(rows.map(bucketOf)).toEqual([
      'healthy',
      'attention',
      'attention',
      'attention',
      'running',
    ]);
    expect(countHealth(rows)).toEqual({
      needsAttention: 3,
      running: 1,
      healthy: 1,
      neverRun: 0,
    });
    expect(
      rows
        .filter((r) => matchesHealthFilter(r, 'attention'))
        .map((r) => r.agencyName),
    ).toEqual(['old', 'busy-old', 'never']);
    expect(rows.filter((r) => matchesHealthFilter(r, 'healthy'))).toHaveLength(
      1,
    );
    expect([...rows].sort(compareSummaryRows)[0].agencyName).not.toBe('fresh');
  });
});

/**
 * The alert path: one in-app event per platform admin and overdue episode,
 * however many evaluators run, and nothing for paused sources or agencies.
 */
describe('AgencyCrawlFreshnessService', () => {
  function build({
    dueAt = new Date('2026-11-09T06:00:00Z'),
    enabled = true,
  } = {}) {
    const target = { id: 9, coverageDueAt: dueAt };
    const channel = {
      id: 5,
      type: AgencyChannelType.WEBSITE,
      agency: { id: 3, name: 'Asman Pars' },
      crawlTarget: target,
    };
    const claims = new Set<string>();
    const alerts = {
      getEntityManager: () => ({
        fork: () => ({
          create: (_entity: unknown, data: any) => data,
          persistAndFlush: async (data: any) => {
            // Yield first, as a database round trip would, so concurrent
            // evaluators genuinely interleave.
            await new Promise((resolve) => setImmediate(resolve));
            const key = `${data.target}:${data.dueAt.toISOString()}:${
              data.recipient
            }`;
            if (claims.has(key)) {
              throw new UniqueConstraintViolationException(new Error('dup'));
            }
            claims.add(key);
          },
        }),
      }),
    };
    const notifyUser = jest.fn(async () => undefined);
    const service = new AgencyCrawlFreshnessService(
      {} as never,
      { find: async () => [channel] } as never,
      {} as never,
      alerts as never,
      {} as never,
      {
        listByTargets: async () =>
          new Map([[9, { enabled, cron: '0 * * * *', timezone: 'UTC' }]]),
      } as never,
      { getAdminUsers: async () => [{ id: 1 }, { id: 2 }] } as never,
      { notifyUser } as never,
    );
    return { service, target, notifyUser };
  }

  it('alerts each admin once per episode across concurrent evaluators', async () => {
    const { service, notifyUser } = build();

    await Promise.all([
      service.alertOverdue(now),
      service.alertOverdue(now),
      service.alertOverdue(now),
    ]);
    await service.alertOverdue(new Date('2026-11-09T13:00:00Z'));

    expect(notifyUser).toHaveBeenCalledTimes(2);
    expect(
      notifyUser.mock.calls.map((call: any[]) => call[0].id).sort(),
    ).toEqual([1, 2]);
    expect(notifyUser).toHaveBeenCalledWith(
      { id: 1 },
      NotificationEvent.CRAWL_SOURCE_OVERDUE,
      expect.objectContaining({
        link: '/dashboard/crawler/agencies/3',
        metadata: {
          agencyId: 3,
          agencyName: 'Asman Pars',
          dueAt: '2026-11-09T06:00:00.000Z',
        },
      }),
    );
    // No escalation off-platform: the event carries no SMS.
    expect((notifyUser.mock.calls[0] as any[])[2]).not.toHaveProperty(
      'escalate',
    );
  });

  it('alerts again only for a new episode after a complete refresh', async () => {
    const { service, target, notifyUser } = build();
    await service.alertOverdue(now);

    // A complete refresh froze a new deadline, which later passed too.
    target.coverageDueAt = new Date('2026-11-10T06:00:00Z');
    await service.alertOverdue(new Date('2026-11-10T07:00:00Z'));

    expect(notifyUser).toHaveBeenCalledTimes(4);
  });

  it('stays silent while a source is current or its schedule paused', async () => {
    const current = build({ dueAt: new Date('2026-11-09T18:00:00Z') });
    const paused = build({ enabled: false });

    await current.service.alertOverdue(now);
    await paused.service.alertOverdue(now);

    expect(current.notifyUser).not.toHaveBeenCalled();
    expect(paused.notifyUser).not.toHaveBeenCalled();
  });
});
