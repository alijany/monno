import { CrawlJobStatus } from 'src/crawler/crawler.constants';
import {
  CrawlFailureClass,
  CrawlIncompleteReason,
} from 'src/crawler/jobs/crawl-health.types';
import {
  CrawlJobEntity,
  CrawlJobStats,
} from 'src/crawler/jobs/crawl-job.entity';
import { CrawlScheduleEntity } from 'src/crawler/scheduling/crawl-schedule.entity';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { AgencyChannelEntity } from './agency-channel.entity';
import { AgencyChannelType } from './agency.constants';
import { TourChangeKind } from 'src/tour/tour.constants';
import { AgencyCrawlMonitorService } from './agency.crawl-monitor.service';
import {
  compareVolume,
  crawlHealthOf,
  toRunDetail,
} from './dtos/agency-crawl-monitor.dto';

/**
 * Three things carry the whole surface, and none of them can be read off the
 * job row an operator is looking at:
 *
 * the *verdict* — that `COMPLETED` is not health, and that a canceled run is
 * not an attempt; the *comparison* — that a volume drop from a run which never
 * saw the whole site is not evidence of anything; and the *boundary* — that a
 * crawl target nobody linked to a website channel cannot appear in an agency
 * answer, and that a run detail carries no snapshot, rule id or full trace.
 */
