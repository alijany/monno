import {
  IsNotEmptyObject,
  IsObject,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import { CrawlTargetStatus } from 'src/crawler/crawler.constants';
import { WebsiteReviewStatus } from 'src/agency/agency.constants';
import { RecipeStatus } from '../../recipe/recipe.entity';

/**
 * Everything the admin supplies to configure crawling for an approved website.
 *
 * Only the recipe: the site key, name, and base URL are derived from facts the
 * system already holds, because asking an operator to retype an address the
 * agency gave us is how a crawler ends up aimed somewhere nobody approved.
 */
export class SetupAgencyWebsiteCrawlDto {
  /** Untrusted — validated against the recipe DSL before anything is created. */
  @IsObject()
  @IsNotEmptyObject()
  spec: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  notes?: string;
}

/**
 * Where one website stands on the road from "an agency told us their address"
 * to "a crawler runs against it on a schedule".
 *
 * Named states rather than a bag of booleans: every one of them has a different
 * next move, and three of them (`no-consent`, `review-pending`,
 * `review-rejected`) are facts this boundary may report but must never change.
 */
export enum AgencyWebsiteSetupState {
  /** Not a website channel at all — nothing here applies. */
  NOT_WEBSITE = 'not-website',
  /** The agency has not granted, or has withdrawn, permission to read the site. */
  NO_CONSENT = 'no-consent',
  /** Nobody has decided about this address yet. */
  REVIEW_PENDING = 'review-pending',
  /** An operator rejected this address. */
  REVIEW_REJECTED = 'review-rejected',
  /** Approved and consented, with nothing configured yet — the setup form. */
  READY = 'ready',
  /** Some pieces exist and some do not; POSTing again completes the rest. */
  INCOMPLETE = 'incomplete',
  /** Target, active recipe, and schedule all present. */
  CONFIGURED = 'configured',
  /**
   * A target is linked, but it points somewhere other than the address the
   * agency currently claims. Recovery is an operator decision, never automatic.
   */
  STALE_LINK = 'stale-link',
}

export interface AgencyWebsiteSetupTargetView {
  id: number;
  name: string;
  baseUrl: string;
  siteKey: string;
  status: CrawlTargetStatus;
}

export interface AgencyWebsiteSetupRecipeView {
  id: number;
  version: number;
  status: RecipeStatus;
}

export interface AgencyWebsiteSetupScheduleView {
  cron: string;
  timezone: string;
  enabled: boolean;
  nextRunAt?: Date;
}

/** What the review modal renders: the state, plus whatever already exists. */
export interface AgencyWebsiteSetupView {
  state: AgencyWebsiteSetupState;
  channelId: number;
  agencyId: number;
  agencyName: string;
  url: string;
  crawlConsent: boolean;
  reviewStatus: WebsiteReviewStatus;
  target?: AgencyWebsiteSetupTargetView;
  activeRecipe?: AgencyWebsiteSetupRecipeView;
  schedule?: AgencyWebsiteSetupScheduleView;
}
