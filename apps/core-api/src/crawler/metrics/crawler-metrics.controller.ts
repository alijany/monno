import { Controller, Get, UseGuards } from '@nestjs/common';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import { ResourceMetricsService } from './resource-metrics.service';

/**
 * Real-time crawler resource metrics for the capacity model. Admin-guarded like
 * the rest of the crawler API.
 *
 *   GET /crawler/metrics          live snapshot + derived gauges (cores, per-tab)
 *   GET /crawler/metrics/history  recent raw samples (chart concurrency sweeps)
 */
@Controller('crawler/metrics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class CrawlerMetricsController {
  constructor(private readonly metrics: ResourceMetricsService) {}

  @Get()
  snapshot() {
    return this.metrics.snapshot();
  }

  @Get('history')
  history() {
    return { items: this.metrics.history() };
  }
}
