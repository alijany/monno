import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import {
  EXTRACTION_AI_QUEUE,
  VALIDATE_RECIPE_JOB,
} from '../extraction.constants';
import {
  RecipeValidationService,
  ValidateRecipeOptions,
} from './validation.service';

export interface ValidateRecipeJobData extends ValidateRecipeOptions {
  recipeId: number;
}

/**
 * Validation runs ride the dedicated `extraction-ai` queue (§9.3): a run
 * crawls a page sample and makes one LLM call per page, so it must never
 * contend with crawl throughput or block an HTTP request. The outcome lands
 * on the recipe row (`validation` meta + status flip) — clients poll the
 * recipe, not the job.
 */
@Processor(EXTRACTION_AI_QUEUE)
export class RecipeValidationProcessor {
  private readonly logger = new Logger(RecipeValidationProcessor.name);

  constructor(
    // Required by @CreateRequestContext to create the EM fork.
    private readonly orm: MikroORM,
    private readonly validationService: RecipeValidationService,
  ) {}

  @Process(VALIDATE_RECIPE_JOB)
  @CreateRequestContext()
  async handleValidation(job: Job<ValidateRecipeJobData>): Promise<void> {
    const { recipeId, ...opts } = job.data;
    this.logger.log(`Validating recipe ${recipeId} (job ${job.id})`);
    try {
      const result = await this.validationService.validateRecipe(
        recipeId,
        opts,
      );
      this.logger.log(
        `Recipe ${recipeId} validation done: gate ${
          result.meta.gatePassed ? 'PASSED' : 'FAILED'
        } (${result.meta.sampleSize} samples)`,
      );
    } catch (err) {
      this.logger.error(
        `Recipe ${recipeId} validation failed: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      throw err;
    }
  }
}
