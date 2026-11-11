'use client';

import { isolate } from '@/libs/format/format.bidi';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button } from '@/ui/atoms';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { toast } from 'react-toastify';
import { useAssignLead } from './leads.api';
import { usePersonName } from './leads.component.activity';
import { selectClassName } from './leads.component.form-modal';
import { ResponsibilityChip } from './leads.component.responsibility';
import { LeadDetail, LeadPerson } from './leads.types';

/**
 * Who is responsible, and the one control that changes it. Any member who can
 * write leads may reassign; responsibility never hides the lead from anyone.
 *
 * The caller keys it by the current owner, so a change from anywhere starts
 * the control again from the new value.
 *
 * Only accepted members are offered. A former member who still owns the lead
 * stays visible as the current value, so the reader sees exactly whose work
 * needs a new owner.
 */
export function LeadResponsibilityPanel({
  lead,
  assignees,
  canWrite,
  onChanged,
}: {
  lead: LeadDetail;
  assignees: LeadPerson[];
  canWrite: boolean;
  onChanged: (lead: LeadDetail) => void;
}) {
  const t = useTranslations('dashboard.leads.detail');
  const errorMessage = useApiErrorMessage();
  const name = usePersonName();
  const selectId = useId();
  const current = lead.owner ? String(lead.owner.userId) : '';
  const [selected, setSelected] = useState(current);
  const [requestKey, setRequestKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { submit, isLoading } = useAssignLead(lead.id);

  const assign = async (event: React.FormEvent) => {
    event.preventDefault();
    // One key per chosen target: a retry of the same choice is answered, a
    // different choice is a new command.
    const key = requestKey || crypto.randomUUID();
    setRequestKey(key);
    try {
      const updated = await submit({
        requestKey: key,
        ownerUserId: selected ? Number(selected) : null,
      });
      setRequestKey('');
      toast.success(t('assigned'));
      onChanged(updated);
    } catch (err) {
      setError(errorMessage(err, t('assignFailed')));
    }
  };

  const ownerMissing =
    lead.owner && !assignees.some((person) => person.userId === lead.owner?.userId);

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[15px] font-bold text-slate-900">
          {t('responsibility')}
        </h2>
        <ResponsibilityChip owner={lead.owner} />
      </div>

      {lead.owner?.available && (
        <p className="mt-2 text-sm text-slate-700">{name(lead.owner)}</p>
      )}
      {!lead.owner && (
        <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm leading-6 text-slate-500">
          {t('unassignedBody')}
        </p>
      )}
      {lead.owner && !lead.owner.available && (
        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-6 text-amber-800">
          {t('unavailableBody', { name: isolate(lead.owner.name) })}
        </p>
      )}

      {canWrite && (
        <form onSubmit={assign} className="mt-4 flex flex-col gap-2">
          <label htmlFor={selectId} className="text-[13px] font-medium text-slate-700">
            {t('assignLabel')}
          </label>
          <div className="flex flex-col gap-2">
            <select
              id={selectId}
              value={selected}
              onChange={(event) => {
                setSelected(event.target.value);
                setRequestKey('');
                setError(null);
              }}
              className={selectClassName}
            >
              <option value="">{t('unassignOption')}</option>
              {ownerMissing && lead.owner && (
                <option value={lead.owner.userId} disabled>
                  {name(lead.owner)}
                </option>
              )}
              {assignees.map((person) => (
                <option key={person.userId} value={person.userId}>
                  {name(person)}
                </option>
              ))}
            </select>
            <Button
              type="submit"
              variant="outline"
              disabled={isLoading || selected === current}
              className="self-start whitespace-nowrap"
            >
              {isLoading ? t('assigning') : t('assign')}
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
