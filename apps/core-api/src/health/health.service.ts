import { EntityManager } from '@mikro-orm/core';
import { Injectable } from '@nestjs/common';

/**
 * Readiness check backing `GET /api/v1/health`. The deploy gate needs the
 * database dependency verified, not just that the process is listening, so a
 * failed `SELECT 1` makes the endpoint report unhealthy.
 */
@Injectable()
export class HealthService {
  constructor(private readonly em: EntityManager) {}

  async isDatabaseReachable(): Promise<boolean> {
    try {
      await this.em.getConnection().execute('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}
