import { CrawlJobStatus } from 'src/crawler/crawler.constants';
import { CrawlJobEntity } from 'src/crawler/jobs/crawl-job.entity';
import { CrawlScheduleEntity } from 'src/crawler/scheduling/crawl-schedule.entity';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { TourSourceStatus } from 'src/tour/tour.constants';
import { publicVisibilityWhere } from 'src/tour/tour.visibility';
import { AgencyChannelEntity } from './agency-channel.entity';
import {
  AgencyChannelType,
  AgencyStatus,
  WebsiteReviewStatus,
} from './agency.constants';
import { AgencyEntity } from './agency.entity';
import { AgencyMeController } from './agency.me.controller';
import { AgencyOverviewService } from './agency.overview.service';
import { EMPTY_AGENCY_OVERVIEW } from './dtos/agency-overview.dto';

/**
 * Two things have no other home.
 *
 * The counts: that «آماده انتشار» is the public listing rule with exactly one
 * clause dropped, and that the six numbers are aggregates over the caller's own
 * rows — not a list this endpoint quietly loads and lengths.
 *
 * The sync state: that one bounded word is derived from the *latest* attempt
 * plus the stops around it, and that nothing behind it — the target, the job,
 * the failure text — reaches the agency.
 */
describe('AgencyOverviewService', () => {
  const AGENCY_ID = 3;
  const TARGET_ID = 42;
  const LAST_SUCCESS = new Date('2026-08-20T06:00:00.000Z');
  const LAST_ATTEMPT = new Date('2026-08-27T06:00:00.000Z');
  const NEXT_RUN = new Date('2026-08-29T06:00:00.000Z');
  const FAILURE = 'connect ECONNREFUSED 10.0.0.7:443';

  /** The number each aggregate returns, so a mis-wired count is visible. */
  const COUNTS = {
    ready: 11,
    public: 7,
    attention: 4,
    website: 8,
    manual: 3,
    candidate: 2,
  };

  function agency(status = AgencyStatus.ACTIVE): AgencyEntity {
    return { id: AGENCY_ID, name: 'نامی گشت', status } as AgencyEntity;
  }

  function target(overrides: Partial<CrawlTargetEntity> = {}) {
    return {
      id: TARGET_ID,
      baseUrl: 'https://namigasht.com',
      lastCrawledAt: LAST_SUCCESS,
      ...overrides,
    } as CrawlTargetEntity;
  }

  function website(overrides: Partial<AgencyChannelEntity> = {}) {
    return {
      id: 11,
      type: AgencyChannelType.WEBSITE,
      address: 'https://namigasht.com',
      optIn: true,
      reviewStatus: WebsiteReviewStatus.APPROVED,
      crawlTarget: target(),
      ...overrides,
    } as AgencyChannelEntity;
  }

  function schedule(overrides: Partial<CrawlScheduleEntity> = {}) {
    return {
      id: 5,
      cron: '0 6 * * *',
      timezone: 'Asia/Tehran',
      enabled: true,
      ...overrides,
    } as CrawlScheduleEntity;
  }

  function job(
    status: CrawlJobStatus,
    overrides: Partial<CrawlJobEntity> = {},
  ): CrawlJobEntity {
    return {
      id: 900,
      status,
      startedAt: LAST_ATTEMPT,
      created_at: LAST_ATTEMPT,
      ...overrides,
    } as CrawlJobEntity;
  }

  /** The completed run of the lifecycle contract: every counter separate. */
  const COMPLETED_STATS = {
    found: 12,
    created: 2,
    updated: 3,
    skipped: 6,
    unchanged: 5,
    rejected: 1,
    candidateRemoved: 1,
    removed: 1,
    reactivated: 2,
  };

  /**
   * Which aggregate a `where` is, by its own shape rather than by call order —
   * so reordering the queries can never silently swap two numbers.
   */
  function classify(where: Record<string, any>): keyof typeof COUNTS {
    if (typeof where.agency === 'object') return 'public';
    if (where.channel === AgencyChannelType.WEBSITE) return 'website';
    if (where.channel === AgencyChannelType.MANUAL) return 'manual';
    if (where.sourceStatus === TourSourceStatus.CANDIDATE_REMOVED) {
      return 'candidate';
    }
    if (where.$and.length > 1) return 'attention';
    return 'ready';
  }

  function build({
    row = agency(),
    channels = [website()] as AgencyChannelEntity[],
    latestJob = null as CrawlJobEntity | null,
    targetSchedule = schedule() as CrawlScheduleEntity | null,
  } = {}) {
    const wheres = {} as Record<keyof typeof COUNTS, Record<string, any>>;

    const tourRepository = {
      count: jest.fn(async (where: Record<string, any>) => {
        const kind = classify(where);
        wheres[kind] = where;
        return COUNTS[kind];
      }),
      find: jest.fn(),
      findAll: jest.fn(),
      findAndCount: jest.fn(),
    };

    const agencies = { listChannels: jest.fn(async () => channels) };
    const schedules = {
      getByTarget: jest.fn(async () => targetSchedule),
      // Mirrors the real one: a disabled schedule has no next run.
      nextRunAt: jest.fn((current: CrawlScheduleEntity) =>
        current.enabled ? NEXT_RUN : undefined,
      ),
    };
    const jobs = { latestForTarget: jest.fn(async () => latestJob) };

    const service = new AgencyOverviewService(
      tourRepository as never,
      agencies as never,
      schedules as never,
      jobs as never,
    );

    return { service, tourRepository, agencies, schedules, jobs, wheres, row };
  }

  const overviewOf = async (fixture: ReturnType<typeof build>) =>
    fixture.service.forAgency(fixture.row);

  // --- counts ------------------------------------------------------------

  it('counts, and never lists, the caller’s own tours', async () => {
    const fixture = build();
    const overview = await overviewOf(fixture);

    expect(overview.tours).toEqual({
      readyForListing: COUNTS.ready,
      publiclyListed: COUNTS.public,
      needsAttention: COUNTS.attention,
      fromWebsite: COUNTS.website,
      manual: COUNTS.manual,
      awaitingSourceConfirmation: COUNTS.candidate,
    });

    expect(fixture.tourRepository.count).toHaveBeenCalledTimes(6);
    expect(fixture.tourRepository.find).not.toHaveBeenCalled();
    expect(fixture.tourRepository.findAll).not.toHaveBeenCalled();
    expect(fixture.tourRepository.findAndCount).not.toHaveBeenCalled();
    for (const where of Object.values(fixture.wheres)) {
      expect(JSON.stringify(where)).toContain(String(AGENCY_ID));
    }
  });

  it('selects publicly listed tours with the shared public rule itself', async () => {
    const fixture = build();
    await overviewOf(fixture);

    const shared = publicVisibilityWhere();
    expect(fixture.wheres.public).toEqual({
      ...shared,
      agency: { ...shared.agency, id: AGENCY_ID },
    });
  });

  it('drops only the account-level clause for the ready set', async () => {
    const fixture = build();
    await overviewOf(fixture);

    const shared = publicVisibilityWhere();
    expect(fixture.wheres.ready).toEqual({ ...shared, agency: AGENCY_ID });
    // The tour-level half is *identical*, so "ready" can never promise a
    // listing the public query would not produce.
    expect(fixture.wheres.ready.sourceStatus).toEqual(shared.sourceStatus);
    expect(fixture.wheres.ready.$and).toEqual(shared.$and);
  });

  it('keeps the ready set whole for a pending agency, and the public set active-only', async () => {
    const active = build();
    await overviewOf(active);
    const pending = build({ row: agency(AgencyStatus.PENDING) });
    const overview = await overviewOf(pending);

    expect(overview.agencyStatus).toBe(AgencyStatus.PENDING);
    expect(pending.wheres.ready).toEqual(active.wheres.ready);
    // Unchanged by the caller's own status: a pending or suspended agency has
    // no publicly listed rows because this clause cannot match, not because
    // the endpoint subtracts them afterwards.
    expect(pending.wheres.public.agency).toEqual({
      status: AgencyStatus.ACTIVE,
      id: AGENCY_ID,
    });
  });

  it('partitions the ready set by source and counts candidates inside it', async () => {
    const fixture = build();
    await overviewOf(fixture);

    const { website: fromWebsite, manual, candidate, ready } = fixture.wheres;
    expect(fromWebsite).toEqual({
      ...ready,
      channel: AgencyChannelType.WEBSITE,
    });
    expect(manual).toEqual({ ...ready, channel: AgencyChannelType.MANUAL });
    // Inside the ready window, not beside it: a candidate is still ready and
    // still publicly listed while we check the site again.
    expect(candidate).toEqual({
      ...ready,
      sourceStatus: TourSourceStatus.CANDIDATE_REMOVED,
    });
    expect(candidate.$and).toEqual(ready.$and);
  });

  it('asks the quality question the tours list asks', async () => {
    const fixture = build();
    await overviewOf(fixture);

    const [, quality] = fixture.wheres.attention.$and;
    expect(quality.$or).toEqual([
      { departureDate: null, departureDateRaw: null },
      { priceAmount: null },
      expect.objectContaining({}),
    ]);
    expect(JSON.stringify(fixture.wheres.attention.$and[0])).toEqual(
      JSON.stringify(fixture.wheres.ready.$and[0]),
    );
  });

  // --- website sync ------------------------------------------------------

  it('reports no sync at all without a website channel', async () => {
    const fixture = build({ channels: [] });
    const overview = await overviewOf(fixture);

    expect(overview.websiteSync).toBeNull();
    expect(fixture.jobs.latestForTarget).not.toHaveBeenCalled();
  });

  it('awaits setup while the address is not linked', async () => {
    const fixture = build({
      channels: [website({ crawlTarget: undefined })],
    });
    const overview = await overviewOf(fixture);

    expect(overview.websiteSync).toEqual({ state: 'awaiting_setup' });
    expect(fixture.jobs.latestForTarget).not.toHaveBeenCalled();
  });

  it('awaits setup while a linked target has nothing scheduled', async () => {
    const fixture = build({ targetSchedule: null });
    const overview = await overviewOf(fixture);

    expect(overview.websiteSync).toMatchObject({
      state: 'awaiting_setup',
      lastSuccessfulAt: LAST_SUCCESS.toISOString(),
    });
    expect(overview.websiteSync?.nextRunAt).toBeUndefined();
  });

  it('looks only inside the caller’s own target', async () => {
    const fixture = build();
    await overviewOf(fixture);

    expect(fixture.agencies.listChannels).toHaveBeenCalledWith(AGENCY_ID);
    expect(fixture.jobs.latestForTarget).toHaveBeenCalledTimes(1);
    expect(fixture.jobs.latestForTarget).toHaveBeenCalledWith(TARGET_ID);
    expect(fixture.schedules.getByTarget).toHaveBeenCalledWith(TARGET_ID);
  });

  it.each([
    ['a suspended agency', { row: agency(AgencyStatus.SUSPENDED) }, 'agency'],
    ['withdrawn consent', { channels: [website({ optIn: false })] }, 'consent'],
    [
      'a rejected address',
      { channels: [website({ reviewStatus: WebsiteReviewStatus.REJECTED })] },
      'operations',
    ],
    [
      'a disabled schedule',
      { targetSchedule: schedule({ enabled: false }) },
      'operations',
    ],
  ])('pauses for %s', async (_case, overrides, reason) => {
    const fixture = build({
      ...overrides,
      latestJob: job(CrawlJobStatus.COMPLETED, { stats: COMPLETED_STATS }),
    });
    const overview = await overviewOf(fixture);

    expect(overview.websiteSync).toMatchObject({
      state: 'paused',
      pauseReason: reason,
    });
    // A stop does not erase what the last read found — but it does not
    // promise a next run either, whatever the cron still says.
    expect(overview.websiteSync?.latestResult?.found).toBe(12);
    expect(overview.websiteSync?.nextRunAt).toBeUndefined();
  });

  it('names the account stop over the agency’s own switch', async () => {
    const fixture = build({
      row: agency(AgencyStatus.SUSPENDED),
      channels: [website({ optIn: false })],
    });
    const overview = await overviewOf(fixture);

    // Granting consent again would restart nothing while suspended, so the
    // reason they *can* act on is not the one to show.
    expect(overview.websiteSync?.pauseReason).toBe('agency');
  });

  it('says never run once it is set up and due', async () => {
    const fixture = build({ latestJob: null });
    const overview = await overviewOf(fixture);

    expect(overview.websiteSync).toEqual({
      state: 'never_run',
      nextRunAt: NEXT_RUN.toISOString(),
      lastSuccessfulAt: LAST_SUCCESS.toISOString(),
    });
  });

  it.each([
    [CrawlJobStatus.PENDING, 'queued'],
    [CrawlJobStatus.QUEUED, 'queued'],
    [CrawlJobStatus.RUNNING, 'running'],
  ])('reports an attempt in flight (%s)', async (status, state) => {
    const fixture = build({ latestJob: job(status) });
    const overview = await overviewOf(fixture);

    expect(overview.websiteSync?.state).toBe(state);
    // Nothing to report yet: a run in flight has no counters of its own.
    expect(overview.websiteSync?.latestResult).toBeUndefined();
  });

  it('reports a newer failure without losing the older success', async () => {
    const fixture = build({
      latestJob: job(CrawlJobStatus.FAILED, {
        error: FAILURE,
        finishedAt: LAST_ATTEMPT,
      }),
    });
    const overview = await overviewOf(fixture);

    expect(overview.websiteSync).toEqual({
      state: 'failed',
      lastAttemptAt: LAST_ATTEMPT.toISOString(),
      lastSuccessfulAt: LAST_SUCCESS.toISOString(),
      nextRunAt: NEXT_RUN.toISOString(),
    });
    // Neither the failure text nor anything else identifying our machinery.
    const body = JSON.stringify(overview);
    expect(body).not.toContain(FAILURE);
    expect(body).not.toContain('ECONNREFUSED');
    expect(body).not.toContain(String(TARGET_ID));
    expect(body).not.toContain('900');
  });

  it('reports the last completed run counter by counter', async () => {
    const fixture = build({
      latestJob: job(CrawlJobStatus.COMPLETED, { stats: COMPLETED_STATS }),
    });
    const overview = await overviewOf(fixture);

    expect(overview.websiteSync).toEqual({
      state: 'healthy',
      lastAttemptAt: LAST_ATTEMPT.toISOString(),
      lastSuccessfulAt: LAST_SUCCESS.toISOString(),
      nextRunAt: NEXT_RUN.toISOString(),
      latestResult: {
        found: 12,
        created: 2,
        updated: 3,
        unchanged: 5,
        rejected: 1,
        candidateRemoved: 1,
        removed: 1,
        reactivated: 2,
      },
    });
    // `skipped` is `unchanged + rejected` added together; splitting it back
    // would invent numbers the run never measured.
    expect(JSON.stringify(overview)).not.toContain('skipped');
  });

  it('zero-fills a completed run that measured nothing', async () => {
    const fixture = build({ latestJob: job(CrawlJobStatus.COMPLETED) });
    const overview = await overviewOf(fixture);

    expect(overview.websiteSync?.latestResult).toEqual({
      found: 0,
      created: 0,
      updated: 0,
      unchanged: 0,
      rejected: 0,
      candidateRemoved: 0,
      removed: 0,
      reactivated: 0,
    });
  });
});

describe('GET /agencies/me/overview before an agency exists', () => {
  it('answers the empty setup shape rather than an error', async () => {
    const overviewService = { forAgency: jest.fn() };
    const controller = new AgencyMeController(
      {} as never,
      overviewService as never,
    );

    await expect(controller.overview(null)).resolves.toEqual({
      agencyStatus: null,
      tours: {
        readyForListing: 0,
        publiclyListed: 0,
        needsAttention: 0,
        fromWebsite: 0,
        manual: 0,
        awaitingSourceConfirmation: 0,
      },
      websiteSync: null,
    });
    expect(overviewService.forAgency).not.toHaveBeenCalled();
  });

  it('exposes the empty shape as a value nothing can mutate into a count', () => {
    expect(Object.values(EMPTY_AGENCY_OVERVIEW.tours)).toEqual([
      0, 0, 0, 0, 0, 0,
    ]);
  });
});
