import { Injectable, Logger } from '@nestjs/common';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import {
  AgencyChannelType,
  WebsiteReviewStatus,
} from 'src/agency/agency.constants';
import { AgencyService } from 'src/agency/agency.service';
import { CrawlScheduleService } from 'src/crawler/scheduling/crawl-schedule.service';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { CrawlTargetService } from 'src/crawler/targets/crawl-target.service';
import { ExtractionRecipeEntity, RecipeStatus } from '../recipe/recipe.entity';
import { ExtractionRecipeService } from '../recipe/recipe.service';
import {
  AgencyWebsiteSetupState,
  AgencyWebsiteSetupView,
  SetupAgencyWebsiteCrawlDto,
} from './dtos/agency-website-setup.dto';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

/** Every recipe-driven agency crawl runs through the one generic executor. */
const AGENCY_SITE_KEY = 'agency-site';

/**
 * The schedule a freshly provisioned site starts on. Fixed here rather than
 * asked for during review: the reviewer is deciding about an address, not
 * tuning cadence, and the crawler page already owns advanced schedule editing.
 */
const DEFAULT_CRON = '0 */6 * * *';
const DEFAULT_TIMEZONE = 'Asia/Tehran';

/**
 * Composes an approved agency website into a running crawl (E1-9 + E4-8/E4-9).
 *
 * Before this existed, an operator did the same five things by hand on another
 * screen — retype the name, retype the URL, create the target, link the
 * channel, create and activate a recipe, then open a second modal to schedule
 * it — with every safeguard applied only where they happened to click. This
 * boundary performs the same composition, in an order chosen so a failure part
 * way through leaves a state the next attempt can finish, and re-checks the
 * three facts that must hold at the moment of writing rather than at render:
 *
 * - **consent is the agency's** (E4-8) — read here, never created or restored;
 * - **acceptance is ours** (E4-10) — enforced by `AgencyService.updateChannel`,
 *   composed rather than re-implemented, so the two cannot drift;
 * - **an address the agency moved never re-aims a live target** — a mismatch is
 *   reported as a named conflict for a human to resolve.
 *
 * It deliberately does not enqueue a crawl. Setting a site up and starting to
 * read from it are separable acts, and the enabled schedule (or an explicit
 * "run now") is what begins the second.
 */
@Injectable()
export class AgencyWebsiteSetupService {
  private readonly logger = new Logger(AgencyWebsiteSetupService.name);

  constructor(
    private readonly agencies: AgencyService,
    private readonly targets: CrawlTargetService,
    private readonly recipes: ExtractionRecipeService,
    private readonly schedules: CrawlScheduleService,
  ) {}

  /** The honest current state of one website channel, with what already exists. */
  async describe(channelId: number): Promise<AgencyWebsiteSetupView> {
    const channel = await this.getChannelOrThrow(channelId);
    return this.project(channel);
  }

  /**
   * Create everything missing between an approved website and a scheduled
   * crawl, and nothing that already exists.
   *
   * Order is the contract. The spec is validated first, so an unparseable
   * recipe cannot leave a target behind; the target is created before the link,
   * because linking is what the acceptance gate guards; the recipe is activated
   * before the schedule, because activation is what moves the target out of
   * `NOT_CONFIGURED` and a schedule pointing at an unrunnable target is a job
   * that fails at 3am instead of a form that fails now.
   */
  async setup(
    channelId: number,
    dto: SetupAgencyWebsiteCrawlDto,
  ): Promise<AgencyWebsiteSetupView> {
    const channel = await this.getChannelOrThrow(channelId);

    if (channel.type !== AgencyChannelType.WEBSITE) {
      throw new CodedBadRequestException(
        'extraction.setup.website_channel_only',
        'Crawl setup only applies to the website channel.',
      );
    }

    // Checked before eligibility, and reported in its own words. A moved
    // address resets the review, so a stale link almost always arrives wearing
    // "not approved yet" as well — and naming *that* would send the operator to
    // re-approve the new address, which does not resolve the mismatch and would
    // leave them looking at the same refusal afterwards.
    const linked = channel.crawlTarget;
    if (linked && linked.baseUrl !== channel.address) {
      throw new CodedConflictException(
        'extraction.setup.address_mismatch',
        'This website is already linked to a target with a different address. Review that link on the crawl page.',
      );
    }

    this.assertEligible(channel);

    // Validated before anything is created, so a bad spec costs nothing. The
    // same call the recipe store makes, so the two answers cannot disagree.
    this.recipes.validateSpec(dto.spec);

    const target = linked ?? (await this.createTarget(channel));

    if (!channel.crawlTarget) {
      // Through the agency service on purpose: it re-checks acceptance and owns
      // what linking means. Duplicating the check here would be a second gate
      // to keep in step with the first.
      await this.agencies.updateChannel(channel.id, {
        crawlTargetId: target.id,
      });
    }

    // One active version per target is the store's own invariant; a retry after
    // a partial setup must complete the schedule, not stack a second recipe.
    const active = await this.findActiveRecipe(target.id);
    if (!active) {
      // Provenance, in the register the column already uses ("hand-written
      // (M2 pilot)"): it is stored data that later renders verbatim in both
      // locales, so it must not be a Persian sentence the English UI repeats.
      const draft = await this.recipes.createDraft(
        target.id,
        dto.spec,
        dto.notes ?? 'hand-written, set up from agency website review',
      );
      await this.recipes.activate(draft.id);
    }

    // Created only when absent. An existing schedule is an operator's setting —
    // possibly a deliberate pause — and a repeated setup must not overwrite it.
    const schedule = await this.schedules.getByTarget(target.id);
    if (!schedule) {
      await this.schedules.upsert(target.id, {
        cron: DEFAULT_CRON,
        timezone: DEFAULT_TIMEZONE,
        enabled: true,
      });
    }

    this.logger.log(
      `Website channel ${channel.id} (agency ${channel.agency.id}) configured on crawl target ${target.id}.`,
    );

    return this.project(await this.getChannelOrThrow(channelId));
  }

