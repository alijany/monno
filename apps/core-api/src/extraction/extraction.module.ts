import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { EXTRACTION_AI_QUEUE } from './extraction.constants';

/**
 * Recipe-based website extraction (docs/engine/e1-extraction-engine.md).
 *
 * M0 scaffold: owns the dedicated `extraction-ai` queue. Upcoming milestones
 * add the recipe entity + DSL schema (M2), the `RecipeCrawlerProvider`
 * executor (M2), the validation harness (M3), and the generation/repair
 * processors consuming this queue (M4/M5).
 */
@Module({
  imports: [BullModule.registerQueue({ name: EXTRACTION_AI_QUEUE })],
  exports: [BullModule],
})
export class ExtractionModule {}
