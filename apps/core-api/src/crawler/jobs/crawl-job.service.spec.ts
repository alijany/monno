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
