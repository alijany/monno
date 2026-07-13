/**
 * Dev harness for authoring/verifying recipes against a live site without
 * the queue/DB/sink stack — the executor gets a plain fetch client and the
 * result (items + health report) is printed as JSON.
 *
 * Usage (from apps/core-api):
 *   pnpm exec ts-node -r tsconfig-paths/register \
 *     src/extraction/tools/run-recipe.ts \
 *     src/extraction/recipes/mahbantour.recipe.json https://www.mahbantour.com [maxUrls]
 */
import { readFileSync } from 'fs';
import { Agent } from 'https';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { CheerioFetchClient } from 'src/crawler/providers/cheerio/cheerio-fetch.helper';
import { parseRecipe } from '../recipe/recipe.schema';
import { RecipeExecutor } from '../executor/recipe-executor';

async function main(): Promise<void> {
  const [recipePath, baseUrl, maxUrlsArg] = process.argv.slice(2);
  if (!recipePath || !baseUrl) {
    console.error('Usage: run-recipe.ts <recipe.json> <baseUrl> [maxUrls]');
    process.exit(1);
  }

  const recipe = parseRecipe(JSON.parse(readFileSync(recipePath, 'utf8')));
  const fetchClient = new CheerioFetchClient(
    new HttpService(),
    new ConfigService(),
  );
  const fetchOpts = {
    headers: recipe.http.headers,
    httpsAgent: recipe.http.insecureTls
      ? new Agent({ rejectUnauthorized: false })
      : undefined,
  };

  const executor = new RecipeExecutor(
    { fetch: (url) => fetchClient.fetch(url, fetchOpts) },
    recipe,
    {
      baseUrl,
      maxUrls: maxUrlsArg ? Number(maxUrlsArg) : undefined,
      recordStep: async (step) => {
        console.error(
          `[${step.level ?? 'info'}] ${step.name} ${step.url ?? ''} ${
            step.info ?? ''
          }`,
        );
      },
    },
  );

  const started = Date.now();
  const { items, health } = await executor.run();
  console.log(
    JSON.stringify({ elapsedMs: Date.now() - started, health, items }, null, 2),
  );
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
