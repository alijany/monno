'use client';

import { ApiError } from '@/libs/api/api.types.error';
import { useRouter } from '@/i18n/i18n.navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSWRConfig } from 'swr';
import {
    clearSelectedAgencyId,
    getSelectedAgencyId,
    setSelectedAgencyId,
} from '@/components/agency/agency.utils.selection';
import { clearLastWorkspace } from '@/components/dashboard/dashboard.utils.last-workspace';
import {
    AuthResponse,
    exchangeGoogleSession,
    useProfile,
    useRequestEmailOtpMutation,
    useRequestOtpMutation,
    useVerifyEmailOtpMutation,
    useVerifyOtpMutation,
} from './auth.api.client';
import { InvitationStatus, isActiveAgencyMembership, isActivePlatformRole, Role, RoleType } from './auth.constants.roles';
import { logout as logoutUtil, storeAuthTokens } from './auth.utils.tokens';

/**
 * The two reads that are about the *account* rather than about one agency: who
 * I am, and which agencies I may act for. A switch must not drop them — losing
 * the profile would sign the user out mid-switch, and losing the memberships
 * would leave the shell holding ids with no names to show.
 */
const ACCOUNT_KEYS: unknown[] = ['/auth/profile', '/agencies/memberships'];
const isAgencyScopedKey = (key: unknown) => !ACCOUNT_KEYS.includes(key);

/**
 * Which agency the panel should act for, from the role rows a profile or a
 * login response already carries — the ids are in both, so resolving costs no
 * request. A stored id survives only while it is still one of them; anything
 * else falls back to the lowest id, so the choice is stable between loads.
 */
function resolveAgencySelection(roles: RoleType[] | undefined) {
    const ids = (roles ?? [])
        .filter(isActiveAgencyMembership)
        .map((membership) => membership.agency as number)
        .sort((a, b) => a - b);
    const stored = getSelectedAgencyId();
    const next = stored && ids.includes(stored) ? stored : ids[0] ?? null;

    return { ids, stored, next };
}

/** Storage first: the header is read at request time, not at render time. */
function persistAgencySelection(next: number | null) {
    if (next) setSelectedAgencyId(next);
    else clearSelectedAgencyId();
}

interface AuthContextType {
    user: AuthResponse['user'] | null;
    isLoading: boolean;
    isAuthenticated: boolean;
    sendOtp: (phoneNumber: string) => Promise<{ message: string }>;
    verifyOtpAndLogin: (phoneNumber: string, otp: string) => Promise<{ isNewUser: boolean }>;
    /**
     * The email pair, kept beside the phone pair rather than widening it: a
     * single `sendOtp(identifier)` would leave every call site ambiguous about
     * which channel it is addressing, and the two endpoints differ.
     */
    sendEmailOtp: (email: string) => Promise<{ message: string }>;
    verifyEmailOtpAndLogin: (email: string, otp: string) => Promise<{ isNewUser: boolean }>;
    /**
     * The Google flow's last step. The session was already minted by the API
     * callback; this collects it with the single-use code that came back on the
     * redirect and stores it exactly as the two verify calls do.
     */
    completeGoogleSignIn: (code: string) => Promise<{ isNewUser: boolean }>;
    logout: () => void;
    error: string | null;
    refreshProfile: () => void;
    hasRole: (role: Role) => boolean;
    hasAnyRole: (roles: Role[]) => boolean;
    getRoleByInvitationStatus: (status: InvitationStatus) => RoleType | null;
    selectedRole: RoleType | null;
    setSelectedRole: (role: RoleType | null) => void;
    /**
     * The agency every API call is made for, sent as `X-Agency-Id`. A second
     * axis beside {@link selectedRole}, never the same one: an agency decides
     * whose data the agency routes show, never which routes exist.
     */
    selectedAgencyId: number | null;
    /** The caller's accepted memberships, in profile order. */
    agencyMemberships: RoleType[];
    switchAgency: (agencyId: number) => void;
    /**
     * Raised when a stored agency turns out to be one the profile no longer
     * lists. The notice is worded in the `dashboard` namespace, which this
     * provider — mounted in the root layout — never receives, so the shell
     * reads the flag, says it, and acknowledges it.
     */
    agencyAccessRevoked: boolean;
    acknowledgeAgencyAccessRevoked: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const { mutate: mutateCache } = useSWRConfig();
    const [error, setError] = useState<string | null>(null);
    const [profileChecked, setProfileChecked] = useState(false);
    const [selectedRole, setSelectedRole] = useState<RoleType | null>(null);
    const [selectedAgencyId, setSelectedAgencyIdState] = useState<number | null>(null);
    // The revoked-access notice is raised once per session, not per effect run:
    // the effect re-runs on every profile revalidation and would otherwise
    // stack one notice per refetch. State rather than a ref, because the shell
    // has to be re-rendered to say it — a child's effect runs before this
    // provider's, so a flag it could only read once would always be read early.
    const revokedNoticeRaised = useRef(false);
    const [agencyAccessRevoked, setAgencyAccessRevoked] = useState(false);

