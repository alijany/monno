import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

/**
 * Readiness endpoint consumed by the container healthchecks in
 * `docker-compose.yml` and the Drone deploy gate. Uses the globally provided
 * MikroORM `EntityManager`, so no `forFeature` wiring is needed.
 */
@Module({
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
