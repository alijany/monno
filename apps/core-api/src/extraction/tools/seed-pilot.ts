/**
 * Dev harness: seed one pilot agency (agency + opted-in website channel +
 * crawl target + activated recipe) and run a bounded crawl job through the
 * real queue/provider/sink stack — the end-to-end proof for M2.
 *
 * Usage (from apps/core-api, DB + Redis up):
 *   pnpm exec ts-node -r tsconfig-paths/register \
 *     src/extraction/tools/seed-pilot.ts \
 *     <name> <baseUrl> <recipe.json> [maxUrls]
 */
import { readFileSync } from 'fs';
import { MikroORM, RequestContext } from '@mikro-orm/core';
import { NestFactory } from '@nestjs/core';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyChannelType, AgencyStatus } from 'src/agency/agency.constants';
import { AppModule } from 'src/app.module';
import {
  CrawlJobStatus,
  CrawlTargetStatus,
} from 'src/crawler/crawler.constants';
import { CrawlJobEntity } from 'src/crawler/jobs/crawl-job.entity';
import { CrawlJobService } from 'src/crawler/jobs/crawl-job.service';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';
import { TourEntity } from 'src/tour/tour.entity';
import { AGENCY_SITE_KEY } from '../extraction.constants';
import { ExtractionRecipeService } from '../recipe/recipe.service';

async function main(): Promise<void> {
  const [name, baseUrl, recipePath, maxUrlsArg] = process.argv.slice(2);
  if (!name || !baseUrl || !recipePath) {
    console.error(
      'Usage: seed-pilot.ts <name> <baseUrl> <recipe.json> [maxUrls]',
    );
    process.exit(1);
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });
  const orm = app.get(MikroORM);
  const em = orm.em.fork();

  // Agency + opted-in website channel + crawl target (idempotent by name).
  let target = await em.findOne(CrawlTargetEntity, { name });
  if (!target) {
    target = em.create(CrawlTargetEntity, {
      siteKey: AGENCY_SITE_KEY,
      name,
      baseUrl,
      status: CrawlTargetStatus.READY,
      requiresAuth: false,
    });
    const agency = em.create(AgencyEntity, {
      name: `${name} (pilot)`,
      status: AgencyStatus.ACTIVE,
    });
    em.create(AgencyChannelEntity, {
      agency,
      type: AgencyChannelType.WEBSITE,
      address: baseUrl,
      optIn: true,
      consentAt: new Date(),
      crawlTarget: target,
    });
    await em.flush();
    console.log(`Seeded agency+channel+target "${name}" (target ${target.id})`);
  } else {
    console.log(`Target "${name}" already seeded (target ${target.id})`);
  }

  // Store + activate the hand-written recipe (validated by the DSL schema),
  // then enqueue a real crawl job through the queue -> provider -> sink.
  // Services run inside a RequestContext, as they would per HTTP request.
  const job = await RequestContext.create(orm.em, async () => {
    const recipeService = app.get(ExtractionRecipeService);
    const spec = JSON.parse(readFileSync(recipePath, 'utf8'));
    const draft = await recipeService.createDraft(
      target.id,
      spec,
      'hand-written (M2 pilot)',
    );
    await recipeService.activate(draft.id);
    console.log(`Recipe v${draft.version} activated for target ${target.id}`);

    const jobService = app.get(CrawlJobService);
    return jobService.enqueue(target.id, {
      params: maxUrlsArg ? { maxUrls: Number(maxUrlsArg) } : {},
    });
  });
  console.log(`Enqueued crawl job ${job.id}; waiting...`);

  const deadline = Date.now() + 10 * 60_000;
  for (;;) {
    await new Promise((r) => setTimeout(r, 3000));
    const fresh = await orm.em.fork().findOne(CrawlJobEntity, { id: job.id });
    if (
      fresh?.status === CrawlJobStatus.COMPLETED ||
      fresh?.status === CrawlJobStatus.FAILED
    ) {
      console.log(`Job ${job.id} ${fresh.status}`);
      console.log(JSON.stringify(fresh.stats, null, 2));
      if (fresh.error) console.log('error:', fresh.error);
      break;
    }
    if (Date.now() > deadline) {
      console.log('Timed out waiting for job');
      break;
    }
  }

  const tourEm = orm.em.fork();
  const tours = await tourEm.find(TourEntity, {}, { limit: 5 });
  const count = await tourEm.count(TourEntity, {});
  console.log(`Tours in DB: ${count}. Sample:`);
  for (const tour of tours) {
    console.log(
      JSON.stringify({
        id: tour.id,
        externalId: tour.externalId,
        title: tour.title,
        priceAmount: tour.priceAmount,
        departureDate: tour.departureDate,
        nights: tour.nights,
        destination: tour.destination,
        capacityStatus: tour.capacityStatus,
        fingerprint: tour.fingerprint,
        images: tour.images?.length,
      }),
    );
  }

  await app.close();
  process.exit(0);
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