    const { requestOtp: requestOtpMutation, isLoading: isOtpLoading } = useRequestOtpMutation();
    const { verifyOtp: verifyOtpMutation, isLoading: isVerifyLoading } = useVerifyOtpMutation();
    const { requestEmailOtp: requestEmailOtpMutation, isLoading: isEmailOtpLoading } =
        useRequestEmailOtpMutation();
    const { verifyEmailOtp: verifyEmailOtpMutation, isLoading: isEmailVerifyLoading } =
        useVerifyEmailOtpMutation();
    const { data: profileData, isLoading: isProfileLoading, error: profileError, mutate, reset } = useProfile();

    const isLoading =
        isOtpLoading ||
        isVerifyLoading ||
        isEmailOtpLoading ||
        isEmailVerifyLoading ||
        isProfileLoading ||
        !profileChecked;
    const isAuthenticated = profileChecked && !!profileData && !!selectedRole;

    // Set the default selected role when user data is loaded, checking local storage first.
    useEffect(() => {
        if (!profileData && !profileError) return;
        const platformRoles = profileData?.roles?.filter(isActivePlatformRole) ?? [];
        if (platformRoles.length > 0) {
            let defaultRole = platformRoles[0];
            const storedRole = localStorage.getItem('selected-role');
            if (storedRole) {
                const matchingRole = platformRoles.find((role) => role.id === +storedRole);
                if (matchingRole) {
                    defaultRole = matchingRole;
                }
            }
            setSelectedRole(defaultRole);
        }
        // Which agency the panel acts for, resolved from rows the profile
        // already carries — nothing is awaited, and it is written to storage
        // before `profileChecked` flips so that everything gated on that flag
        // fetches with the header already set. Login resolves it earlier still,
        // from the verify response.
        if (profileData) {
            const { ids, stored: storedAgency, next: nextAgency } =
                resolveAgencySelection(profileData.roles);

            persistAgencySelection(nextAgency);
            setSelectedAgencyIdState(nextAgency);

            // Dashboard pages start their SWR hooks in the component body,
            // above the auth gate, so a request can leave before the profile
            // answers. If it carried a different header than the one just
            // resolved, it was answered for the wrong agency — or refused —
            // and has to be taken again now that the selection is known.
            if (storedAgency !== nextAgency) {
                mutateCache(isAgencyScopedKey, undefined, { revalidate: true });
            }

            // A stored id the profile no longer lists means the membership was
            // removed while they were away. Say so once, then carry on with a
            // remaining agency rather than leaving the panel on a 404.
            if (storedAgency && !ids.includes(storedAgency) && !revokedNoticeRaised.current) {
                revokedNoticeRaised.current = true;
                setAgencyAccessRevoked(true);
            }
        }

        // If user has no roles at all, redirect to home.
        if (profileData && profileData.roles && profileData.roles.length === 0) {
            router.push('/');
            return;
        }
        setProfileChecked(true);
    }, [profileData, profileError, router, mutateCache]);

    // Persist selectedRole changes to local storage.
    useEffect(() => {
        if (selectedRole) {
            localStorage.setItem('selected-role', selectedRole.id.toString());
        }
    }, [selectedRole]);

    /**
     * Platform roles only, both here and in {@link hasAnyRole}. Agency
     * memberships live in the same list but answer a different question — what
     * someone may do *inside one agency* — and letting them gate navigation
     * would hand the owner of any agency whatever a platform role unlocks.
     * Agency-scoped UI reads the permission list on `/agencies/me` instead.
     */
    const hasRole = useCallback((role: Role): boolean => {
        if (!profileData || !profileData.roles) return false;

        return profileData.roles.some(
            (userRole) => isActivePlatformRole(userRole) && userRole.role === role
        );
    }, [profileData]);

    const hasAnyRole = useCallback((roles: Role[]): boolean => {
        if (!profileData || !profileData.roles) return false;

        return profileData.roles.some(
            (userRole) => isActivePlatformRole(userRole) && roles.includes(userRole.role)
        );
    }, [profileData]);

    /**
     * The agencies this account may act for. Kept separate from
     * {@link selectedRole} on purpose: choosing an agency must not change what
     * the account is on the platform, and the selected platform role must not
     * change whose data is shown.
     */
    const agencyMemberships = useMemo(
        () => profileData?.roles?.filter(isActiveAgencyMembership) ?? [],
        [profileData],
    );

    const switchAgency = useCallback((agencyId: number) => {
        // Only ever an id the profile says the caller holds — never typed,
        // never from a query string.
        const isMember = agencyMemberships.some((membership) => membership.agency === agencyId);
        if (!isMember || agencyId === selectedAgencyId) return;

        // Storage first, so anything that refetches from here on already sends
        // the new header.
        setSelectedAgencyId(agencyId);
        setSelectedAgencyIdState(agencyId);

        // Every cached response belongs to the previous agency, and SWR keys are
        // bare URLs with nothing in them to tell the two apart — one survivor
        // renders one agency's rows under another's name. Revalidated rather
        // than merely dropped: a switch often lands on the route it is already
        // on, and a hook that stays mounted would otherwise sit empty forever.
        mutateCache(isAgencyScopedKey, undefined, { revalidate: true });

        // A detail route addresses a row the new agency cannot see, so the
        // switch lands on the dashboard root instead of 404ing in place.
        router.push('/dashboard');
    }, [agencyMemberships, selectedAgencyId, mutateCache, router]);

