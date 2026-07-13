import { MikroOrmModule } from '@mikro-orm/nestjs';
import { HttpModule } from '@nestjs/axios';
import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { CrawlerModule } from 'src/crawler/crawler.module';
import { EXTRACTION_AI_QUEUE } from './extraction.constants';
import { ExtractionCrawlRegistration } from './extraction.registration';
import { RecipeCrawlerProvider } from './executor/recipe-crawler.provider';
import { ExtractionRecipeController } from './recipe/recipe.controller';
import { ExtractionRecipeEntity } from './recipe/recipe.entity';
import { ExtractionRecipeService } from './recipe/recipe.service';

/**
 * Recipe-based website extraction (docs/engine/e1-extraction-engine.md).
 *
 * M2: the Recipe DSL (zod schema), the whitelisted transform library, the
 * versioned recipe store + admin API, and the `RecipeCrawlerProvider`
 * executor registered under the `agency-site` siteKey. Still owning the
 * dedicated `extraction-ai` queue, consumed by the M3 validation harness and
 * the M4/M5 generation/repair processors.
 */
@Module({
  imports: [
    BullModule.registerQueue({ name: EXTRACTION_AI_QUEUE }),
    MikroOrmModule.forFeature([ExtractionRecipeEntity]),
    HttpModule,
    CrawlerModule,
  ],
  controllers: [ExtractionRecipeController],
  providers: [
    ExtractionRecipeService,
    RecipeCrawlerProvider,
    ExtractionCrawlRegistration,
  ],
  exports: [BullModule, ExtractionRecipeService],
})
export class ExtractionModule {}
