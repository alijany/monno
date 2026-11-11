import { AgencyStatus } from 'src/agency/agency.constants';
import {
  FeatureInterestFollowUp,
  FeatureInterestKey,
  FeatureInterestPilot,
  FeatureInterestState,
} from './feature-interest.constants';
import {
  assertFeatureKey,
  isSubstantiveChange,
  nextMemberFields,
  summarizeFeatureInterest,
} from './feature-interest.service';

const base = {
  interest: FeatureInterestState.INTERESTED,
  problem: 'Posting by hand every evening',
  workload: null,
  pilot: FeatureInterestPilot.UNSPECIFIED,
};

describe('member changes', () => {
  it('treats an identical retry as no change', () => {
    const next = nextMemberFields(base, {
      interest: FeatureInterestState.INTERESTED,
      problem: 'Posting by hand every evening',
    });
    expect(isSubstantiveChange(base, next)).toBe(false);
  });

  it('keeps omitted text and clears on an empty string', () => {
    expect(
      nextMemberFields(base, { interest: FeatureInterestState.WITHDRAWN }),
    ).toEqual({ ...base, interest: FeatureInterestState.WITHDRAWN });
    expect(
      nextMemberFields(base, {
        interest: FeatureInterestState.INTERESTED,
        problem: '',
      }).problem,
    ).toBeNull();
  });

  it('counts withdraw, text and pilot edits as substantive', () => {
    for (const dto of [
      { interest: FeatureInterestState.WITHDRAWN },
      { interest: FeatureInterestState.INTERESTED, workload: '40 DMs a day' },
      {
        interest: FeatureInterestState.INTERESTED,
        pilot: FeatureInterestPilot.INTERESTED,
      },
    ]) {
      expect(isSubstantiveChange(base, nextMemberFields(base, dto))).toBe(true);
    }
  });

  it('rejects an unknown feature key', () => {
    expect(() => assertFeatureKey('auto_dm_everyone')).toThrow();
    expect(assertFeatureKey('comment_to_dm')).toBe(
      FeatureInterestKey.COMMENT_TO_DM,
    );
  });
});

describe('summarizeFeatureInterest', () => {
  const row = (
    agencyId: number,
    status: AgencyStatus,
    feature: FeatureInterestKey,
    extra: Partial<{
      interest: FeatureInterestState;
      pilot: FeatureInterestPilot;
      problem: string | null;
      workload: string | null;
      followUpStatus: FeatureInterestFollowUp;
    }> = {},
  ) => ({
    agency: { id: agencyId, status },
    feature,
    interest: FeatureInterestState.INTERESTED,
    pilot: FeatureInterestPilot.UNSPECIFIED,
    problem: null,
    workload: null,
    followUpStatus: FeatureInterestFollowUp.NEW,
    ...extra,
  });

  const summary = summarizeFeatureInterest(
    [
      // One agency interested in all three features.
      row(1, AgencyStatus.ACTIVE, FeatureInterestKey.SCHEDULED_PUBLISHING, {
        pilot: FeatureInterestPilot.INTERESTED,
        problem: 'x',
      }),
      row(1, AgencyStatus.ACTIVE, FeatureInterestKey.MANUAL_INSTAGRAM_INBOX, {
        pilot: FeatureInterestPilot.INTERESTED,
      }),
      row(1, AgencyStatus.ACTIVE, FeatureInterestKey.COMMENT_TO_DM, {
        followUpStatus: FeatureInterestFollowUp.CONTACTED,
      }),
      row(2, AgencyStatus.ACTIVE, FeatureInterestKey.SCHEDULED_PUBLISHING, {
        workload: '10 posts a week',
        pilot: FeatureInterestPilot.NOT_NOW,
      }),
      row(3, AgencyStatus.ACTIVE, FeatureInterestKey.SCHEDULED_PUBLISHING, {
        interest: FeatureInterestState.WITHDRAWN,
        pilot: FeatureInterestPilot.INTERESTED,
      }),
      row(4, AgencyStatus.PENDING, FeatureInterestKey.SCHEDULED_PUBLISHING),
      row(5, AgencyStatus.SUSPENDED, FeatureInterestKey.COMMENT_TO_DM),
    ],
    {
      [AgencyStatus.ACTIVE]: 6,
      [AgencyStatus.PENDING]: 2,
      [AgencyStatus.SUSPENDED]: 1,
    },
  );

  const publishing = summary.features.find(
    (item) => item.feature === FeatureInterestKey.SCHEDULED_PUBLISHING,
  )!;

  it('counts each active agency once per feature, apart from other cohorts', () => {
    expect(publishing.active.requested).toBe(2);
    expect(publishing.active.withdrawn).toBe(1);
    expect(publishing.nonActive).toEqual({ pending: 1, suspended: 0 });
  });

  it('keeps unknown pilot and missing text as their own buckets', () => {
    expect(publishing.active.pilot).toEqual({
      unspecified: 0,
      interested: 1,
      not_now: 1,
    });
    expect(publishing.active.withProblem).toBe(1);
    expect(publishing.active.withWorkload).toBe(1);
  });

  it('takes cross-feature totals over distinct agencies, not a sum', () => {
    expect(summary.overall.activeRequested).toBe(2);
    // Agency 1 is pilot-interested twice; withdrawn agency 3 does not count.
    expect(summary.overall.activePilotInterested).toBe(1);
    expect(summary.overall.nonActive).toEqual({ pending: 1, suspended: 1 });
    expect(summary.agencies.active).toBe(6);
  });
});