    const acknowledgeAgencyAccessRevoked = useCallback(() => setAgencyAccessRevoked(false), []);

    // get role by specific invitation status
    const getRoleByInvitationStatus = useCallback((status: InvitationStatus): RoleType | null => {
        if (!profileData || !profileData.roles) return null;
        return profileData.roles.find((userRole) => userRole.invitationStatus === status) || null;
    }, [profileData]);

    const sendOtp = async (phoneNumber: string) => {
        try {
            setError(null);
            const response = await requestOtpMutation({ phoneNumber });
            return response;
        } catch (error: unknown) {
            setError((error as ApiError).message || 'Failed to send OTP');
            throw error;
        }
    };

    const verifyOtpAndLogin = async (phoneNumber: string, otp: string) => {
        try {
            setError(null);
            const response = await verifyOtpMutation({ phoneNumber, otp });
            if (!response) throw new Error('Empty authentication response');

            storeAuthTokens(response);
            // Before anything can fetch: the login response carries the same
            // role rows the profile does, so the first agency-scoped request of
            // the session already goes out with the right header.
            persistAgencySelection(resolveAgencySelection(response.user?.roles).next);
            mutate();
            return { isNewUser: response.isNewUser === true };
        } catch (error: unknown) {
            setError((error as ApiError).message || 'Invalid OTP');
            throw error;
        }
    };

    const sendEmailOtp = async (email: string) => {
        try {
            setError(null);
            const response = await requestEmailOtpMutation({ email });
            return response;
        } catch (error: unknown) {
            setError((error as ApiError).message || 'Failed to send OTP');
            throw error;
        }
    };

    /**
     * The same tail as {@link verifyOtpAndLogin} — tokens, then the agency
     * selection resolved from the login response before anything can fetch.
     */
    const verifyEmailOtpAndLogin = async (email: string, otp: string) => {
        try {
            setError(null);
            const response = await verifyEmailOtpMutation({ email, otp });
            if (!response) throw new Error('Empty authentication response');

            storeAuthTokens(response);
            persistAgencySelection(resolveAgencySelection(response.user?.roles).next);
            mutate();
            return { isNewUser: response.isNewUser === true };
        } catch (error: unknown) {
            setError((error as ApiError).message || 'Invalid OTP');
            throw error;
        }
    };

    const completeGoogleSignIn = async (code: string) => {
        try {
            setError(null);
            const response = await exchangeGoogleSession(code);
            if (!response) throw new Error('Empty authentication response');

            storeAuthTokens(response);
            persistAgencySelection(resolveAgencySelection(response.user?.roles).next);
            mutate();
            return { isNewUser: response.isNewUser === true };
        } catch (error: unknown) {
            setError((error as ApiError).message || 'Google sign-in failed');
            throw error;
        }
    };

    const logout = () => {
        setSelectedRole(null);
        localStorage.removeItem('selected-role');
        clearLastWorkspace();
        setSelectedAgencyIdState(null);
        clearSelectedAgencyId();
        revokedNoticeRaised.current = false;
        setAgencyAccessRevoked(false);
        setError(null);
        logoutUtil();
        reset();
        // Keys are bare URLs, so anything left here would be shown to the next
        // account that signs in on this tab. After the tokens are gone, and
        // revalidated so a public page's own list refetches instead of going
        // blank. The profile is `reset` above, without a request.
        mutateCache((key) => key !== '/auth/profile', undefined, { revalidate: true });
    }

    const contextValue = useMemo(() => ({
        user: profileData || null,
        isLoading,
        isAuthenticated,
        sendOtp,
        verifyOtpAndLogin,
        sendEmailOtp,
        verifyEmailOtpAndLogin,
        completeGoogleSignIn,
        logout,
        refreshProfile: mutate,
        hasRole,
        hasAnyRole,
        getRoleByInvitationStatus,
        error,
        selectedRole,
        setSelectedRole,
        selectedAgencyId,
        agencyMemberships,
        switchAgency,
        agencyAccessRevoked,
        acknowledgeAgencyAccessRevoked,
    }), [
        profileData,
        isLoading,
        mutate,
        isAuthenticated,
        error,
        hasRole,
        hasAnyRole,
        getRoleByInvitationStatus,
        selectedRole,
        selectedAgencyId,
        agencyMemberships,
        switchAgency,
        agencyAccessRevoked,
        acknowledgeAgencyAccessRevoked,
    ]);

    return (
        <AuthContext.Provider value={contextValue}>
            {children}
        </AuthContext.Provider>
    );
};

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
