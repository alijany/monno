/**
 * Dev harness for the M3 validation pipeline, calling the real
 * `RecipeValidationService` (live crawl -> LLM ground truth -> gate scoring
 * -> regression-set persistence) without going through the queue/HTTP stack.
 *
 * Usage (from apps/core-api, DB + Redis up, OPENROUTER_API_KEY set):
 *   pnpm exec ts-node -r tsconfig-paths/register \
 *     src/extraction/tools/validate-recipe.ts <recipeId> [sampleSize] [maxUrls] [model]
 *
 * Regression replay against the stored sample set (no AI cost):
 *   ... validate-recipe.ts regression <recipeId>
 */
import { MikroORM, RequestContext } from '@mikro-orm/core';
import { NestFactory } from '@nestjs/core';
import { AppModule } from 'src/app.module';
import { RecipeValidationService } from '../validation/validation.service';

async function main(): Promise<void> {
  // The OpenRouter SDK can emit a duplicate rejection for an aborted stream
  // *outside* the awaited call path; the service already handles the awaited
  // failure, so don't let the stray copy kill the run.
  process.on('unhandledRejection', (reason) => {
    console.error('[unhandled rejection]', reason);
  });

  const args = process.argv.slice(2);
  const regression = args[0] === 'regression';
  const [recipeIdArg, sampleSizeArg, maxUrlsArg, modelArg] = regression
    ? args.slice(1)
    : args;
  const recipeId = Number(recipeIdArg);
  if (!Number.isInteger(recipeId)) {
    console.error(
      'Usage: validate-recipe.ts <recipeId> [sampleSize] [maxUrls] [model]\n' +
        '       validate-recipe.ts regression <recipeId>',
    );
    process.exit(1);
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  const orm = app.get(MikroORM);
  const service = app.get(RecipeValidationService);

  const result = await RequestContext.create(orm.em, () =>
    regression
      ? service.runRegression(recipeId)
      : service.validateRecipe(recipeId, {
          sampleSize: sampleSizeArg ? Number(sampleSizeArg) : undefined,
          maxUrls: maxUrlsArg ? Number(maxUrlsArg) : undefined,
          model: modelArg,
        }),
  );
  console.log(JSON.stringify(result, null, 2));

  await app.close();
  process.exit(0);
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
