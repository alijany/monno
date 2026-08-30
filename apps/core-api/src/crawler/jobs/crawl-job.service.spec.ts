import { CrawlJobStatus } from '../crawler.constants';
import { CrawlJobService } from './crawl-job.service';

/**
 * `latestForTarget` is a query, so what it *asks for* is the whole behaviour:
 * one target, newest first, and no canceled run standing in for an attempt.
 */
describe('CrawlJobService.latestForTarget', () => {
  function build() {
    const repository = { findOne: jest.fn(async () => null) };
    const service = new CrawlJobService(
      repository as never,
      {} as never,
      {} as never,
      {} as never,
    );
    return { service, repository };
  }

  it('asks for the newest non-canceled run of one target', async () => {
    const { service, repository } = build();

    await service.latestForTarget(42);

    expect(repository.findOne).toHaveBeenCalledWith(
      { target: 42, status: { $ne: CrawlJobStatus.CANCELED } },
      { orderBy: { created_at: 'DESC', id: 'DESC' } },
    );
  });
});

/**
 * The batch form answers the same question for many targets at once, so the
 * one rule that makes the single form honest has to survive the rewrite: a
 * canceled run is not an attempt, and must not stand in for the last one.
 */
describe('CrawlJobService.latestForTargets', () => {
  function build() {
    const execute = jest.fn(async () => [] as { id: number }[]);
    const repository = {
      findAndCount: jest.fn(async () => [[], 0]),
      getEntityManager: () => ({ getConnection: () => ({ execute }) }),
    };
    const service = new CrawlJobService(
      repository as never,
      {} as never,
      {} as never,
      {} as never,
    );
    return { service, execute };
  }

  it('excludes canceled runs and ranks one row per target', async () => {
    const { service, execute } = build();

    await service.latestForTargets([7, 9]);

    const [sql, params] = execute.mock.calls[0] as unknown as [
      string,
      unknown[],
    ];
    expect(sql).toContain('PARTITION BY target_id');
    expect(sql).toContain('status NOT IN (?)');
    expect(params).toEqual([7, 9, CrawlJobStatus.CANCELED, 1]);
  });

  it('asks nothing when there are no targets to ask about', async () => {
    const { service, execute } = build();

    await expect(service.latestForTargets([])).resolves.toEqual(new Map());
    expect(execute).not.toHaveBeenCalled();
  });

  it('reads only completed runs for the volume history', async () => {
    const { service, execute } = build();

    await service.completedForTargets([7], 2);

    const [sql, params] = execute.mock.calls[0] as unknown as [
      string,
      unknown[],
    ];
    expect(sql).toContain('status IN (?)');
    expect(params).toEqual([7, CrawlJobStatus.COMPLETED, 2]);
  });
});
