import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';

/** Lifecycle of one immutable recipe version (§7 of the engine design). */
export enum RecipeStatus {
  DRAFT = 'draft',
  /** Being scored by the M3 validation harness. */
  VALIDATING = 'validating',
  ACTIVE = 'active',
  REJECTED = 'rejected',
  RETIRED = 'retired',
}

/** Provenance of an AI-generated version (populated from M4 on). */
export interface RecipeGenerationMeta {
  model?: string;
  promptVersion?: string;
  tokens?: number;
  costUsd?: number;
  parentVersion?: number;
  trigger?: 'onboard' | 'repair';
  diffSummary?: string;
}

/** Validation-harness outcome for this version (populated from M3 on). */
export interface RecipeValidationMeta {
  sampleSize?: number;
  perFieldAccuracy?: Record<string, number>;
  gatePassed?: boolean;
  reviewedBy?: string;
  /** Per-field match/mismatch tallies behind the accuracy numbers. */
  perFieldDetail?: Record<string, unknown>;
  /** Gate breaches, e.g. "priceAmount 0.83 < 0.95 (10/12)". */
  gateFailures?: string[];
  /** Recipe fields the harness has no ground-truth mapping for (e.g. images). */
  skippedFields?: string[];
  /** Sampled pages the labeler failed on (excluded from scoring). */
  labelFailures?: number;
  /** Ground-truth model + what the run cost. */
  model?: string;
  costUsd?: number;
  validatedAt?: string;
}

/**
 * One immutable version of a site's extraction recipe. Activation is a
 * pointer flip (exactly one ACTIVE version per target), so rollback is the
 * same flip backwards and every historical spec stays reviewable/diffable.
 * M2 versions are hand-written; M4 adds AI generation metadata.
 */
@Entity()
@Unique({ properties: ['target', 'version'] })
export class ExtractionRecipeEntity extends BaseEntity {
  @ManyToOne(() => CrawlTargetEntity)
  @Index()
  target: CrawlTargetEntity;

  /** Monotonic per target; specs are never edited in place. */
  @Property()
  version: number;

  @Enum({ items: () => RecipeStatus, default: RecipeStatus.DRAFT })
  status: RecipeStatus = RecipeStatus.DRAFT;

  /** The recipe DSL document (validated by `recipeSchema` before persist). */
  @Property({ type: 'json' })
  spec: Record<string, unknown>;

  /** DSL vocabulary version the spec was written against. */
  @Property({ default: 1 })
  engineVersion: number = 1;

  /** Free-form provenance, e.g. "hand-written (M2 pilot)". */
  @Property({ nullable: true })
  notes?: string;

  @Property({ type: 'json', nullable: true })
  generation?: RecipeGenerationMeta;

  @Property({ type: 'json', nullable: true })
  validation?: RecipeValidationMeta;
}