describe('agency crawl monitoring', () => {
  const HEALTHY_STATS: CrawlJobStats = {
    found: 40,
    rejected: 0,
    health: {
      pages: { fetched: 12, failed: 0 },
      itemsFound: 40,
      traversal: { complete: true, reasons: [] },
      failures: [],
    },
  };

  function job(overrides: Partial<CrawlJobEntity> = {}): CrawlJobEntity {
    return {
      id: 1,
      status: CrawlJobStatus.COMPLETED,
      created_at: new Date('2026-08-30T06:00:00.000Z'),
      startedAt: new Date('2026-08-30T06:00:05.000Z'),
      finishedAt: new Date('2026-08-30T06:02:05.000Z'),
      stats: HEALTHY_STATS,
      target: { id: 42 } as CrawlTargetEntity,
      ...overrides,
    } as CrawlJobEntity;
  }

  /** Deep-merges only what a case is actually about. */
  function stats(overrides: Partial<CrawlJobStats>): CrawlJobStats {
    return {
      ...HEALTHY_STATS,
      ...overrides,
      health: overrides.health ?? HEALTHY_STATS.health,
    };
  }

  // --- the verdict -----------------------------------------------------

  describe('crawlHealthOf', () => {
    it('reports no attempt as never_run', () => {
      expect(crawlHealthOf(null)).toBe('never_run');
    });

    it.each([
      CrawlJobStatus.PENDING,
      CrawlJobStatus.QUEUED,
      CrawlJobStatus.RUNNING,
    ])('reports an in-flight %s attempt as running', (status) => {
      expect(crawlHealthOf(job({ status }))).toBe('running');
    });

    it('reports a failed attempt as failed', () => {
      expect(crawlHealthOf(job({ status: CrawlJobStatus.FAILED }))).toBe(
        'failed',
      );
    });

    it('reports a clean completed run as healthy', () => {
      expect(crawlHealthOf(job())).toBe('healthy');
    });

    it('never calls a completed run with no health report healthy', () => {
      expect(crawlHealthOf(job({ stats: { found: 40 } }))).toBe('warning');
    });

    it('warns when a completed run did not cover the whole site', () => {
      const incomplete = stats({
        health: {
          ...HEALTHY_STATS.health!,
          traversal: {
            complete: false,
            reasons: [CrawlIncompleteReason.LIMIT_TRUNCATED],
          },
        },
      });
      expect(crawlHealthOf(job({ stats: incomplete }))).toBe('warning');
    });

    it('warns on a typed failure even with complete traversal', () => {
      const withFailure = stats({
        health: {
          ...HEALTHY_STATS.health!,
          failures: [
            { class: CrawlFailureClass.FIELD_MISSING, field: 'price' },
          ],
        },
      });
      expect(crawlHealthOf(job({ stats: withFailure }))).toBe('warning');
    });

    it('warns when items had to be rejected', () => {
      expect(crawlHealthOf(job({ stats: stats({ rejected: 3 }) }))).toBe(
        'warning',
      );
    });
  });

  // --- the comparison --------------------------------------------------

  describe('compareVolume', () => {
    it('reports no comparison rather than a zero change on a first run', () => {
      const comparison = compareVolume(job());

      expect(comparison.direction).toBe('none');
      expect(comparison.delta).toBeUndefined();
      expect(comparison.reliable).toBe(false);
    });

    it('reports a reliable decrease between two complete runs', () => {
      const comparison = compareVolume(
        job({ stats: stats({ found: 31 }) }),
        job({ id: 2, stats: stats({ found: 40 }) }),
      );

      expect(comparison).toMatchObject({
        direction: 'decrease',
        latest: 31,
        previous: 40,
        delta: -9,
        reliable: true,
      });
    });

    it('keeps the values but refuses to vouch for an incomplete traversal', () => {
      const truncated = stats({
        found: 12,
        health: {
          ...HEALTHY_STATS.health!,
          traversal: {
            complete: false,
            reasons: [CrawlIncompleteReason.PAGE_FAILED],
          },
        },
      });

      const comparison = compareVolume(
        job({ stats: truncated }),
        job({ id: 2, stats: stats({ found: 40 }) }),
      );

      expect(comparison.direction).toBe('decrease');
      expect(comparison.latest).toBe(12);
      expect(comparison.reliable).toBe(false);
    });

    it('treats a missing health report as unverified, not as complete', () => {
      const comparison = compareVolume(
        job({ stats: { found: 40 } }),
        job({ id: 2, stats: { found: 40 } }),
      );

      expect(comparison.direction).toBe('unchanged');
      expect(comparison.reliable).toBe(false);
    });
  });

  // --- the run projection ----------------------------------------------

  describe('toRunDetail', () => {
    it('bounds the error and drops the repair-only evidence', () => {
      const detail = toRunDetail(
        job({
          status: CrawlJobStatus.FAILED,
          error: 'x'.repeat(5000),
          debug: [{ name: 'open', at: '2026-08-30T06:00:00.000Z' }],
          stats: stats({
            health: {
              ...HEALTHY_STATS.health!,
              failures: [
                {
                  class: CrawlFailureClass.FIELD_INVALID,
                  field: 'price',
                  ruleId: 'listing.price',
                  recipeVersion: 7,
                  snapshotRef: 's3://snapshots/abc',
                  evidence: 'y'.repeat(5000),
                },
              ],
            },
          }),
        }),
        [],
        0,
      );

      expect(detail.error!.length).toBeLessThanOrEqual(300);
      expect(detail.failures[0].evidence!.length).toBeLessThanOrEqual(240);
      expect(detail.failures[0]).not.toHaveProperty('snapshotRef');
      expect(detail.failures[0]).not.toHaveProperty('ruleId');
      expect(detail.failures[0]).not.toHaveProperty('recipeVersion');
      // The trace itself never crosses the boundary — only that one exists.
      expect(detail.debugAvailable).toBe(true);
      expect(detail).not.toHaveProperty('debug');
    });

    it('reports only fields an operator can act on', () => {
      const detail = toRunDetail(
        job({
          stats: stats({
            health: {
              ...HEALTHY_STATS.health!,
              fields: {
                title: {
                  attempted: 40,
                  matched: 40,
                  filled: 40,
                  transformFailed: 0,
                  fillRate: 1,
                },
                price: {
                  attempted: 40,
                  matched: 40,
                  filled: 30,
                  transformFailed: 2,
                  fillRate: 0.75,
                },
              },
            },
          }),
        }),
        [],
        0,
      );

      expect(detail.fieldIssues).toEqual([
        { field: 'price', fillRate: 0.75, transformFailed: 2 },
      ]);
    });

    it('measures the run from start to finish, not from queueing', () => {
      expect(toRunDetail(job(), [], 0).durationMs).toBe(120_000);
    });
  });

  // --- ownership, ordering and paging ----------------------------------

  describe('AgencyCrawlMonitorService', () => {
    function channel(
      id: number,
      agencyName: string,
      targetId: number,
      address = `https://agency${id}.com`,
    ): AgencyChannelEntity {
      return {
        id,
        type: AgencyChannelType.WEBSITE,
        address,
        agency: { id, name: agencyName },
        crawlTarget: { id: targetId } as CrawlTargetEntity,
      } as AgencyChannelEntity;
    }

    function build(
      channels: AgencyChannelEntity[],
      latest: Map<number, CrawlJobEntity>,
      completed: Map<number, CrawlJobEntity[]> = new Map(),
      schedules: Map<number, CrawlScheduleEntity> = new Map(),
    ) {
      const tourRepository = { findOne: jest.fn(async () => null) };
      const changeRepository = { findAndCount: jest.fn(async () => [[], 0]) };
      const channelRepository = {
        find: jest.fn(async () => channels),
        findOne: jest.fn(async () => channels[0] ?? null),
        count: jest.fn(async () => 0),
      };
      const scheduleService = {
        listByTargets: jest.fn(async () => schedules),
        getByTarget: jest.fn(async () => null),
        nextRunAt: jest.fn(() => undefined),
      };
      const jobService = {
        latestForTargets: jest.fn(async () => latest),
        completedForTargets: jest.fn(async () => completed),
        latestForTarget: jest.fn(async () => null),
        search: jest.fn(async () => ({
          items: [],
          meta: { page: 0, limit: 20, total: 0, pageCount: 0 },
        })),
        findOne: jest.fn(async () => null),
      };

      const service = new AgencyCrawlMonitorService(
        channelRepository as never,
        tourRepository as never,
        changeRepository as never,
        scheduleService as never,
        jobService as never,
      );
      return {
        service,
        channelRepository,
        jobService,
        tourRepository,
        changeRepository,
      };
    }

    it('asks only for website channels that are linked to a target', async () => {
      const { service, channelRepository } = build([], new Map());

      await service.summary({});

      expect(channelRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          type: AgencyChannelType.WEBSITE,
          crawlTarget: { $ne: null },
        }),
        expect.anything(),
      );
    });

    it('orders failures, then warnings, then running, then the stalest read', async () => {
      const channels = [
        channel(1, 'Healthy Old', 101),
        channel(2, 'Healthy New', 102),
        channel(3, 'Running', 103),
        channel(4, 'Warning', 104),
        channel(5, 'Failed', 105),
        channel(6, 'Never', 106),
      ];
      const latest = new Map<number, CrawlJobEntity>([
        [101, job({ target: { id: 101 } as CrawlTargetEntity })],
        [102, job({ target: { id: 102 } as CrawlTargetEntity })],
        [
          103,
          job({
            status: CrawlJobStatus.RUNNING,
            target: { id: 103 } as CrawlTargetEntity,
          }),
        ],
        [
          104,
          job({
            stats: stats({ rejected: 1 }),
            target: { id: 104 } as CrawlTargetEntity,
          }),
        ],
        [
          105,
          job({
            status: CrawlJobStatus.FAILED,
            target: { id: 105 } as CrawlTargetEntity,
          }),
        ],
      ]);
      const completed = new Map<number, CrawlJobEntity[]>([
        [101, [job({ finishedAt: new Date('2026-01-01T00:00:00.000Z') })]],
        [102, [job({ finishedAt: new Date('2026-08-30T00:00:00.000Z') })]],
      ]);

      const { service } = build(channels, latest, completed);
      const { items, counts } = await service.summary({});

      expect(items.map((row) => row.agencyName)).toEqual([
        'Failed',
        'Warning',
        'Running',
        // No successful read on record at all comes before the oldest one.
        'Never',
        'Healthy Old',
        'Healthy New',
      ]);
      expect(counts).toEqual({
        needsAttention: 2,
        running: 1,
        healthy: 2,
        neverRun: 1,
      });
    });

    it('counts every configured agency even while the list is filtered', async () => {
      const channels = [
        channel(1, 'Alpha', 101),
        channel(2, 'Beta', 102, 'https://beta-tours.ir'),
      ];
      const latest = new Map<number, CrawlJobEntity>([
        [101, job({ target: { id: 101 } as CrawlTargetEntity })],
        [
          102,
          job({
            status: CrawlJobStatus.FAILED,
            target: { id: 102 } as CrawlTargetEntity,
          }),
        ],
      ]);

      const { service } = build(channels, latest);
      const filtered = await service.summary({ health: 'attention' });

      expect(filtered.items.map((row) => row.agencyName)).toEqual(['Beta']);
      expect(filtered.meta.total).toBe(1);
      // The chips keep answering for the whole population behind the filter.
      expect(filtered.counts.healthy).toBe(1);
    });

    it('searches the agency name and the source host', async () => {
      const channels = [
        channel(1, 'Alpha', 101),
        channel(2, 'Beta', 102, 'https://beta-tours.ir'),
      ];
      const { service } = build(channels, new Map());

      const byName = await service.summary({ search: 'alph' });
      const byHost = await service.summary({ search: 'BETA-TOURS' });

      expect(byName.items.map((row) => row.agencyName)).toEqual(['Alpha']);
      expect(byHost.items.map((row) => row.agencyName)).toEqual(['Beta']);
    });

    it('pages the filtered rows and reports the filtered total', async () => {
      const channels = [1, 2, 3].map((id) =>
        channel(id, `Agency ${id}`, 100 + id),
      );
      const { service } = build(channels, new Map());

      const second = await service.summary({ page: 1, limit: 2 });

      expect(second.items).toHaveLength(1);
      expect(second.meta).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        pageCount: 2,
      });
    });

    it('refuses a run whose target no website channel links to', async () => {
      const { service, jobService, channelRepository } = build([], new Map());
      jobService.findOne.mockResolvedValue(
        job({ target: { id: 999 } as CrawlTargetEntity }) as never,
      );
      channelRepository.count.mockResolvedValue(0);

      await expect(service.run(7)).rejects.toThrow('Job 7 not found');
    });

    it('answers for a run whose target belongs to a configured agency', async () => {
      const { service, jobService, channelRepository } = build([], new Map());
      jobService.findOne.mockResolvedValue(job() as never);
      channelRepository.count.mockResolvedValue(1);

      await expect(service.run(1)).resolves.toMatchObject({
        id: 1,
        status: CrawlJobStatus.COMPLETED,
        traversalComplete: true,
      });
    });
    // --- tour change history ------------------------------------------

    it("scopes an agency change list to that agency's own tours", async () => {
      const { service, changeRepository } = build([], new Map());

      await service.tourChanges(4, { kind: TourChangeKind.REMOVED });

      expect(changeRepository.findAndCount).toHaveBeenCalledWith(
        { tour: { agency: 4 }, kind: TourChangeKind.REMOVED },
        expect.objectContaining({ limit: 20, offset: 0 }),
      );
    });

    it('searches the tour title and its source URL, never the payload', async () => {
      const { service, changeRepository } = build([], new Map());

      await service.tourChanges(4, { search: '  kish  ' });

      expect(changeRepository.findAndCount).toHaveBeenCalledWith(
        {
          tour: {
            agency: 4,
            $or: [
              { title: { $ilike: '%kish%' } },
              { sourceUrl: { $ilike: '%kish%' } },
            ],
          },
        },
        expect.anything(),
      );
    });

    it("refuses a tour timeline for another agency's tour", async () => {
      const { service, tourRepository, changeRepository } = build(
        [],
        new Map(),
      );
      tourRepository.findOne.mockResolvedValue(null);

      await expect(service.tourTimeline(4, 77)).rejects.toThrow(
        'Tour 77 not found for agency 4',
      );
      // An unowned tour is refused outright — never answered with an empty
      // timeline, which would read as "this tour never changed".
      expect(changeRepository.findAndCount).not.toHaveBeenCalled();
    });

    it('says whether a run recorded change history at all', async () => {
      const { service, jobService, channelRepository } = build([], new Map());
      channelRepository.count.mockResolvedValue(1);

      jobService.findOne.mockResolvedValue(job() as never);
      await expect(service.run(1)).resolves.toMatchObject({
        changesRecorded: false,
        changes: [],
        changesTotal: 0,
      });

      jobService.findOne.mockResolvedValue(
        job({ stats: stats({ changesRecorded: true }) }) as never,
      );
      await expect(service.run(1)).resolves.toMatchObject({
        changesRecorded: true,
      });
    });
  });
});
