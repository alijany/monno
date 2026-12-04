'use client';

import {
  useApplyPartner,
  useMyPartner,
} from '@/app/[locale]/dashboard/partner/partner.api';
import { PartnerApplicationForm } from '@/app/[locale]/dashboard/partner/partner.component.form';
import type { PartnerApplicationPayload } from '@/app/[locale]/dashboard/partner/partner.types';
import { JoinDetailsProps, JoinFlow } from '@/components/auth/auth.component.join-flow';
import { isActivePlatformRole, Role } from '@/components/auth/auth.constants.roles';
import { useAuth } from '@/components/auth/auth.context.provider';
import { useTranslations } from 'next-intl';
import { toast } from 'react-toastify';

/**
 * Apply first, sign in last. An account that already has an application goes
 * straight to the partner panel, where its status lives.
 */
export function PartnerApplyFlow() {
  const tForm = useTranslations('partner.form');
  const { user, isAuthenticated } = useAuth();
  const apply = useApplyPartner();

  // The partner routes admit `user` only; any other account is answered by
  // the API's refusal when it submits.
  const hasUserRole = !!user?.roles?.some(
    (role) => isActivePlatformRole(role) && role.role === Role.USER,
  );
  const myPartner = useMyPartner(isAuthenticated && hasUserRole);
  const done =
    !isAuthenticated || !hasUserRole
      ? false
      : myPartner.data
        ? !!myPartner.data.partner
        : myPartner.error
          ? false
          : undefined;

  const submit = async (values: PartnerApplicationPayload) => {
    const saved = await apply.submit(values);
    toast.success(tForm('toast.applied'));
    // The panel reads this; setting it is what marks the flow done.
    await myPartner.mutate({ partner: saved }, { revalidate: false });
  };

  return (
    <JoinFlow<PartnerApplicationPayload>
      draftKey="join:partner-application"
      loginIntent="partnerApply"
      done={done}
      doneHref="/dashboard/partner"
      submit={submit}
      Details={PartnerDetails}
    />
  );
}

function PartnerDetails({
  initialValues,
  signedIn,
  onContinue,
}: JoinDetailsProps<PartnerApplicationPayload>) {
  const t = useTranslations('partnerLanding.applyForm');

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-6">
      <PartnerApplicationForm
        initialValues={initialValues}
        onContinue={onContinue}
        checkSlug={signedIn}
        submitLabel={signedIn ? t('submit') : t('continue')}
      />
    </section>
  );
}
