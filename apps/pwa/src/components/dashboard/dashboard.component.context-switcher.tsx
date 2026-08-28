'use client';

import { useMyAgencyMemberships } from '@/app/[locale]/dashboard/agency/agency.api';
import { cn } from '@/libs/style/style.util.helpers';
import {
    Menu,
    MenuButton,
    MenuHeading,
    MenuItem,
    MenuItems,
    MenuSection,
    MenuSeparator,
} from '@headlessui/react';
import { IconCheck, IconReplace, IconUserFilled } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { toast } from 'react-toastify';
import { isActivePlatformRole } from '../auth/auth.constants.roles';
import { useAuth } from '../auth/auth.context.provider';

/**
 * Who you are on the platform, and which agency you are working in — one
 * control, two independent axes.
 *
 * They are deliberately not merged into a single list: a platform role decides
 * which routes the sidebar may offer, an agency decides whose data those routes
 * show. Picking an agency never touches `selectedRole`, and picking a role never
 * changes the agency, because an agency role that could gate navigation would
 * hand the owner of any agency whatever a platform role unlocks
 * (`auth.constants.roles.ts`, `e4-agency-shell.md` §2.8).
 *
 * A section appears only when it holds two or more options, so an account with
 * nothing to switch gets a plain identity panel and no swap affordance.
 *
 * Built on Headless UI's `Menu` rather than the shared `Dropdown`: sections, a
 * checked state and two-line entries are outside that atom's API, and widening
 * it for this one consumer would degrade the form dropdowns that use it.
 */
