import { Navbar } from "./dashboard.component.navbar";
import { Sidebar } from "./dashboard.component.sidebar";
import { BottomNavBar } from "./dashboard.component.bottom-navbar";
import { useTranslations } from "next-intl";

interface RootLayoutProps {
    children: React.ReactNode;
    showSidebar?: boolean;
}

export function DashboardLayout({ children, showSidebar = true }: RootLayoutProps) {
    const t = useTranslations('dashboard.shell');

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
