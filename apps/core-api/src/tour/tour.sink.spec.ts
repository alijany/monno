import { AgencyChannelType } from 'src/agency/agency.constants';
import {
  CrawlIncompleteReason,
  CrawlRunHealthReport,
} from 'src/crawler/jobs/crawl-health.types';
import { TourChangeKind, TourSourceStatus } from './tour.constants';
import { TourEntity } from './tour.entity';
import {
  TourDepartureData,
  TourItemData,
  TourSink,
  TourVariantData,
} from './tour.sink';

/**
 * Retiring a tour nobody asked us to retire is the expensive failure here, so
 * these cases are mostly about *not* acting: on a truncated run, on a broken
 * one, on another channel's rows, on a hand-entered tour. The two transitions
 * that do fire are asserted with the query that produced them, so a sink that
 * asked the wrong question fails even when its arithmetic is right.
 */
describe('TourSink source-removal reconciliation', () => {
  const CHANNEL_ID = 5;
  const AGENCY_ID = 3;

  function completeRun(): CrawlRunHealthReport {
    return {
      pages: { fetched: 4, failed: 0 },
      itemsFound: 1,
      traversal: { complete: true, reasons: [] },
      failures: [],
    };
  }

  function storedTour(over: Partial<TourEntity> = {}): TourEntity {
    return {
      id: 1,
      externalId: 'kish-1',
      // Matches what the crawled item below maps to, so an observed tour
      // counts as unchanged unless a case deliberately changes something.
      title: 'Kish 3 nights',
      priceCurrency: 'IRT',
      contentLanguage: 'fa',
      sourceStatus: TourSourceStatus.ACTIVE,
      channel: AgencyChannelType.WEBSITE,
      variants: { getItems: () => [] },
      ...over,
    } as unknown as TourEntity;
  }

  /** The one row of a tour whose page announces no date. */
  function undatedRow(over: Record<string, unknown> = {}) {
    return {
      departureDate: null,
      soldOut: false,
      sourceStatus: TourSourceStatus.ACTIVE,
      ...over,
    } as Record<string, unknown>;
  }

  function build(
    stored: TourEntity[],
    recordedChanges: unknown[] = [],
    storedVariants: Record<string, unknown>[] = [],
    storedDepartures: Record<string, unknown>[] = [undatedRow()],
  ) {
    const findCalls: Record<string, unknown>[] = [];
    const flush = jest.fn(async () => undefined);
    const persisted: Record<string, unknown>[] = [];
    const persist = jest.fn((entity: Record<string, unknown>) => {
      persisted.push(entity);
    });

    const tourRepository = {
      count: jest.fn(async () => stored.length),
      findOne: jest.fn(
        async (where: { externalId: string }) =>
          stored.find((tour) => tour.externalId === where.externalId) ?? null,
      ),
      // The reconciliation read. Interpreted here rather than by a database,
      // so the assertions below also check the *clause* the sink built.
      find: jest.fn(async (where: Record<string, any>) => {
        findCalls.push(where);
        const excluded: number[] = where.id?.$nin ?? [];
        return stored.filter(
          (tour) =>
            (tour as unknown as { sourceChannel?: { id: number } | number })
              .sourceChannel !== undefined &&
            channelIdOf(tour) === where.sourceChannel &&
            tour.sourceStatus !== where.sourceStatus.$ne &&
            !excluded.includes(tour.id),
        );
      }),
      create: jest.fn((data: Partial<TourEntity>) => ({ ...data })),
      getEntityManager: () => ({ persist, flush }),
    };

    // The change-history repository. `find` answers what this job already
    // recorded, which is how a re-processed job is kept from inserting the
    // same `(job, tour, kind)` row twice.
    const changeRepository = {
      find: jest.fn(async () => recordedChanges),
      create: jest.fn((data: Record<string, unknown>) => ({ ...data })),
    };

    const hotelMatcher = { matchOptions: jest.fn(async () => undefined) };
    const sink = new TourSink(
      tourRepository as never,
      {
        find: jest.fn(async () => storedVariants),
        create: jest.fn((data: Record<string, unknown>) => ({ ...data })),
      } as never,
      changeRepository as never,
      {
        findOne: jest.fn(async () => ({
          id: CHANNEL_ID,
          optIn: true,
          type: AgencyChannelType.WEBSITE,
          contentLanguage: 'fa',
          agency: { id: AGENCY_ID },
        })),
      } as never,
      { resolve: jest.fn() } as never,
      { mirror: jest.fn(), discard: jest.fn() } as never,
      { notifyOwner: jest.fn(async () => undefined) } as never,
      hotelMatcher as never,
      { currentRates: jest.fn(async () => new Map()) } as never,
      {
        find: jest.fn(async () => storedDepartures),
        create: jest.fn((data: Record<string, unknown>) => ({ ...data })),
      } as never,
    );

    const consume = (
      externalIds: string[],
      health: CrawlRunHealthReport | null = completeRun(),
      extra: { observedAt?: Date; freshUntil?: Date } = {},
      variants?: TourVariantData[],
      departures?: TourDepartureData[],
      page: Partial<TourItemData> = {},
    ) =>
      sink.consume(
        externalIds.map((externalId) => ({
          externalId,
          data: { title: 'Kish 3 nights', variants, departures, ...page },
        })),
        {
          target: { id: 9, name: 'agency site' },
          job: { id: 11 },
          health,
          ...extra,
        } as never,
      );

    /** Only the change events, in the order the run staged them. */
    const changes = () =>
      persisted.filter(
        (entity) => (entity as { kind?: TourChangeKind }).kind !== undefined,
      ) as { kind: TourChangeKind; tour: TourEntity; job: { id: number } }[];

    return {
      consume,
      hotelMatcher,
      findCalls,
      flush,
      tourRepository,
      changeRepository,
      persisted,
      changes,
    };
  }

  function channelIdOf(tour: TourEntity): number | undefined {
    const channel = (tour as unknown as { sourceChannel?: unknown })
      .sourceChannel;
    return typeof channel === 'number'
      ? channel
      : (channel as { id: number })?.id;
  }

  it('marks a tour unseen by one complete run as a removal candidate', async () => {
    const tour = storedTour({ sourceChannel: CHANNEL_ID as never });
    const { consume, findCalls } = build([tour]);

    const result = await consume([]);

    expect(tour.sourceStatus).toBe(TourSourceStatus.CANDIDATE_REMOVED);
    expect(result.candidateRemoved).toBe(1);
    expect(result.removed).toBe(0);
    // Scoped to this channel's own rows, and never re-deciding a removal.
    expect(findCalls[0]).toMatchObject({
      sourceChannel: CHANNEL_ID,
      sourceStatus: { $ne: TourSourceStatus.REMOVED },
    });
  });

  it('confirms removal on the second consecutive complete miss', async () => {
    const tour = storedTour({
      sourceChannel: CHANNEL_ID as never,
      sourceStatus: TourSourceStatus.CANDIDATE_REMOVED,
    });
    const { consume } = build([tour]);

    const result = await consume([]);

    expect(tour.sourceStatus).toBe(TourSourceStatus.REMOVED);
    expect(result.removed).toBe(1);
    expect(result.candidateRemoved).toBe(0);
  });

  it('restores a candidate or removed tour seen again, in the same run', async () => {
    for (const from of [
      TourSourceStatus.CANDIDATE_REMOVED,
      TourSourceStatus.REMOVED,
    ]) {
      const tour = storedTour({
        sourceChannel: CHANNEL_ID as never,
        sourceStatus: from,
      });
      const marked = undatedRow({
        soldOut: true,
        soldOutConfirmedAt: new Date('2026-08-20T10:00:00.000Z'),
      });
      const { consume } = build([tour], [], [], [marked]);

      const result = await consume(['kish-1']);

      expect(tour.sourceStatus).toBe(TourSourceStatus.ACTIVE);
      expect(result.reactivated).toBe(1);
      // The agency's own confirmation survives the round trip.
      expect(marked.soldOut).toBe(true);
    }
  });

  it.each([
    ['a truncated run', CrawlIncompleteReason.LIMIT_TRUNCATED],
    ['a failed page', CrawlIncompleteReason.PAGE_FAILED],
    ['starved navigation', CrawlIncompleteReason.NAVIGATION_BROKEN],
    ['a rejected identity', CrawlIncompleteReason.IDENTITY_REJECTED],
  ])('changes nothing after %s', async (_label, reason) => {
    const tour = storedTour({ sourceChannel: CHANNEL_ID as never });
    const { consume, findCalls } = build([tour]);

    const result = await consume([], {
      ...completeRun(),
      traversal: { complete: false, reasons: [reason] },
    });

    expect(tour.sourceStatus).toBe(TourSourceStatus.ACTIVE);
    expect(result.candidateRemoved).toBe(0);
    expect(findCalls).toHaveLength(0);
  });

  it('changes nothing when the provider reported no health at all', async () => {
    const tour = storedTour({ sourceChannel: CHANNEL_ID as never });
    const { consume, findCalls } = build([tour]);

    await consume([], null);

    expect(tour.sourceStatus).toBe(TourSourceStatus.ACTIVE);
    expect(findCalls).toHaveLength(0);
  });

  it('never touches another channel or a hand-entered tour', async () => {
    const otherChannel = storedTour({
      id: 2,
      externalId: 'kish-1',
      sourceChannel: 99 as never,
    });
    const manual = storedTour({
      id: 3,
      externalId: undefined,
      channel: AgencyChannelType.MANUAL,
    });
    const { consume } = build([otherChannel, manual]);

    const result = await consume([]);

    expect(otherChannel.sourceStatus).toBe(TourSourceStatus.ACTIVE);
    expect(manual.sourceStatus).toBe(TourSourceStatus.ACTIVE);
    expect(result.candidateRemoved).toBe(0);
  });

  it('separates an unchanged tour from a rejected item', async () => {
    const tour = storedTour({ sourceChannel: CHANNEL_ID as never });
    const { consume } = build([tour]);

    const result = await consume(['kish-1', '']);

    expect(result.unchanged).toBe(1);
    expect(result.rejected).toBe(1);
    // The legacy total the admin job row still reads is exactly their sum.
    expect(result.skipped).toBe(2);
  });

  it('persists one variant for repeated hotel and room rows on a new tour', async () => {
    const { consume, persisted } = build([]);
    const option = {
      hotelName: 'هتل چمران شیراز',
      roomBasis: 'دو تخته',
      priceAmount: 14_600_000,
      priceCurrency: 'IRT',
    };

    const result = await consume(['shiraz-land-train'], completeRun(), {}, [
      option,
      { ...option },
    ]);

    expect(result.created).toBe(1);
    const variants = persisted.filter((entity) => entity.variantKey);
    expect(variants).toHaveLength(1);
    expect(variants[0]).toMatchObject(option);
  });

  it('keeps both parts of a mixed-currency price on options and the tour', async () => {
    const { consume, persisted } = build([]);
    const option = (hotelName: string, usd: number) => ({
      hotelName,
      roomBasis: 'دو تخته',
      priceAmount: usd,
      priceCurrency: 'USD',
      priceAddOnAmount: '149900000',
      priceAddOnCurrency: 'IRT',
    });

    await consume(['bali-singapore'], completeRun(), {}, [
      option('THE EDEN HOTEL', 990),
      option('SAMABE RESORT', 1_955),
    ]);

    const variants = persisted.filter((entity) => entity.variantKey);
    expect(variants[0]).toMatchObject({
      priceAmount: 990,
      priceCurrency: 'USD',
      priceAddOnAmount: 149_900_000,
      priceAddOnCurrency: 'IRT',
    });
    const tour = persisted.find((entity) => entity.externalId);
    expect(tour).toMatchObject({
      priceAmount: 990,
      priceToAmount: 1_955,
      priceCurrency: 'USD',
      priceAddOnAmount: 149_900_000,
      priceAddOnCurrency: 'IRT',
      priceToAddOnAmount: 149_900_000,
    });
  });

  it('clears a stored add-on once the source prices the option without one', async () => {
    const stored = {
      id: 7,
      variantKey: 'eden|دو تخته',
      hotelName: 'Eden',
      hotel: { id: 3 },
      priceAmount: 990,
      priceCurrency: 'USD',
      priceAddOnAmount: 149_900_000,
      priceAddOnCurrency: 'IRT',
      sourceStatus: TourSourceStatus.ACTIVE,
    };
    const { consume } = build([storedTour()], [], [stored]);

    await consume(['kish-1'], completeRun(), {}, [
      {
        hotelName: 'Eden',
        roomBasis: 'دو تخته',
        priceAmount: 300_000_000,
        priceCurrency: 'IRT',
      },
    ]);

    expect(stored).toMatchObject({
      priceAmount: 300_000_000,
      priceCurrency: 'IRT',
      priceAddOnAmount: null,
      priceAddOnCurrency: null,
    });
  });

  it('never re-judges an option the catalog already links', async () => {
    const linked = {
      id: 5,
      variantKey: 'ترنج|دو تخته',
      hotelName: 'هتل ترنج',
      hotel: { id: 41 },
      sourceStatus: TourSourceStatus.ACTIVE,
    };
    const unlinked = {
      id: 6,
      variantKey: 'هلیا|دو تخته',
      hotelName: 'هتل هلیا',
      hotel: null,
      sourceStatus: TourSourceStatus.ACTIVE,
    };
    const { consume, hotelMatcher } = build(
      [storedTour()],
      [],
      [linked, unlinked],
    );

    await consume(['kish-1'], completeRun(), {}, [
      { hotelName: 'ترنج', roomBasis: 'دو تخته', priceAmount: 9 },
      { hotelName: 'هلیا', roomBasis: 'دو تخته', priceAmount: 8 },
    ]);

    expect(hotelMatcher.matchOptions).toHaveBeenCalledTimes(1);
    const [, options] = hotelMatcher.matchOptions.mock.calls[0] as unknown as [
      unknown,
      unknown[],
    ];
    expect(options).toEqual([unlinked]);
    expect(linked).toMatchObject({ id: 5, hotel: { id: 41 } });
  });

  it('never counts a tour this run created as unseen by it', async () => {
    const { consume, tourRepository, persisted } = build([]);
    // New rows start active, as the entity default makes them.
    tourRepository.create.mockImplementation(
      (data: Partial<TourEntity>) =>
        ({ sourceStatus: TourSourceStatus.ACTIVE, ...data } as never),
    );
    // MikroORM's default auto-flush inserts the run's new tours before the
    // reconciliation query, so the query returns them too.
    tourRepository.find.mockImplementation(
      async () => persisted.filter((entity) => 'externalId' in entity) as never,
    );

    const result = await consume(['kish-1', 'kish-2']);

    expect(result).toMatchObject({
      created: 2,
      candidateRemoved: 0,
      removed: 0,
    });
    expect(
      persisted
        .filter((entity) => 'externalId' in entity)
        .map((tour) => (tour as { sourceStatus?: unknown }).sourceStatus),
    ).toEqual([TourSourceStatus.ACTIVE, TourSourceStatus.ACTIVE]);
  });

  it('refreshes only the tours a partial run actually saw', async () => {
    const earlier = new Date('2026-11-01T06:00:00.000Z');
    const earlierDue = new Date('2026-11-01T18:00:00.000Z');
    const seen = storedTour({
      sourceChannel: CHANNEL_ID as never,
      sourceSeenAt: earlier,
      sourceFreshUntil: earlierDue,
    });
    const unseen = storedTour({
      id: 2,
      externalId: 'kish-2',
      sourceChannel: CHANNEL_ID as never,
      sourceSeenAt: earlier,
      sourceFreshUntil: earlierDue,
    });
    const { consume } = build([seen, unseen]);
    const observedAt = new Date('2026-11-09T06:00:00.000Z');
    const freshUntil = new Date('2026-11-09T18:00:00.000Z');

    const result = await consume(
      ['kish-1'],
      {
        ...completeRun(),
        traversal: {
          complete: false,
          reasons: [CrawlIncompleteReason.PAGE_FAILED],
        },
      },
      { observedAt, freshUntil },
    );

    expect(seen).toMatchObject({
      sourceSeenAt: observedAt,
      sourceFreshUntil: freshUntil,
    });
    // Not seen by this run: its own evidence stands, and no absence counts.
    expect(unseen).toMatchObject({
      sourceSeenAt: earlier,
      sourceFreshUntil: earlierDue,
      sourceStatus: TourSourceStatus.ACTIVE,
    });
    expect(result.candidateRemoved).toBe(0);
  });

  it('decides content and lifecycle inside one flush', async () => {
    const tour = storedTour({ sourceChannel: CHANNEL_ID as never });
    const { consume, flush } = build([tour]);

    await consume([]);

    expect(flush).toHaveBeenCalledTimes(1);
  });
  describe('departures', () => {
    const day = (offset: number) => {
      const date = new Date();
      date.setUTCHours(0, 0, 0, 0);
      date.setUTCDate(date.getUTCDate() + offset);
      return date;
    };
    const row = (offset: number, over: Record<string, unknown> = {}) => ({
      departureDate: day(offset),
      soldOut: false,
      sourceStatus: TourSourceStatus.ACTIVE,
      sortOrder: 0,
      ...over,
    });
    const emitted = (...offsets: number[]): TourDepartureData[] =>
      offsets.map((offset, sortOrder) => ({
        departureDate: day(offset).toISOString(),
        sortOrder,
      }));
    const run = (
      stored: Record<string, unknown>[],
      departures: TourDepartureData[] | undefined,
      health = completeRun(),
      page: Partial<TourItemData> = {},
    ) => {
      const tour = storedTour({
        departureDate: (stored[0]?.departureDate as Date) ?? undefined,
      });
      const harness = build([tour], [], [], stored);
      return {
        ...harness,
        tour,
        result: harness.consume(
          ['kish-1'],
          health,
          {},
          undefined,
          departures,
          page,
        ),
      };
    };

    it('keeps one tour with a row per date, named after the next one', async () => {
      const { consume, persisted } = build([]);

      await consume(
        ['bali'],
        completeRun(),
        {},
        undefined,
        emitted(14, 7, 7, 21),
      );

      const tours = persisted.filter((entity) => entity.externalId);
      expect(tours).toHaveLength(1);
      expect(tours[0].departureDate).toEqual(day(7));
      expect(
        persisted
          .filter((entity) => 'soldOut' in entity)
          .map((departure) => departure.departureDate),
      ).toEqual([day(14), day(7), day(21)]);
    });

    it('adds nothing when the same dates come again', async () => {
      const { result, persisted } = run([row(7), row(14)], emitted(7, 14));

      expect((await result).unchanged).toBe(1);
      expect(persisted).toHaveLength(0);
    });

    it('removes a date the page dropped and moves the tour on', async () => {
      const stored = [row(7), row(14)];
      const { result, tour } = run(stored, emitted(14));

      expect((await result).updated).toBe(1);
      expect(stored[0].sourceStatus).toBe(TourSourceStatus.REMOVED);
      expect(stored[1].sourceStatus).toBe(TourSourceStatus.ACTIVE);
      expect(tour.departureDate).toEqual(day(14));
    });

    it.each([
      [
        'an incomplete run',
        emitted(14),
        {
          ...completeRun(),
          traversal: {
            complete: false,
            reasons: [CrawlIncompleteReason.PAGE_FAILED],
          },
        },
      ],
      ['a page with no parsed date', undefined, completeRun()],
    ])('removes nothing after %s', async (_label, departures, health) => {
      const stored = [row(7), row(14)];
      const { result, tour } = run(stored, departures, health);
      await result;

      expect(stored.map((departure) => departure.sourceStatus)).toEqual([
        TourSourceStatus.ACTIVE,
        TourSourceStatus.ACTIVE,
      ]);
      expect(tour.departureDate).toEqual(day(7));
    });

    it('records a departure the source marks full and prices', async () => {
      const stored = [row(7)];
      const { result } = run(stored, [
        {
          departureDate: day(7).toISOString(),
          capacityStatus: 'filled',
          priceAmount: 990,
          priceCurrency: 'USD',
          priceAddOnAmount: 149_900_000,
          priceAddOnCurrency: 'IRT',
        },
      ]);

      expect((await result).updated).toBe(1);
      expect(stored[0]).toMatchObject({
        soldOut: true,
        priceAmount: 990,
        priceCurrency: 'USD',
        priceAddOnAmount: 149_900_000,
        priceAddOnCurrency: 'IRT',
      });
    });

    const confirmed = {
      soldOutConfirmedAt: new Date('2026-08-20T10:00:00.000Z'),
    };

    it('never writes a flag the agency set, either way', async () => {
      const stored = [
        row(7, { soldOut: true, ...confirmed }),
        row(14, { soldOut: false, ...confirmed }),
      ];
      const [full, open] = emitted(7, 14);
      const { result } = run(stored, [
        { ...full, capacityStatus: 'available' },
        { ...open, capacityStatus: 'filled' },
      ]);

      expect((await result).unchanged).toBe(1);
      expect(stored.map((departure) => departure.soldOut)).toEqual([
        true,
        false,
      ]);
    });

    it('applies a page-level mark to every date not stated available', async () => {
      const stored = [row(7), row(14), row(21)];
      const [first, second, third] = emitted(7, 14, 21);
      await run(
        stored,
        [
          { ...first, capacityStatus: 'available' },
          second,
          { ...third, capacityStatus: 'unknown' },
        ],
        completeRun(),
        { capacityStatus: 'filled' },
      ).result;

      expect(stored.map((departure) => departure.soldOut)).toEqual([
        false,
        true,
        true,
      ]);
    });

    it('gives a new tour without a date one undated row', async () => {
      const { consume, persisted } = build([]);
      await consume(['bali'], completeRun(), {}, undefined, undefined, {
        departureDateRaw: 'هر هفته',
        capacityStatus: 'filled',
      });

      expect(persisted.filter((entity) => 'soldOut' in entity)).toMatchObject([
        { departureDate: null, departureDateRaw: 'هر هفته', soldOut: true },
      ]);
    });

    it.each([
      ['full when the agency marked the tour full', confirmed, true],
      ['as the page says when nobody did', {}, false],
    ])('starts the first real dates %s', async (_label, over, soldOut) => {
      const undated = undatedRow({ soldOut: true, seatCapacity: 4, ...over });
      const { result, persisted } = run([undated], emitted(7, 14));
      await result;

      expect(undated.sourceStatus).toBe(TourSourceStatus.REMOVED);
      const added = persisted.filter((entity) => 'soldOut' in entity);
      expect(added.map((departure) => departure.soldOut)).toEqual([
        soldOut,
        soldOut,
      ]);
      // A count entered for "some date" is not a count for each of them.
      expect(added.some((departure) => 'seatCapacity' in departure)).toBe(
        false,
      );
    });

    it('moves a single stated date instead of adding a second', async () => {
      const stored = [row(7)];
      const { result, tour, persisted } = run(
        stored,
        undefined,
        completeRun(),
        { departureDate: day(14).toISOString() },
      );
      await result;

      expect(stored[0].sourceStatus).toBe(TourSourceStatus.REMOVED);
      expect(persisted.filter((entity) => 'soldOut' in entity)).toHaveLength(1);
      expect(tour.departureDate).toEqual(day(14));
    });
  });

  /**
   * The change history (E1-13). What matters is not that rows appear, but
   * that they appear for exactly the outcomes an operator can act on, carry
   * the run that decided them, and never outlive a run that died.
   */
  describe('tour change history', () => {
    it('records a created tour against the committing job', async () => {
      const { consume, changes } = build([]);

      const result = await consume(['kish-1']);

      expect(result.created).toBe(1);
      expect(changes().map((change) => change.kind)).toEqual([
        TourChangeKind.CREATED,
      ]);
      expect(changes()[0].job).toEqual({ id: 11 });
      expect(changes()[0].tour).toMatchObject({ externalId: 'kish-1' });
    });

    it('records an update only when the content actually moved', async () => {
      const changed = storedTour({
        sourceChannel: CHANNEL_ID as never,
        title: 'Kish 2 nights',
      });
      const { consume, changes } = build([changed]);

      const result = await consume(['kish-1']);

      expect(result.updated).toBe(1);
      expect(changes().map((change) => change.kind)).toEqual([
        TourChangeKind.UPDATED,
      ]);
      expect(changes()[0].tour).toBe(changed);
    });

    it('records a restored tour that also changed as two facts', async () => {
      const tour = storedTour({
        sourceChannel: CHANNEL_ID as never,
        sourceStatus: TourSourceStatus.REMOVED,
        title: 'Kish 2 nights',
      });
      const { consume, changes } = build([tour]);

      await consume(['kish-1']);

      expect(changes().map((change) => change.kind)).toEqual([
        TourChangeKind.REACTIVATED,
        TourChangeKind.UPDATED,
      ]);
    });

    it.each([
      [TourSourceStatus.ACTIVE, TourChangeKind.MISSING_ONCE],
      [TourSourceStatus.CANDIDATE_REMOVED, TourChangeKind.REMOVED],
    ])(
      'records the %s → %s transition it just committed',
      async (from, kind) => {
        const tour = storedTour({
          sourceChannel: CHANNEL_ID as never,
          sourceStatus: from,
        });
        const { consume, changes } = build([tour]);

        await consume([]);

        expect(changes().map((change) => change.kind)).toEqual([kind]);
        expect(changes()[0].tour).toBe(tour);
      },
    );

    it('records nothing for an unchanged tour or a rejected item', async () => {
      const tour = storedTour({ sourceChannel: CHANNEL_ID as never });
      const { consume, changes } = build([tour]);

      const result = await consume(['kish-1', '']);

      expect(result.unchanged).toBe(1);
      expect(result.rejected).toBe(1);
      expect(changes()).toHaveLength(0);
    });

    it('records no absence an incomplete run never reconciled', async () => {
      const tour = storedTour({ sourceChannel: CHANNEL_ID as never });
      const { consume, changes } = build([tour]);

      await consume([], {
        ...completeRun(),
        traversal: {
          complete: false,
          reasons: [CrawlIncompleteReason.PAGE_FAILED],
        },
      });

      expect(tour.sourceStatus).toBe(TourSourceStatus.ACTIVE);
      expect(changes()).toHaveLength(0);
    });

    it('commits neither the event nor the transition when the run throws', async () => {
      const tour = storedTour({ sourceChannel: CHANNEL_ID as never });
      const { consume, tourRepository, flush, changes } = build([tour]);
      tourRepository.find.mockRejectedValue(new Error('connection lost'));

      await expect(consume(['kish-1', 'kish-2'])).rejects.toThrow(
        'connection lost',
      );

      // Staged beside the tour it describes, and never flushed: the event and
      // the tour mutation share one unit of work, so neither survives.
      expect(changes().map((change) => change.kind)).toEqual([
        TourChangeKind.CREATED,
      ]);
      expect(flush).not.toHaveBeenCalled();
    });

    it('adds nothing twice when the same job is processed again', async () => {
      const tour = storedTour({
        sourceChannel: CHANNEL_ID as never,
        sourceStatus: TourSourceStatus.CANDIDATE_REMOVED,
      });
      const { consume, changes, changeRepository } = build(
        [tour],
        [{ tour: { id: 1 }, kind: TourChangeKind.REACTIVATED }],
      );

      const result = await consume(['kish-1']);

      expect(changeRepository.find).toHaveBeenCalledWith({ job: 11 });
      expect(result.reactivated).toBe(1);
      expect(changes()).toHaveLength(0);
    });

    it('marks the run as one that recorded history at all', async () => {
      const { consume } = build([]);

      await expect(consume([])).resolves.toMatchObject({
        changesRecorded: true,
      });
    });
  });
});
