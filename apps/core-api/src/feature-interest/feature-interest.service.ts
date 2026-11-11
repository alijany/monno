import { FilterQuery, LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { AgencyStatus } from 'src/agency/agency.constants';
import { AgencyEntity } from 'src/agency/agency.entity';
import {
  CodedBadRequestException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { UserEntity } from 'src/user/user.entity';
import {
  AdminFeatureInterestItem,
  AdminFeatureInterestListResponse,
  FeatureInterestCohortCounts,
  FeatureInterestListQueryDto,
  FeatureInterestSummary,
  MemberFeatureInterestResponse,
  toAdminFeatureInterest,
  toMemberFeatureInterest,
  UpdateFeatureInterestFollowUpDto,
  UpsertFeatureInterestDto,
} from './dtos/feature-interest.dto';
import {
  FEATURE_INTEREST_KEYS,
  FEATURE_INTEREST_PAGE_SIZE,
  FeatureInterestFollowUp,
  FeatureInterestKey,
  FeatureInterestPilot,
  FeatureInterestState,
} from './feature-interest.constants';
import { AgencyFeatureInterestEntity } from './feature-interest.entity';

/** The agency-owned part of a request — the only part a member may change. */
type MemberFields = Pick<
  AgencyFeatureInterestEntity,
  'interest' | 'problem' | 'workload' | 'pilot'
>;

/**
 * What the row would hold after this payload. Omitted optional fields keep
 * their value; an empty string clears.
 */
export function nextMemberFields(
  current: MemberFields,
  dto: UpsertFeatureInterestDto,
): MemberFields {
  return {
    interest: dto.interest,
    problem:
      dto.problem === undefined ? current.problem ?? null : dto.problem || null,
    workload:
      dto.workload === undefined
        ? current.workload ?? null
        : dto.workload || null,
    pilot: dto.pilot ?? current.pilot,
  };
}

/** Substantive means the agency's request actually differs; a retry is not. */
export function isSubstantiveChange(
  current: MemberFields,
  next: MemberFields,
): boolean {
  return (
    current.interest !== next.interest ||
    (current.problem ?? null) !== next.problem ||
    (current.workload ?? null) !== next.workload ||
    current.pilot !== next.pilot
  );
}

const zeroPilot = (): Record<FeatureInterestPilot, number> => ({
  [FeatureInterestPilot.UNSPECIFIED]: 0,
  [FeatureInterestPilot.INTERESTED]: 0,
  [FeatureInterestPilot.NOT_NOW]: 0,
});

const zeroFollowUp = (): Record<FeatureInterestFollowUp, number> => ({
  [FeatureInterestFollowUp.NEW]: 0,
  [FeatureInterestFollowUp.CONTACTED]: 0,
  [FeatureInterestFollowUp.CLOSED]: 0,
});

type SummaryRow = Pick<
  AgencyFeatureInterestEntity,
  'feature' | 'interest' | 'problem' | 'workload' | 'pilot' | 'followUpStatus'
> & { agency: Pick<AgencyEntity, 'id' | 'status'> };

/**
 * The current evidence snapshot (§Agency feature-demand evidence). Rows are
 * already one per `(agency, feature)`, so per-feature counts are distinct
 * agencies by construction; the cross-feature totals are taken over agency
 * ids, never by adding the per-feature numbers.
 */
export function summarizeFeatureInterest(
  rows: readonly SummaryRow[],
  agencies: Record<AgencyStatus, number>,
  generatedAt = new Date(),
): FeatureInterestSummary {
  const activeRequested = new Set<number>();
  const activePilot = new Set<number>();
  const nonActive = {
    [AgencyStatus.PENDING]: new Set<number>(),
    [AgencyStatus.SUSPENDED]: new Set<number>(),
  };

  const features = FEATURE_INTEREST_KEYS.map((feature) => {
    const active: FeatureInterestCohortCounts = {
      requested: 0,
      pilot: zeroPilot(),
      followUp: zeroFollowUp(),
      withProblem: 0,
      withWorkload: 0,
      withdrawn: 0,
    };
    const others = {
      [AgencyStatus.PENDING]: 0,
      [AgencyStatus.SUSPENDED]: 0,
    };

    for (const row of rows) {
      if (row.feature !== feature) continue;
      const status = row.agency.status;

      if (status !== AgencyStatus.ACTIVE) {
        if (row.interest === FeatureInterestState.INTERESTED) {
          others[status] += 1;
          nonActive[status].add(row.agency.id);
        }
        continue;
      }

      if (row.interest === FeatureInterestState.WITHDRAWN) {
        active.withdrawn += 1;
        continue;
      }

      active.requested += 1;
      active.pilot[row.pilot] += 1;
      active.followUp[row.followUpStatus] += 1;
      if (row.problem) active.withProblem += 1;
      if (row.workload) active.withWorkload += 1;
      activeRequested.add(row.agency.id);
      if (row.pilot === FeatureInterestPilot.INTERESTED) {
        activePilot.add(row.agency.id);
      }
    }

    return { feature, active, nonActive: others };
  });

  return {
    agencies,
    features,
    overall: {
      activeRequested: activeRequested.size,
      activePilotInterested: activePilot.size,
      nonActive: {
        [AgencyStatus.PENDING]: nonActive[AgencyStatus.PENDING].size,
        [AgencyStatus.SUSPENDED]: nonActive[AgencyStatus.SUSPENDED].size,
      },
    },
    generatedAt,
  };
}

export function assertFeatureKey(value: string): FeatureInterestKey {
  if (!FEATURE_INTEREST_KEYS.includes(value as FeatureInterestKey)) {
    throw new CodedBadRequestException(
      'feature_interest.feature.unknown',
      `Unknown feature: ${value}`,
      { feature: value },
    );
  }
  return value as FeatureInterestKey;
}

const notFound = (detail: string) =>
  new CodedNotFoundException(
    'feature_interest.not_found',
    `Feature interest ${detail} not found`,
  );

@Injectable()
export class FeatureInterestService {
  constructor(private readonly em: EntityManager) {}

  // --- agency side ---

  async listOwn(agencyId: number): Promise<MemberFeatureInterestResponse> {
    const rows = await this.em.find(
      AgencyFeatureInterestEntity,
      { agency: agencyId, erasedAt: null },
      { populate: ['updatedBy'] },
    );
    const byFeature = new Map(rows.map((row) => [row.feature, row]));

    return {
      items: FEATURE_INTEREST_KEYS.map((feature) => {
        const row = byFeature.get(feature);
        return { feature, request: row ? toMemberFeatureInterest(row) : null };
      }),
    };
  }

  /**
   * Idempotent per `(agency, feature)`. The insert races on the unique key
   * rather than on a read, so concurrent members cannot create two rows; the
   * loser falls through to a locked update of the winner's row.
   */
  async upsertOwn(
    agencyId: number,
    user: UserEntity,
    feature: FeatureInterestKey,
    dto: UpsertFeatureInterestDto,
  ): Promise<void> {
    await this.em.transactional(async (em) => {
      const now = new Date();

      if (dto.interest === FeatureInterestState.INTERESTED) {
        const inserted = await em
          .createQueryBuilder(AgencyFeatureInterestEntity)
          .insert({
            agency: agencyId,
            feature,
            interest: dto.interest,
            problem: dto.problem || null,
            workload: dto.workload || null,
            pilot: dto.pilot ?? FeatureInterestPilot.UNSPECIFIED,
            createdBy: user.id,
            updatedBy: user.id,
            memberChangedAt: now,
            followUpStatus: FeatureInterestFollowUp.NEW,
            created_at: now,
            updated_at: now,
          })
          .onConflict(['agency', 'feature'])
          .ignore()
          .execute('run');
        if (inserted.affectedRows === 1) return;
      }

      const row = await em.findOne(
        AgencyFeatureInterestEntity,
        { agency: agencyId, feature },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      // Nothing to withdraw.
      if (!row) throw notFound(feature);

      if (row.erasedAt) {
        // Erased content does not come back by withdrawing; an explicit new
        // request starts the record over as a fresh one.
        if (dto.interest === FeatureInterestState.WITHDRAWN) {
          throw notFound(feature);
        }
        Object.assign(
          row,
          nextMemberFields(
            {
              interest: dto.interest,
              problem: null,
              workload: null,
              pilot: FeatureInterestPilot.UNSPECIFIED,
            },
            dto,
          ),
        );
        row.erasedAt = null;
        row.createdBy = em.getReference(UserEntity, user.id);
        row.updatedBy = row.createdBy;
        row.memberChangedAt = now;
        row.followUpStatus = FeatureInterestFollowUp.NEW;
        row.followUpChangedAt = null;
        row.followUpChangedBy = null;
        return;
      }

      const next = nextMemberFields(row, dto);
      if (!isSubstantiveChange(row, next)) return;

      Object.assign(row, next);
      row.updatedBy = em.getReference(UserEntity, user.id);
      row.memberChangedAt = now;
      // A changed request is a new thing for the team to look at. The last
      // admin actor/time stays as the record of what they had done.
      row.followUpStatus = FeatureInterestFollowUp.NEW;
    });
  }

  // --- platform side ---

  async list(
    query: FeatureInterestListQueryDto,
  ): Promise<AdminFeatureInterestListResponse> {
    const limit = query.limit ?? FEATURE_INTEREST_PAGE_SIZE;
    const offset = query.offset ?? 0;
    const where: FilterQuery<AgencyFeatureInterestEntity> = { erasedAt: null };

    if (query.feature) where.feature = query.feature;
    if (query.interest) where.interest = query.interest;
    if (query.pilot) where.pilot = query.pilot;
    if (query.followUp) where.followUpStatus = query.followUp;
    if (query.agency) {
      const escaped = query.agency.replace(/[\\%_]/g, '\\$&');
      where.agency = { name: { $ilike: `%${escaped}%` } };
    }

    const [rows, total] = await this.em.findAndCount(
      AgencyFeatureInterestEntity,
      where,
      {
        populate: ['agency', 'createdBy', 'updatedBy', 'followUpChangedBy'],
        orderBy: { memberChangedAt: 'DESC', id: 'DESC' },
        limit,
        offset,
      },
    );

    return {
      items: rows.map(toAdminFeatureInterest),
      total,
      limit,
      offset,
    };
  }

  async updateFollowUp(
    id: number,
    dto: UpdateFeatureInterestFollowUpDto,
    user: UserEntity,
  ): Promise<AdminFeatureInterestItem> {
    const row = await this.em.findOne(AgencyFeatureInterestEntity, {
      id,
      erasedAt: null,
    });
    if (!row) throw notFound(String(id));

    row.followUpStatus = dto.followUpStatus;
    row.followUpChangedAt = new Date();
    row.followUpChangedBy = user;
    if (dto.adminNote !== undefined) row.adminNote = dto.adminNote || null;

    await this.em.flush();
    await this.em.populate(row, [
      'agency',
      'createdBy',
      'updatedBy',
      'followUpChangedBy',
    ]);
    return toAdminFeatureInterest(row);
  }

  async summary(): Promise<FeatureInterestSummary> {
    const rows = await this.em.find(
      AgencyFeatureInterestEntity,
      { erasedAt: null },
      {
        fields: [
          'feature',
          'interest',
          'problem',
          'workload',
          'pilot',
          'followUpStatus',
          'agency.id',
          'agency.status',
        ],
      },
    );
    const [active, pending, suspended] = await Promise.all(
      [AgencyStatus.ACTIVE, AgencyStatus.PENDING, AgencyStatus.SUSPENDED].map(
        (status) => this.em.count(AgencyEntity, { status }),
      ),
    );

    return summarizeFeatureInterest(rows, {
      [AgencyStatus.ACTIVE]: active,
      [AgencyStatus.PENDING]: pending,
      [AgencyStatus.SUSPENDED]: suspended,
    });
  }
}
