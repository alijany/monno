import { BadRequestException } from '@nestjs/common';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import {
  AgencyChannelType,
  WebsiteReviewStatus,
} from 'src/agency/agency.constants';
import { CrawlTargetStatus } from 'src/crawler/crawler.constants';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { RecipeStatus } from '../recipe/recipe.entity';
import { AgencyWebsiteSetupService } from './agency-website-setup.service';
import { AgencyWebsiteSetupState } from './dtos/agency-website-setup.dto';

/**
 * The composition, not its parts. Each collaborator is already tested where it
 * lives; what has no other home is the order and the refusals — that an
 * ineligible or unparseable request leaves *nothing* behind, that a retry
 * finishes a half-built setup instead of stacking a second one, and that
 * setting a site up never starts reading from it.
 */
describe('AgencyWebsiteSetupService', () => {
  const SPEC = { engineVersion: 1, engine: 'http' } as Record<string, unknown>;

  function channel(overrides: Partial<AgencyChannelEntity> = {}) {
    return {
      id: 11,
      type: AgencyChannelType.WEBSITE,
      address: 'https://namigasht.com',
      optIn: true,
      reviewStatus: WebsiteReviewStatus.APPROVED,
      agency: { id: 3, name: 'نامی گشت' },
      crawlTarget: undefined,
      ...overrides,
    } as AgencyChannelEntity;
  }

  function target(overrides: Partial<CrawlTargetEntity> = {}) {
    return {
      id: 42,
      siteKey: 'agency-site',
      name: 'نامی گشت',
      baseUrl: 'https://namigasht.com',
      status: CrawlTargetStatus.READY,
      ...overrides,
    } as CrawlTargetEntity;
  }

  /**
   * A fake with just enough memory to answer "was this created twice?" — the
   * question every idempotency case below is really asking.
   */
  function build({
    row = channel(),
    created = target(),
    activeRecipe = null as {
      id: number;
      version: number;
      status: RecipeStatus;
    } | null,
    schedule = null as {
      cron: string;
      timezone: string;
      enabled: boolean;
    } | null,
    specValid = true,
  } = {}) {
    const agencies = {
      findChannelById: jest.fn(async () => row),
      updateChannel: jest.fn(
        async (_id: number, dto: { crawlTargetId: number }) => {
          row.crawlTarget = {
            ...created,
            id: dto.crawlTargetId,
          } as CrawlTargetEntity;
          return row;
        },
      ),
    };

    const targets = {
      create: jest.fn(async () => {
        row.crawlTarget = undefined;
        return created;
      }),
    };

    const recipes = {
      validateSpec: jest.fn(() => {
        if (!specValid)
          throw new BadRequestException('Recipe spec failed DSL validation');
        return SPEC;
      }),
      findOne: jest.fn(async () => activeRecipe),
      createDraft: jest.fn(async () => {
        activeRecipe = { id: 7, version: 1, status: RecipeStatus.DRAFT };
        return activeRecipe;
      }),
      activate: jest.fn(async () => {
        activeRecipe = { id: 7, version: 1, status: RecipeStatus.ACTIVE };
        return activeRecipe;
      }),
    };

    const schedules = {
      getByTarget: jest.fn(async () => schedule),
      upsert: jest.fn(
        async (
          _targetId: number,
          dto: { cron: string; timezone?: string; enabled?: boolean },
        ) => {
          schedule = {
            cron: dto.cron,
            timezone: dto.timezone ?? 'UTC',
            enabled: !!dto.enabled,
          };
          return schedule;
        },
      ),
      nextRunAt: jest.fn(() => new Date('2026-08-17T12:00:00.000Z')),
      runNow: jest.fn(),
    };

    const service = new AgencyWebsiteSetupService(
      agencies as never,
      targets as never,
      recipes as never,
      schedules as never,
    );

    return { service, agencies, targets, recipes, schedules, row };
  }

  function expectNothingCreated(fixture: ReturnType<typeof build>) {
    expect(fixture.targets.create).not.toHaveBeenCalled();
    expect(fixture.agencies.updateChannel).not.toHaveBeenCalled();
    expect(fixture.recipes.createDraft).not.toHaveBeenCalled();
    expect(fixture.schedules.upsert).not.toHaveBeenCalled();
  }

  it('provisions target, link, active recipe and enabled schedule — and no crawl', async () => {
    const fixture = build();

    const view = await fixture.service.setup(11, { spec: SPEC });

    expect(fixture.targets.create).toHaveBeenCalledTimes(1);
    expect(fixture.targets.create).toHaveBeenCalledWith({
      siteKey: 'agency-site',
      name: 'نامی گشت',
      baseUrl: 'https://namigasht.com',
      requiresAuth: false,
    });
    expect(fixture.agencies.updateChannel).toHaveBeenCalledWith(11, {
      crawlTargetId: 42,
    });
    expect(fixture.recipes.createDraft).toHaveBeenCalledTimes(1);
    expect(fixture.recipes.activate).toHaveBeenCalledWith(7);
    expect(fixture.schedules.upsert).toHaveBeenCalledWith(42, {
      cron: '0 */6 * * *',
      timezone: 'Asia/Tehran',
      enabled: true,
    });
    // Setting a site up and starting to read from it stay separable acts.
    expect(fixture.schedules.runNow).not.toHaveBeenCalled();
    expect(view.state).toBe(AgencyWebsiteSetupState.CONFIGURED);
    expect(view.schedule).toEqual({
      cron: '0 */6 * * *',
      timezone: 'Asia/Tehran',
      enabled: true,
      nextRunAt: new Date('2026-08-17T12:00:00.000Z'),
    });
  });

  it('validates the spec before creating anything', async () => {
    const fixture = build({ specValid: false });

    await expect(
      fixture.service.setup(11, { spec: {} }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expectNothingCreated(fixture);
  });

  it('refuses a website nobody has reviewed, without touching the review', async () => {
    const fixture = build({
      row: channel({ reviewStatus: WebsiteReviewStatus.PENDING }),
    });

    await expect(
      fixture.service.setup(11, { spec: SPEC }),
    ).rejects.toMatchObject({ code: 'extraction.setup.website_not_approved' });
    expectNothingCreated(fixture);
    expect(fixture.row.reviewStatus).toBe(WebsiteReviewStatus.PENDING);
  });

  it('refuses a rejected website', async () => {
    const fixture = build({
      row: channel({ reviewStatus: WebsiteReviewStatus.REJECTED }),
    });

    await expect(
      fixture.service.setup(11, { spec: SPEC }),
    ).rejects.toMatchObject({ code: 'extraction.setup.website_not_approved' });
    expectNothingCreated(fixture);
  });

  it('refuses a website without consent, and never restores it', async () => {
    const fixture = build({ row: channel({ optIn: false }) });

    await expect(
      fixture.service.setup(11, { spec: SPEC }),
    ).rejects.toMatchObject({ code: 'extraction.setup.no_crawl_consent' });
    expectNothingCreated(fixture);
    expect(fixture.row.optIn).toBe(false);
  });

  it('refuses a channel that is not a website', async () => {
    const fixture = build({
      row: channel({ type: AgencyChannelType.INSTAGRAM }),
    });

    await expect(
      fixture.service.setup(11, { spec: SPEC }),
    ).rejects.toMatchObject({ code: 'extraction.setup.website_channel_only' });
    expectNothingCreated(fixture);
  });

  it('refuses a stale link rather than re-aiming the target', async () => {
    const stale = target({ baseUrl: 'https://old-address.com' });
    const fixture = build({ row: channel({ crawlTarget: stale }) });

    await expect(
      fixture.service.setup(11, { spec: SPEC }),
    ).rejects.toMatchObject({ code: 'extraction.setup.address_mismatch' });
    expectNothingCreated(fixture);
    expect(stale.baseUrl).toBe('https://old-address.com');
  });

  it('names the stale link, not the review the address change reset', async () => {
    // Moving an address resets the review, so both facts are true at once.
    // Reporting "not approved" would send the operator to re-approve the new
    // address — which does not clear the mismatch they would then hit again.
    const fixture = build({
      row: channel({
        reviewStatus: WebsiteReviewStatus.PENDING,
        crawlTarget: target({ baseUrl: 'https://old-address.com' }),
      }),
    });

    await expect(fixture.service.setup(11, { spec: SPEC })).rejects.toThrow(
      /different address/,
    );
    expectNothingCreated(fixture);
  });

  it('reports a stale link ahead of everything else it could be', async () => {
    const fixture = build({
      row: channel({
        crawlTarget: target({ baseUrl: 'https://old-address.com' }),
      }),
    });

    const view = await fixture.service.describe(11);

    expect(view.state).toBe(AgencyWebsiteSetupState.STALE_LINK);
    expect(view.target?.baseUrl).toBe('https://old-address.com');
  });

  it('is a no-op on repeat: no second target, link, recipe or schedule', async () => {
    const fixture = build({
      row: channel({ crawlTarget: target() }),
      activeRecipe: { id: 7, version: 1, status: RecipeStatus.ACTIVE },
      schedule: { cron: '0 */6 * * *', timezone: 'Asia/Tehran', enabled: true },
    });

    const view = await fixture.service.setup(11, { spec: SPEC });

    expectNothingCreated(fixture);
    expect(view.state).toBe(AgencyWebsiteSetupState.CONFIGURED);
    expect(view.target?.id).toBe(42);
    expect(view.activeRecipe?.id).toBe(7);
  });

  it('completes a partial setup instead of duplicating what exists', async () => {
    // Target linked and recipe active, but the schedule never landed.
    const fixture = build({
      row: channel({ crawlTarget: target() }),
      activeRecipe: { id: 7, version: 1, status: RecipeStatus.ACTIVE },
    });

    const view = await fixture.service.setup(11, { spec: SPEC });

    expect(fixture.targets.create).not.toHaveBeenCalled();
    expect(fixture.recipes.createDraft).not.toHaveBeenCalled();
    expect(fixture.schedules.upsert).toHaveBeenCalledTimes(1);
    expect(view.state).toBe(AgencyWebsiteSetupState.CONFIGURED);
  });

  it('leaves an operator-edited schedule alone', async () => {
    const fixture = build({
      row: channel({ crawlTarget: target() }),
      activeRecipe: { id: 7, version: 1, status: RecipeStatus.ACTIVE },
      // Deliberately paused on the crawler page after setup.
      schedule: { cron: '0 3 * * *', timezone: 'Asia/Tehran', enabled: false },
    });

    const view = await fixture.service.setup(11, { spec: SPEC });

    expect(fixture.schedules.upsert).not.toHaveBeenCalled();
    expect(view.schedule).toMatchObject({ cron: '0 3 * * *', enabled: false });
  });

  it('keeps reporting a configured target after consent is withdrawn', async () => {
    // Withdrawal does not unlink (E4-10); hiding the target behind the blocker
    // would conceal a live crawl from the only person who can stop it.
    const fixture = build({
      row: channel({ optIn: false, crawlTarget: target() }),
      activeRecipe: { id: 7, version: 1, status: RecipeStatus.ACTIVE },
      schedule: { cron: '0 */6 * * *', timezone: 'Asia/Tehran', enabled: true },
    });

    const view = await fixture.service.describe(11);

    expect(view.state).toBe(AgencyWebsiteSetupState.CONFIGURED);
    expect(view.crawlConsent).toBe(false);
    expect(view.target?.id).toBe(42);
  });

  it('describes an approved, unconfigured website as ready for a recipe', async () => {
    const fixture = build();

    const view = await fixture.service.describe(11);

    expect(view.state).toBe(AgencyWebsiteSetupState.READY);
    expect(view.url).toBe('https://namigasht.com');
    expect(view.agencyName).toBe('نامی گشت');
  });

  it('404s an unknown channel', async () => {
    const fixture = build();
    fixture.agencies.findChannelById.mockResolvedValueOnce(
      null as unknown as AgencyChannelEntity,
    );

    await expect(fixture.service.describe(999)).rejects.toMatchObject({
      code: 'extraction.channel.not_found',
      status: 404,
    });
  });
});
