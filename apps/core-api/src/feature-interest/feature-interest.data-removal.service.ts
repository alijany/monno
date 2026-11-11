import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { AgencyFeatureInterestEntity } from './feature-interest.entity';

/**
 * Internal operator primitive for an agency's deletion or verified removal
 * request. No HTTP route, the same way `LeadDataRemovalService` is used: the
 * request is verified out of band.
 *
 * Clears the agency's readable problem/workload text and the platform's note
 * about it, and takes the rows out of every normal read and count. The row
 * itself stays as the opaque `(agency, feature)` identity.
 */
@Injectable()
export class FeatureInterestDataRemovalService {
  constructor(private readonly em: EntityManager) {}

  async eraseAgency(agencyId: number): Promise<{ erased: number }> {
    const erasedAt = new Date();
    const erased = await this.em.nativeUpdate(
      AgencyFeatureInterestEntity,
      { agency: agencyId, erasedAt: null },
      {
        problem: null,
        workload: null,
        adminNote: null,
        erasedAt,
        updated_at: erasedAt,
      },
    );
    return { erased };
  }
}
