import { MikroOrmModule } from '@mikro-orm/nestjs';
import { HttpModule } from '@nestjs/axios';
import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { AiModule } from 'src/ai/ai.module';
import { CrawlerModule } from 'src/crawler/crawler.module';
import { S3StorageModule } from 'src/storage/s3-storage.module';
import { EXTRACTION_AI_QUEUE } from './extraction.constants';
import { ExtractionCrawlRegistration } from './extraction.registration';
import { RecipeCrawlerProvider } from './executor/recipe-crawler.provider';
import { AgencySiteCrawlGate } from './provisioning/agency-site.crawl-gate';
import { AgencyWebsiteSetupController } from './provisioning/agency-website-setup.controller';
import { AgencyWebsiteSetupService } from './provisioning/agency-website-setup.service';
import { ExtractionRecipeController } from './recipe/recipe.controller';
import { ExtractionRecipeEntity } from './recipe/recipe.entity';
import { ExtractionRecipeService } from './recipe/recipe.service';
import { SiteSampleEntity } from './validation/site-sample.entity';
import { RecipeValidationProcessor } from './validation/validation.processor';
import { RecipeValidationService } from './validation/validation.service';

/**
 * Recipe-based website extraction (docs/engine/e1-extraction-engine.md).
 *
 * M2: the Recipe DSL (zod schema), the whitelisted transform library, the
 * versioned recipe store + admin API, and the `RecipeCrawlerProvider`
 * executor registered under the `agency-site` siteKey.
 *
 * M3: the validation harness — LLM ground-truth labeling (AiModule),
 * field-by-field E1-3 gate scoring, and the per-site regression set
 * (`SiteSampleEntity`, snapshots in object storage) — running as jobs on the
 * dedicated `extraction-ai` queue that M4/M5 generation/repair will share.
 */
@Module({
  imports: [
    BullModule.registerQueue({ name: EXTRACTION_AI_QUEUE }),
    MikroOrmModule.forFeature([ExtractionRecipeEntity, SiteSampleEntity]),
    HttpModule,
    CrawlerModule,
    AiModule,
    S3StorageModule,
    // One-way: nothing under agency/ knows about extraction, so provisioning
    // can read consent and record a link without a module cycle.
    AgencyModule,
  ],
  controllers: [ExtractionRecipeController, AgencyWebsiteSetupController],
  providers: [
    ExtractionRecipeService,
    AgencyWebsiteSetupService,
    AgencySiteCrawlGate,
    RecipeCrawlerProvider,
    ExtractionCrawlRegistration,
    RecipeValidationService,
    RecipeValidationProcessor,
  ],
  exports: [BullModule, ExtractionRecipeService, RecipeValidationService],
})
export class ExtractionModule {}
