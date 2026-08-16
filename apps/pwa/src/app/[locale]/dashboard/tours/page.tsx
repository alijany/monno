"use client";

import { RoleProtectedRoute } from "@/components/auth/auth.component.role-protected-route";
import { RouteItems } from "@/components/dashboard/dashboard.constants.route-groups";
import { DashboardLayout } from "@/components/dashboard/dashboard.layout";
import { CitySelect } from "@/components/locations/locations.component.city-select";
import { LocationCity } from "@/libs/locations/locations.types";
import { cn } from "@/libs/style/style.util.helpers";
import { Button } from "@/ui/atoms";
import { DataView } from "@/ui/molecules";
import { IconPlus, IconRefresh } from "@tabler/icons-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useTours } from "./tours.api";
import { CreateTourModal } from "./tours.component.create-modal";
import { TourList } from "./tours.component.list";
import { TourCapacityStatus } from "./tours.types";

const CAPACITY_FILTERS: Array<TourCapacityStatus | "all"> = [
  "all",
  "available",
  "filled",
  "unknown",
];

export default function ToursPage() {
  const t = useTranslations("dashboard.tours");
  const [capacityStatus, setCapacityStatus] = useState<
    TourCapacityStatus | "all"
  >("all");
  const [city, setCity] = useState<LocationCity | null>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const { data, error, isLoading, refresh } = useTours({
    capacityStatus: capacityStatus === "all" ? undefined : capacityStatus,
    destinationCityId: city?.id,
    needsDestinationReview: needsReview || undefined,
  });

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.tours.roles}>
      <DashboardLayout>
        <div className="flex grow flex-col space-y-3 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-4">
            <div>
              <div className="font-bold">{t("title")}</div>
              <div className="text-[12px] text-slate-400">{t("intro")}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={refresh}>
                <IconRefresh className="me-1 size-4" />
                {t("refresh")}
              </Button>
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <IconPlus className="me-1 size-4" />
                {t("create")}
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2">
            {CAPACITY_FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setCapacityStatus(filter)}
                className={cn(
                  "rounded-xl px-3 py-1.5 text-[13px] font-medium transition-colors",
                  capacityStatus === filter
                    ? "bg-primary text-primary-ink"
                    : "text-slate-500 hover:bg-slate-50"
                )}
              >
                {t(`filters.${filter}`)}
              </button>
            ))}
            <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-slate-200" />
            <div className="w-52">
              <CitySelect
                value={city}
                onChange={setCity}
                size="sm"
                placeholder={t("destinationPlaceholder")}
              />
            </div>
            <button
              type="button"
              onClick={() => setNeedsReview((value) => !value)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-[13px] font-medium transition-colors",
                needsReview
                  ? "bg-amber-50 text-amber-700"
                  : "text-slate-500 hover:bg-slate-50"
              )}
            >
              {t("filters.needsReview")}
            </button>
          </div>
          <div className="grow overflow-auto">
            <div className="rounded-2xl bg-white p-4">
              <DataView
                data={data}
                error={error}
                isLoading={isLoading}
                isEmpty={(loaded) => !loaded?.items.length}
                emptyMessage={t("empty")}
                onRetry={refresh}
              >
                {data?.items && (
                  <TourList tours={data.items} onChanged={refresh} />
                )}
              </DataView>
            </div>
          </div>
        </div>
        <CreateTourModal
          isOpen={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={refresh}
        />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