export function ContextSwitcher({ onSelect }: { onSelect?: () => void }) {
    const t = useTranslations('dashboard.shell');
    const tRoles = useTranslations('dashboard.roles');
    const tAgencyStatus = useTranslations('dashboard.agencyStatus');
    const {
        user,
        selectedRole,
        setSelectedRole,
        selectedAgencyId,
        agencyMemberships,
        switchAgency,
        agencyAccessRevoked,
        acknowledgeAgencyAccessRevoked,
    } = useAuth();

    // The provider raises this flag while resolving the stored selection; it
    // cannot say it itself, since the root layout ships no `dashboard` strings.
    // The fixed `toastId` keeps it to one notice even though the shell mounts
    // this control twice — once in the sidebar, once in the mobile drawer.
    useEffect(() => {
        if (!agencyAccessRevoked) return;
        toast.info(t('agencyAccessRemoved'), { toastId: 'agency-access-removed' });
        acknowledgeAgencyAccessRevoked();
    }, [agencyAccessRevoked, acknowledgeAgencyAccessRevoked, t]);

    const platformRoles = user?.roles?.filter(isActivePlatformRole) ?? [];
    const hasMembership = agencyMemberships.length > 0;

    // Names only — the ids the header needs are already on the profile, so the
    // menu is never blocked on this request.
    const { data } = useMyAgencyMemberships(hasMembership);
    const agencies = new Map(data?.items.map((item) => [item.agencyId, item]));

    const currentMembership = agencyMemberships.find(
        (membership) => membership.agency === selectedAgencyId,
    );
    const showRoles = platformRoles.length > 1;
    const showAgencies = agencyMemberships.length > 1;
    const canSwitch = showRoles || showAgencies;

    if (!selectedRole) return null;

    // The agency is the identity that matters once there is one; until its name
    // arrives, the role inside it is a truthful stand-in for it.
    const subtitle = hasMembership
        ? agencies.get(selectedAgencyId ?? -1)?.name ??
          tRoles(currentMembership?.role ?? selectedRole.role)
        : tRoles(selectedRole.role);

    const entryClass = (focus: boolean) =>
        cn(
            'flex w-full items-center gap-2 px-4 py-2 text-start text-sm',
            focus ? 'bg-canvas text-slate-900' : 'text-slate-700',
        );

    return (
        <Menu as="div" className="relative w-full text-start">
            <MenuButton
                type="button"
                aria-label={canSwitch ? t('switchContext') : t('accountMenu')}
                className="flex w-full items-center gap-3 rounded-2xl border border-line p-3 transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
                <span className="rounded-xl bg-slate-50 p-2.5">
                    <IconUserFilled className="size-6 text-slate-700" />
                </span>
                <span className="flex min-w-0 grow flex-col items-start">
                    {/* Whichever identity the account was created with. An
                        account made by email or Google sign-in has no phone,
                        and the phone alone rendered this line blank. */}
                    <span dir="ltr" className="max-w-40 truncate text-slate-800">
                        {user?.phone ?? user?.email}
                    </span>
                    <span className="max-w-40 truncate text-[12px] text-slate-400">
                        {subtitle}
                    </span>
                </span>
                {canSwitch && (
                    // Decorative: the button around it already carries the name.
                    <span aria-hidden="true" className="px-2 text-slate-500">
                        <IconReplace size={20} />
                    </span>
                )}
            </MenuButton>

            {canSwitch && (
                <MenuItems className="absolute z-20 mt-2 w-full origin-top rounded-xl border border-line bg-white shadow-lift focus:outline-none">
                    {showRoles && (
                        <MenuSection className="py-1">
                            <MenuHeading className="px-4 py-2 text-[12px] font-medium text-slate-400">
                                {t('sectionRole')}
                            </MenuHeading>
                            {platformRoles.map((role) => (
                                <MenuItem key={role.id}>
                                    {({ focus }) => (
                                        <button
                                            type="button"
                                            aria-current={role.id === selectedRole.id ? 'true' : undefined}
                                            onClick={() => {
                                                setSelectedRole(role);
                                                onSelect?.();
                                            }}
                                            className={entryClass(focus)}
                                        >
                                            <span className="grow truncate">{tRoles(role.role)}</span>
                                            {role.id === selectedRole.id && (
                                                <IconCheck className="size-4 shrink-0 text-primary-700" aria-hidden="true" />
                                            )}
                                        </button>
                                    )}
                                </MenuItem>
                            ))}
                        </MenuSection>
                    )}

                    {showRoles && showAgencies && (
                        <MenuSeparator className="my-1 border-t border-line" />
                    )}

                    {showAgencies && (
                        <MenuSection className="py-1">
                            <MenuHeading className="px-4 py-2 text-[12px] font-medium text-slate-400">
                                {t('sectionAgency')}
                            </MenuHeading>
                            {agencyMemberships.map((membership) => {
                                const agencyId = membership.agency as number;
                                const agency = agencies.get(agencyId);
                                const isCurrent = agencyId === selectedAgencyId;

                                return (
                                    <MenuItem key={membership.id}>
                                        {({ focus }) => (
                                            <button
                                                type="button"
                                                aria-current={isCurrent ? 'true' : undefined}
                                                onClick={() => {
                                                    switchAgency(agencyId);
                                                    onSelect?.();
                                                }}
                                                className={entryClass(focus)}
                                            >
                                                <span className="flex min-w-0 grow flex-col">
                                                    <span className="truncate">
                                                        {agency?.name ?? tRoles(membership.role)}
                                                    </span>
                                                    <span className="truncate text-[12px] text-slate-400">
                                                        {tRoles(membership.role)}
                                                        {agency?.status === 'suspended' && (
                                                            <>
                                                                {' · '}
                                                                <span className="text-red-600">
                                                                    {tAgencyStatus('suspended.label')}
                                                                </span>
                                                            </>
                                                        )}
                                                    </span>
                                                </span>
                                                {isCurrent && (
                                                    <IconCheck className="size-4 shrink-0 text-primary-700" aria-hidden="true" />
                                                )}
                                            </button>
                                        )}
                                    </MenuItem>
                                );
                            })}
                        </MenuSection>
                    )}
                </MenuItems>
            )}
        </Menu>
    );
}
