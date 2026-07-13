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
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import { CreateRecipeDto, ListRecipesQueryDto } from './dtos/recipe.dto';
import { ExtractionRecipeService } from './recipe.service';

/**
 * Admin API over recipe versions: create a draft (M2: hand-written specs
 * enter here), inspect versions, and flip the active pointer. The M3
 * validation gate and dashboard diff view grow on top of these.
 */
@Controller('extraction/recipes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class ExtractionRecipeController {
  constructor(private readonly recipeService: ExtractionRecipeService) {}

  @Get()
  list(@Query() query: ListRecipesQueryDto) {
    return this.recipeService.list(query.targetId);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.recipeService.getByIdOrThrow(id);
  }

  /** Validates the spec against the DSL schema; rejects with zod issues. */
  @Post()
  create(@Body() dto: CreateRecipeDto) {
    return this.recipeService.createDraft(dto.targetId, dto.spec, dto.notes);
  }

  /** Pointer flip — the previous active version is retired, not deleted. */
  @Post(':id/activate')
  activate(@Param('id', ParseIntPipe) id: number) {
    return this.recipeService.activate(id);
  }
}