  // --- internals --------------------------------------------------------

  private async getChannelOrThrow(id: number): Promise<AgencyChannelEntity> {
    const channel = await this.agencies.findChannelById(id);
    if (!channel) {
      throw new CodedNotFoundException(
        'extraction.channel.not_found',
        `Agency channel ${id} not found`,
        { id },
      );
    }
    return channel;
  }

  /**
   * The two facts that must hold at write time. Each refusal names the fact and
   * leaves it alone: consent belongs to the agency, and acceptance is a decision
   * an operator makes in the review section above this form.
   */
  private assertEligible(channel: AgencyChannelEntity): void {
    if (!channel.optIn) {
      throw new CodedConflictException(
        'extraction.setup.no_crawl_consent',
        'This agency has not granted crawl consent. Consent can only be recorded from the agency panel.',
      );
    }
    if (channel.reviewStatus !== WebsiteReviewStatus.APPROVED) {
      throw new CodedConflictException(
        'extraction.setup.website_not_approved',
        'This agency website has not been approved. Decide on the address first.',
      );
    }
  }

  private createTarget(
    channel: AgencyChannelEntity,
  ): Promise<CrawlTargetEntity> {
    return this.targets.create({
      siteKey: AGENCY_SITE_KEY,
      // The agency's own name and their own address — nothing retyped, so the
      // target cannot end up describing a different site than the one reviewed.
      name: channel.agency.name,
      baseUrl: channel.address,
      // The recipe executor reads public pages; a site needing a login is a
      // different conversation than this form is having.
      requiresAuth: false,
    });
  }

  private findActiveRecipe(
    targetId: number,
  ): Promise<ExtractionRecipeEntity | null> {
    return this.recipes.findOne({
      target: targetId,
      status: RecipeStatus.ACTIVE,
    });
  }

  /** State plus whatever exists, read fresh so a retry reports the real world. */
  private async project(
    channel: AgencyChannelEntity,
  ): Promise<AgencyWebsiteSetupView> {
    const base = {
      channelId: channel.id,
      agencyId: channel.agency.id,
      agencyName: channel.agency.name,
      url: channel.address,
      crawlConsent: channel.optIn,
      reviewStatus: channel.reviewStatus,
    };

    if (channel.type !== AgencyChannelType.WEBSITE) {
      return { ...base, state: AgencyWebsiteSetupState.NOT_WEBSITE };
    }

    const target = channel.crawlTarget;

    if (target && target.baseUrl !== channel.address) {
      return {
        ...base,
        state: AgencyWebsiteSetupState.STALE_LINK,
        target: this.targetView(target),
      };
    }

    // What exists outranks what blocks. Withdrawing consent or rejecting an
    // already-linked address does not unlink it (E4-10), so reporting the
    // blocker *instead of* the target would hide the crawl from the only person
    // who can stop it — and a rejection now stops the runs (§2.10) without
    // removing the link, which is still the thing to decide about.
    // `crawlConsent` and `reviewStatus` travel on every view, so the surface can
    // say both.
    if (!target) {
      if (!channel.optIn) {
        return { ...base, state: AgencyWebsiteSetupState.NO_CONSENT };
      }
      if (channel.reviewStatus === WebsiteReviewStatus.REJECTED) {
        return { ...base, state: AgencyWebsiteSetupState.REVIEW_REJECTED };
      }
      if (channel.reviewStatus !== WebsiteReviewStatus.APPROVED) {
        return { ...base, state: AgencyWebsiteSetupState.REVIEW_PENDING };
      }
      return { ...base, state: AgencyWebsiteSetupState.READY };
    }

    const active = await this.findActiveRecipe(target.id);
    const schedule = await this.schedules.getByTarget(target.id);

    return {
      ...base,
      state:
        active && schedule
          ? AgencyWebsiteSetupState.CONFIGURED
          : AgencyWebsiteSetupState.INCOMPLETE,
      target: this.targetView(target),
      activeRecipe: active
        ? { id: active.id, version: active.version, status: active.status }
        : undefined,
      schedule: schedule
        ? {
            cron: schedule.cron,
            timezone: schedule.timezone,
            enabled: schedule.enabled,
            nextRunAt: this.schedules.nextRunAt(schedule),
          }
        : undefined,
    };
  }

  private targetView(target: CrawlTargetEntity) {
    return {
      id: target.id,
      name: target.name,
      baseUrl: target.baseUrl,
      siteKey: target.siteKey,
      status: target.status,
    };
  }
}
