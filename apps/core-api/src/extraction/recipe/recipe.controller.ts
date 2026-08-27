import { InjectQueue } from '@nestjs/bull';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Queue } from 'bull';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import {
  EXTRACTION_AI_QUEUE,
  VALIDATE_RECIPE_JOB,
} from '../extraction.constants';
import { ValidateRecipeDto } from '../validation/dtos/validation.dto';
import { ValidateRecipeJobData } from '../validation/validation.processor';
import { RecipeValidationService } from '../validation/validation.service';
import { CreateRecipeDto, ListRecipesQueryDto } from './dtos/recipe.dto';
import { ExtractionRecipeService } from './recipe.service';
import { validationPipes } from 'src/libs/error/error.pipe.validation';

/**
 * Admin API over recipe versions: create a draft (M2: hand-written specs
 * enter here), inspect versions, flip the active pointer, and run the M3
 * validation harness (queued; poll the recipe's `validation` meta + status)
 * or a zero-AI-cost regression replay against the stored sample set.
 */
@Controller('extraction/recipes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class ExtractionRecipeController {
  constructor(
    private readonly recipeService: ExtractionRecipeService,
    private readonly validationService: RecipeValidationService,
    @InjectQueue(EXTRACTION_AI_QUEUE) private readonly aiQueue: Queue,
  ) {}

  @Get()
  list(@Query(...validationPipes) query: ListRecipesQueryDto) {
    return this.recipeService.list(query.targetId);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.recipeService.getByIdOrThrow(id);
  }

  /** Validates the spec against the DSL schema; rejects with zod issues. */
  @Post()
  create(@Body(...validationPipes) dto: CreateRecipeDto) {
    return this.recipeService.createDraft(dto.targetId, dto.spec, dto.notes);
  }

  /** Pointer flip — the previous active version is retired, not deleted. */
  @Post(':id/activate')
  activate(@Param('id', ParseIntPipe) id: number) {
    return this.recipeService.activate(id);
  }

  /**
   * Queue an M3 validation run (LLM ground-truth comparison against the
   * E1-3 gate). Async by design — a run crawls + labels a page sample; the
   * outcome lands on the recipe (`validation` meta, DRAFT/REJECTED flip).
   */
  @Post(':id/validate')
  async validate(
    @Param('id', ParseIntPipe) id: number,
    @Body(...validationPipes) dto: ValidateRecipeDto,
  ) {
    await this.recipeService.getByIdOrThrow(id);
    const data: ValidateRecipeJobData = { recipeId: id, ...dto };
    const job = await this.aiQueue.add(VALIDATE_RECIPE_JOB, data);
    return { recipeId: id, queued: true, jobId: job.id };
  }

  /** Replay this version against the stored regression set — no AI cost. */
  @Post(':id/regression')
  regression(@Param('id', ParseIntPipe) id: number) {
    return this.validationService.runRegression(id);
  }

  /** The regression set (labeled samples) of this recipe's target. */
  @Get(':id/samples')
  samples(@Param('id', ParseIntPipe) id: number) {
    return this.validationService.listSamples(id);
  }
}
