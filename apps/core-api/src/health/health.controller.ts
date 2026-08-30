import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { HealthService } from './health.service';

/**
 * Unauthenticated readiness probe for the Drone deploy health gate (see
 * `.drone.yml` and the README "CI/CD (Drone)" section). Like
 * `LocationsController`, this sits outside every guard on purpose: it exposes
 * no tenant data, only whether the process is up and Postgres answers.
 */
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  async check(): Promise<{ status: 'ok' }> {
    if (!(await this.healthService.isDatabaseReachable())) {
      throw new ServiceUnavailableException('database unreachable');
    }
    return { status: 'ok' };
  }
}
