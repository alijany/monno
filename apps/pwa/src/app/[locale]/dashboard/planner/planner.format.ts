'use client';

import { useTranslations } from 'next-intl';
import {
  AutoReplyDraft,
  autoReplyProblem,
  ScheduledPostStatus,
} from './planner.types';

/**
 * The planner's wording for the two things it says in more than one place.
 *
 * A status is named by a calendar chip and by the post modal's badge; an
 * unusable auto-reply draft is complained about by the shared form and repeated
 * as a toast by both modals. Mapping the code to its sentence here keeps those
 * from drifting apart — the same reasoning as `my-tours.format.ts`.
 *
 * Everything a single surface says stays in that surface, read straight from
 * `useTranslations('dashboard.planner')`.
 */
export function usePlannerText() {
  const t = useTranslations('dashboard.planner');

  return {
    statusLabel: (status: ScheduledPostStatus) => t(`statuses.${status}`),

    /** The sentence to show for a draft that would answer no one, or null. */
    autoReplyIssue: (draft: AutoReplyDraft): string | null => {
      const problem = autoReplyProblem(draft);
      return problem ? t(`autoReply.problem.${problem}`) : null;
    },
  };
}
