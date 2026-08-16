"use client";

import { useCurrencyFormatter } from "@/libs/format/format.util";
import { cn } from "@/libs/style/style.util.helpers";
import { Button } from "@/ui/atoms";
import {
  IconChevronDown,
  IconExternalLink,
  IconPencil,
} from "@tabler/icons-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useSetTourCapacity, useSetVariantCapacity } from "./tours.api";
import { VariantEditor } from "./tours.component.variant-editor";
import {
  Tour,
  TourCapacityStatus,
  TourLocationResolution,
  TourVariant,
  tourDestinationLabel,
} from "./tours.types";

const capacityStyles: Record<TourCapacityStatus, string> = {
  available: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  filled: "bg-rose-50 text-rose-700 ring-rose-100",
  unknown: "bg-slate-50 text-slate-500 ring-slate-200",
};
const resolutionStyles: Partial<Record<TourLocationResolution, string>> = {
  ambiguous: "bg-amber-50 text-amber-700 ring-amber-100",
  unmatched: "bg-slate-50 text-slate-500 ring-slate-200",
};
const activeVariants = (tour: Tour) =>
  (tour.variants ?? []).filter((variant) => variant.sourceStatus !== "removed");

function StatusChip({ status }: { status: TourCapacityStatus }) {
  const t = useTranslations("dashboard.tours");
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ring-1",
        capacityStyles[status]
      )}
    >
      {t(`capacity.${status}`)}
    </span>
  );
}

function VariantRow({
  tourId,
  variant,
  onChanged,
}: {
  tourId: number;
  variant: TourVariant;
  onChanged?: () => void;
}) {
  const t = useTranslations("dashboard.tours");
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const setVariantCapacity = useSetVariantCapacity(tourId, variant.id);
  const flip = async () => {
    await setVariantCapacity.submit({
      status: variant.capacityStatus === "filled" ? "available" : "filled",
    });
    onChanged?.();
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3 first:border-0 first:pt-0">
      <div className="min-w-0">
        <div className="font-medium text-slate-700">
          {variant.hotelName ?? t("unknown")}
          {variant.hotelStars != null && (
            <span className="ms-1 text-amber-500">
              {"★".repeat(Math.min(variant.hotelStars, 5))}
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-slate-500">
          <span>{variant.roomBasis ?? t("notRecorded")}</span>
          <span>
            {variant.priceAmount != null
              ? `${format.number(
                  variant.priceAmount,
                  "integer"
                )} ${currencyName(variant.priceCurrency)}`
              : t("unknown")}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <StatusChip status={variant.capacityStatus} />
        <Button
          variant="outline"
          size="sm"
          onClick={flip}
          disabled={setVariantCapacity.isLoading}
        >
          {t(
            variant.capacityStatus === "filled"
              ? "actions.renew"
              : "actions.full"
          )}
        </Button>
      </div>
    </div>
  );
}

function VariantsPanel({
  tour,
  variants,
  onChanged,
}: {
  tour: Tour;
  variants: TourVariant[];
  onChanged?: () => void;
}) {
  const t = useTranslations("dashboard.tours");
  const [editing, setEditing] = useState(false);
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
      {editing ? (
        <VariantEditor
          tour={tour}
          onDone={(changed) => {
            setEditing(false);
            if (changed) onChanged?.();
          }}
        />
      ) : (
        <>
          <div className="mb-3 flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditing(true)}
            >
              <IconPencil className="me-1 size-4" />
              {t("actions.editVariants")}
            </Button>
          </div>
          {variants
            .slice()
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            .map((variant) => (
              <VariantRow
                key={variant.id}
                tourId={tour.id}
                variant={variant}
                onChanged={onChanged}
              />
            ))}
        </>
      )}
    </div>
  );
}

export function TourRow({
  tour,
  onChanged,
}: {
  tour: Tour;
  onChanged?: () => void;
}) {
  const t = useTranslations("dashboard.tours");
  const locale = useLocale();
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const setCapacity = useSetTourCapacity(tour.id);
  const [expanded, setExpanded] = useState(false);
  const variants = activeVariants(tour);
  const destination = tourDestinationLabel(tour, locale);
  const resolution =
    tour.destinationResolution === "ambiguous" ||
    tour.destinationResolution === "unmatched"
      ? tour.destinationResolution
      : undefined;
  const hasVariants = variants.length > 0;
  const flip = async () => {
    await setCapacity.submit({
      status: tour.capacityStatus === "filled" ? "available" : "filled",
    });
    onChanged?.();
  };
  const price =
    tour.priceAmount == null
      ? t("unknown")
      : tour.priceToAmount != null && tour.priceToAmount !== tour.priceAmount
      ? t("priceRange", {
          from: `${format.number(tour.priceAmount, "integer")} ${currencyName(
            tour.priceCurrency
          )}`,
          to: `${format.number(tour.priceToAmount, "integer")} ${currencyName(
            tour.priceCurrency
          )}`,
        })
      : `${format.number(tour.priceAmount, "integer")} ${currencyName(
          tour.priceCurrency
        )}`;
  return (
    <article className="space-y-3 rounded-2xl border border-slate-100 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-slate-800">
              {tour.title ?? destination ?? t("unknown")}
            </h2>
            {tour.sourceUrl && (
              <a
                href={tour.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-slate-400 hover:text-slate-600"
                aria-label={t("sourceLink")}
              >
                <IconExternalLink className="size-4" />
              </a>
            )}
            <StatusChip status={tour.capacityStatus} />
            {resolution && resolutionStyles[resolution] && (
              <span
                title={t(`resolutionHelp.${resolution}`)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-medium ring-1",
                  resolutionStyles[resolution]
                )}
              >
                {t(`resolution.${resolution}`)}
              </span>
            )}
          </div>
          <p className="mt-1 text-[12px] text-slate-400">
            {tour.agency?.name} · {t(`channels.${tour.channel}`)}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={flip}
          disabled={setCapacity.isLoading}
        >
          {t(
            tour.capacityStatus === "filled" ? "actions.renew" : "actions.full"
          )}
        </Button>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
        <span>
          {t("fields.destination", { value: destination ?? t("unknown") })}
        </span>
        <span>
          {t("fields.departure", {
            value: tour.departureDate
              ? format.dateTime(new Date(tour.departureDate), "short")
              : t("unknown"),
          })}
        </span>
        {tour.nights != null && (
          <span>{t("fields.nights", { count: tour.nights })}</span>
        )}
        <span className="font-medium text-slate-600">{price}</span>
      </div>
      {!!tour.destinationResolutionCandidates?.length && (
        <p className="text-[11px] text-slate-400">
          {t("resolutionCandidates", {
            candidates: tour.destinationResolutionCandidates
              .map((candidate) => candidate.name)
              .join(t("or")),
          })}
        </p>
      )}
      {hasVariants && (
        <>
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-slate-600 hover:text-slate-800"
          >
            {t("variants", { count: variants.length })}
            <IconChevronDown
              className={cn(
                "size-3.5 transition-transform",
                expanded && "rotate-180"
              )}
            />
          </button>
          {expanded && (
            <VariantsPanel
              tour={tour}
              variants={variants}
              onChanged={onChanged}
            />
          )}
        </>
      )}
    </article>
  );
}

export function TourList({
  tours,
  onChanged,
}: {
  tours: Tour[];
  onChanged?: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {tours.map((tour) => (
        <TourRow key={tour.id} tour={tour} onChanged={onChanged} />
      ))}
    </div>
  );
}
