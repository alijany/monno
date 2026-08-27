import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { BadRequestException, Injectable } from '@nestjs/common';
import { CrawlTargetStatus } from 'src/crawler/crawler.constants';
import { CrawlTargetService } from 'src/crawler/targets/crawl-target.service';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { ZodError } from 'zod';
import { ExtractionRecipeEntity, RecipeStatus } from './recipe.entity';
import { parseRecipe } from './recipe.schema';
import { Recipe } from './recipe.types';
import { CodedNotFoundException } from 'src/libs/error/error.exception.coded';

/**
 * Versioned recipe store (§7): specs are immutable rows; exactly one ACTIVE
 * version per target, flipped atomically on activation so rollback is the
 * same flip backwards.
 */
@Injectable()
export class ExtractionRecipeService extends BaseRepositoryService<ExtractionRecipeEntity> {
  constructor(
    @InjectRepository(ExtractionRecipeEntity)
    protected repository: EntityRepository<ExtractionRecipeEntity>,
    private readonly targetService: CrawlTargetService,
  ) {
    super(repository);
  }

  list(targetId?: number): Promise<ExtractionRecipeEntity[]> {
    return this.repository.find(targetId ? { target: targetId } : {}, {
      orderBy: { target: 'asc', version: 'desc' },
    });
  }

  async getByIdOrThrow(id: number): Promise<ExtractionRecipeEntity> {
    const recipe = await this.repository.findOne(
      { id },
      { populate: ['target'] },
    );
    if (!recipe) {
      throw new CodedNotFoundException(
        'extraction.recipe.not_found',
        `Recipe ${id} not found`,
        { id },
      );
    }
    return recipe;
  }

  /**
   * Validate a spec against the DSL schema and store it as the target's next
   * draft version. Invalid specs are rejected with per-path zod issues —
   * nothing unparseable ever reaches the executor.
   */
  async createDraft(
    targetId: number,
    spec: unknown,
    notes?: string,
  ): Promise<ExtractionRecipeEntity> {
    const target = await this.targetService.getByIdOrThrow(targetId);
    const parsed = this.validateSpec(spec);

    const [latest] = await this.repository.find(
      { target: targetId },
      { orderBy: { version: 'desc' }, limit: 1 },
    );
    const recipe = this.repository.create({
      target,
      version: (latest?.version ?? 0) + 1,
      status: RecipeStatus.DRAFT,
      // Persist the normalized form (defaults applied) so the stored spec is
      // exactly what the executor will run.
      spec: parsed as unknown as Record<string, unknown>,
      engineVersion: parsed.engineVersion,
      notes,
    });
    await this.repository.getEntityManager().persistAndFlush(recipe);
    return recipe;
  }

  /**
   * Pointer flip: retire the current ACTIVE version, activate this one.
   *
   * Also configures the target. `NOT_CONFIGURED` is a target's default and, up
   * to now, nothing ever cleared it — so it meant nothing, and a target linked
   * without a recipe was indistinguishable from a working one until a crawl ran
   * and {@link getActiveForTarget} threw mid-job. Activating the first recipe is
   * exactly the moment "registered" becomes "runnable", so that is where the
   * status moves. `RUNNING`/`ERROR`/`READY` are the job processor's to own and
   * are left alone: they report what happened, not what exists.
   */
  async activate(id: number): Promise<ExtractionRecipeEntity> {
    const recipe = await this.getByIdOrThrow(id);
    if (recipe.status === RecipeStatus.ACTIVE) return recipe;

    const current = await this.repository.find({
      target: recipe.target.id,
      status: RecipeStatus.ACTIVE,
    });
    for (const active of current) active.status = RecipeStatus.RETIRED;
    recipe.status = RecipeStatus.ACTIVE;

    if (recipe.target.status === CrawlTargetStatus.NOT_CONFIGURED) {
      recipe.target.status = CrawlTargetStatus.READY;
    }

    await this.repository.getEntityManager().flush();
    return recipe;
  }

  /** The version the executor runs for a target; throws when none is live. */
  async getActiveForTarget(targetId: number): Promise<ExtractionRecipeEntity> {
    const recipe = await this.repository.findOne({
      target: targetId,
      status: RecipeStatus.ACTIVE,
    });
    if (!recipe) {
      throw new CodedNotFoundException(
        'extraction.recipe.none_active',
        `Crawl target ${targetId} has no active extraction recipe — create and activate one first.`,
        { targetId },
      );
    }
    return recipe;
  }

  validateSpec(spec: unknown): Recipe {
    try {
      return parseRecipe(spec);
    } catch (err) {
      if (err instanceof ZodError) {
        throw new BadRequestException({
          code: 'extraction.recipe.invalid_spec',
          message: 'Recipe spec failed DSL validation',
          issues: err.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        });
      }
      throw err;
    }
  }
}
