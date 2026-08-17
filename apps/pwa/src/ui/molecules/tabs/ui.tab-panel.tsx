import React, { createContext, useContext, useState } from "react";
import { cn } from "@/libs/style/style.util.helpers";
import { TabItem } from "./ui.tabs";

interface TabContextValue {
  activeTab: string;
  setActiveTab: (id: string) => void;
}

const TabContext = createContext<TabContextValue | undefined>(undefined);

function useTabContext() {
  const context = useContext(TabContext);
  if (!context) {
    throw new Error("Tab components must be used within a TabPanel");
  }
  return context;
}

export interface TabPanelProps {
  tabs: TabItem[];
  defaultTab?: string;
  className?: string;
  children: React.ReactNode;
}

export function TabPanel({
  tabs,
  defaultTab,
  className,
  children,
}: TabPanelProps) {
  const [activeTab, setActiveTab] = useState<string>(
    defaultTab || (tabs.length > 0 ? tabs[0].id : "")
  );

  return (
    <TabContext.Provider value={{ activeTab, setActiveTab }}>
      <div className={cn("w-full", className)}>{children}</div>
    </TabContext.Provider>
  );
}

export interface TabNavProps {
  tabs: TabItem[];
  className?: string;
  variant?: "pills" | "underline";
}

export function TabNav({ tabs, className, variant = "pills" }: TabNavProps) {
  const { activeTab, setActiveTab } = useTabContext();

  return (
    <div className={cn("flex gap-2 overflow-x-auto pb-2 no-scrollbar", className)}>
      {tabs.map((tab) => (
        <TabButton
          key={tab.id}
          isActive={activeTab === tab.id}
          onClick={() => setActiveTab(tab.id)}
          count={tab.count}
          variant={variant}
        >
          {tab.label}
        </TabButton>
      ))}
    </div>
  );
}

interface TabButtonProps {
  children: React.ReactNode;
  isActive: boolean;
  onClick: () => void;
  count?: number;
  variant: "pills" | "underline";
}

function TabButton({
  children,
  isActive,
  onClick,
  count,
  variant,
}: TabButtonProps) {
  if (variant === "pills") {
    return (
      <button
        onClick={onClick}
        className={cn(
          "flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors duration-200 ease-out whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          isActive
            ? "bg-primary text-primary-ink"
            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
        )}
      >
        <span>{children}</span>
        {typeof count !== "undefined" && (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs",
              isActive
                ? "bg-primary-ink/10 text-primary-ink"
                : "bg-slate-200 text-slate-600"
            )}
          >
            {count}
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors duration-200 ease-out whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        isActive
          ? "border-primary text-primary-700"
          : "border-transparent text-slate-500 hover:text-slate-800"
      )}
    >
      <span>{children}</span>
      {typeof count !== "undefined" && (
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs",
            isActive
              ? "bg-primary-50 text-primary-700"
              : "bg-slate-100 text-slate-500"
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}

interface TabContentProps {
  tabId: string;
  children: React.ReactNode;
  className?: string;
}

export function TabContent({ tabId, children, className }: TabContentProps) {
  const { activeTab } = useTabContext();

  if (activeTab !== tabId) {
    return null;
  }

  return (
    <div className={cn("animate-fadeIn", className)}>
      {children}
    </div>
  );
}
