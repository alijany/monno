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
import { useAgencies, useTours } from "./tours.api";
import { CreateTourModal } from "./tours.component.create-modal";
import { TourList } from "./tours.component.list";
import { activeTourVariants, TourCapacityStatus, tourHotelLinkCounts } from "./tours.types";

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
  const [agencyId, setAgencyId] = useState("");
  const [needsReview, setNeedsReview] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const agencies = useAgencies();
  const { data, error, isLoading, refresh } = useTours({
    agencyId: agencyId ? Number(agencyId) : undefined,
    capacityStatus: capacityStatus === "all" ? undefined : capacityStatus,
    destinationCityId: city?.id,
    needsDestinationReview: needsReview || undefined,
  });
  const visible = data?.items ?? [];
  const crawled = visible.filter(({ channel }) => channel === "website");
  const cities = crawled.filter(({ destinationCity }) => !!destinationCity).length;
  const hotelLinks = tourHotelLinkCounts(crawled.flatMap(activeTourVariants));

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.tours.roles}>
      <DashboardLayout>
        <div className="flex grow flex-col space-y-3 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">{t("title")}</h1>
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
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-3">
            <label htmlFor="tours-agency-filter" className="sr-only">{t("filters.agency")}</label>
            <select
              id="tours-agency-filter"
              className="max-w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-slate-700 focus-visible:ring-2 focus-visible:ring-primary"
              value={agencyId}
              onChange={(event) => setAgencyId(event.target.value)}
            >
              <option value="">{t("filters.allAgencies")}</option>
              {agencies.data?.items.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}
            </select>
            {CAPACITY_FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                aria-pressed={capacityStatus === filter}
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
              aria-pressed={needsReview}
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
                emptyMessage={t(agencyId || city || needsReview || capacityStatus !== "all" ? "filteredEmpty" : "empty")}
                onRetry={refresh}
              >
                {data?.items && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-x-4 gap-y-2 border-b border-line pb-3 text-sm text-slate-700">
                      <span className="font-semibold">{t("visibleTours", { shown: visible.length, total: data.total })}</span>
                      {!!crawled.length && <span>{t("cityLinks", { linked: cities, total: crawled.length })}</span>}
                      {!!hotelLinks.total && <span>{t("hotelLinks", hotelLinks)}</span>}
                    </div>
                    <TourList tours={visible} onChanged={refresh} />
                  </div>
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
