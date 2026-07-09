import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Role } from 'src/roles/roles.constants';
import { UserEntity } from 'src/user/user.entity';
import { AiUsageService } from '../services/ai-usage.service';

@UseGuards(JwtAuthGuard)
@Controller('ai/usage')
export class AiUsageController {
  constructor(private readonly usageService: AiUsageService) {}

  @Get()
  async myUsage(
    @CurrentUser() user: UserEntity,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const [records, summary] = await Promise.all([
      this.usageService.listByUser(
        user.id,
        limit ? +limit : 50,
        offset ? +offset : 0,
      ),
      this.usageService.sumByUser(user.id),
    ]);
    return { records, summary };
  }

  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin')
  async adminUsage(
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const [records, summary] = await Promise.all([
      this.usageService.listAll(limit ? +limit : 100, offset ? +offset : 0),
      this.usageService.sumAll(),
    ]);
    return { records, summary };
  }
}
