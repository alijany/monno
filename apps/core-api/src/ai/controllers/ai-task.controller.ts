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
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { UserEntity } from 'src/user/user.entity';
import { AiTaskService } from '../services/ai-task.service';
import { SubmitTaskDto } from '../dtos/ai-task.dto';

@UseGuards(JwtAuthGuard)
@Controller('ai/tasks')
export class AiTaskController {
  constructor(private readonly taskService: AiTaskService) {}

  @Post()
  submit(@CurrentUser() user: UserEntity, @Body() dto: SubmitTaskDto) {
    return this.taskService.submit({ user, ...dto });
  }

  @Get()
  list(
    @CurrentUser() user: UserEntity,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.taskService.listTasks(
      user.id,
      limit ? +limit : 20,
      offset ? +offset : 0,
    );
  }

  @Get(':id')
  getTask(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.taskService.getTask(id, user.id);
  }
}
