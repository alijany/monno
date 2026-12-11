'use client';

import { setCustomTags } from "@/components/clarity/clarity.service.init";
import { usePathname, useRouter } from "@/i18n/i18n.navigation";
import { Spinner } from "@/ui/atoms/ui.atoms.spinner";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { BottomNavBar } from "./dashboard.component.bottom-navbar";
import { Navbar } from "./dashboard.component.navbar";
import { Sidebar } from "./dashboard.component.sidebar";
import { useWorkspace } from "./dashboard.hook.use-workspace";

/**
 * Where a panel the account does not hold sends it: the public form that
 * creates it. An agency page asked for by name is returned to afterwards.
 */
function joinPath(refused: 'agency' | 'partner', pathname: string) {
    if (refused === 'partner') return '/for-partners/apply';
    const current = `${pathname}${window.location.search}`;
    return current === '/dashboard'
        ? '/for-agencies/register'
        : `/for-agencies/register?redirect=${encodeURIComponent(current)}`;
}

interface RootLayoutProps {
    children: React.ReactNode;
    showSidebar?: boolean;
}

export function DashboardLayout({ children, showSidebar = true }: RootLayoutProps) {
    const t = useTranslations('dashboard.shell');
    const router = useRouter();
    const pathname = usePathname();
    const { active, isRouteChecking, refused } = useWorkspace();

    // A panel the account does not hold is never shown, not even empty: the
    // public form that creates it is where the account belongs.
    useEffect(() => {
        if (refused) router.replace(joinPath(refused, pathname));
    }, [refused, pathname, router]);

    // The panel is reported on its own axis. `selectedRole` stays the account's
    // platform role: choosing a panel never changes what the account is.
    useEffect(() => {
        if (active) setCustomTags({ workspace: active });
    }, [active]);

    if (isRouteChecking || refused) {
        return (
            <div className="flex h-screen w-full items-center justify-center">
                <Spinner size="lg" />
            </div>
        );
    }

    return (
        <div className="p-4 gap-6 h-screen flex flex-col max-w-6xl mx-auto overflow-hidden relative">
            <Navbar />
            <div className="grow gap-6 flex flex-col lg:flex-row overflow-hidden pb-20 lg:pb-0">
                {showSidebar && <Sidebar className="hidden lg:flex col-span-1" />}
                <main className="col-span-4 flex flex-col grow overflow-hidden">
                    {children}
                </main>
            </div>
            <div className="hidden lg:block">
                <p className="text-[12px] text-slate-400 text-center">{t('betaNotice')}</p>
            </div>
            <BottomNavBar />
        </div>
    );
}
