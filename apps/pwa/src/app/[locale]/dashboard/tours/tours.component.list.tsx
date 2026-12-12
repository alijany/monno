"use client";

import { Link } from "@/i18n/i18n.navigation";
import { onSaleTone, priceText, soldOutTone } from "@/libs/format/format.tour";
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
import { useSetDeparturesAvailability, useSetVariantAvailability, useTourHotelReviews } from "./tours.api";
import { VariantEditor } from "./tours.component.variant-editor";
import {
  Tour,
  TourHotelReview,
  TourLocationResolution,
  TourVariant,
  activeTourVariants,
  tourDestinationLabel,
  tourHotelLinkCounts,
} from "./tours.types";

const resolutionStyles: Partial<Record<TourLocationResolution, string>> = {
  ambiguous: "bg-amber-50 text-amber-700 ring-amber-100",
  unmatched: "bg-slate-50 text-slate-500 ring-slate-200",
};
function StatusChip({ soldOut }: { soldOut: boolean }) {
  const t = useTranslations("dashboard.tours");
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ring-1",
        soldOut ? soldOutTone : onSaleTone
      )}
    >
      {t("fields.capacity", { value: t(soldOut ? "availability.soldOut" : "availability.onSale") })}
    </span>
  );
}

function VariantRow({
  tourId,
  variant,
  review,
  onChanged,
}: {
  tourId: number;
  variant: TourVariant;
  review?: TourHotelReview;
  onChanged?: () => void;
}) {
  const t = useTranslations("dashboard.tours");
  const reason = useTranslations("dashboard.hotels.crawled.reasons");
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const setAvailability = useSetVariantAvailability(tourId, variant.id);
  const flip = async () => {
    await setAvailability.submit({ soldOut: !variant.soldOut });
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
              ? priceText(
                  {
                    amount: variant.priceAmount,
                    currency: variant.priceCurrency,
                    addOnAmount: variant.priceAddOnAmount,
                    addOnCurrency: variant.priceAddOnCurrency,
                  },
                  {
                    amount: (value) => format.number(value, "integer"),
                    currency: currencyName,
                  }
                )
              : t("unknown")}
          </span>
        </div>
        {variant.hotel ? (
          <p className="mt-1.5 text-xs font-medium text-emerald-800">
            {t("catalogHotel", { name: variant.hotel.name })}
          </p>
        ) : review?.confirmedHotel ? (
          <p className="mt-1.5 text-xs font-medium text-sky-800">
            {t("hotelAwaitingCrawl", { name: review.confirmedHotel.name })}
          </p>
        ) : variant.hotelMatch && variant.hotelMatch !== "matched" ? (
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
            <p className="font-medium text-amber-900">
              {review?.suggestions.length
                ? t("hotelSuggestions", { names: format.list(review.suggestions.slice(0, 2).map(({ name }) => name)) })
                : variant.hotelMatch === "not_found"
                  ? t("noExactHotelName")
                  : reason(`${variant.hotelMatch}.label`)}
            </p>
            {(review?.canConfirm || !!review?.suggestions.length) && (
              <Link href={`/dashboard/hotels/crawled-options?variantId=${variant.id}`}
                className="rounded font-semibold text-primary underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-primary">
                {t("reviewHotel")}
              </Link>
            )}
          </div>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <StatusChip soldOut={variant.soldOut} />
        <Button
          variant="outline"
          size="sm"
          onClick={flip}
          disabled={setAvailability.isLoading}
        >
          {t(
            variant.soldOut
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
  const needsHotelReview = variants.some(({ hotelMatch, hotel }) => hotelMatch && !hotel);
  const review = useTourHotelReviews(needsHotelReview ? tour.id : undefined);
  const byName = new Map(review.data?.items.map((item) => [item.hotelText, item]));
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
          {review.error && (
            <p role="status" className="mb-3 text-xs text-slate-600">
              {t("hotelReviewUnavailable")}{" "}
              <button type="button" onClick={review.refresh} className="font-semibold text-primary underline">
                {t("refresh")}
              </button>
            </p>
          )}
          {variants
            .slice()
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
            .map((variant) => (
              <VariantRow
                key={variant.id}
                tourId={tour.id}
                variant={variant}
                review={byName.get(variant.hotelName ?? null)}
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
  const setAvailability = useSetDeparturesAvailability(tour.id);
  const [expanded, setExpanded] = useState(false);
  const variants = activeTourVariants(tour);
  const destination = tourDestinationLabel(tour, locale);
  // Departure dates are UTC midnights of a calendar day.
  const today = new Date().setHours(0, 0, 0, 0);
  const departures = (tour.departures ?? []).filter(
    ({ sourceStatus, departureDate }) =>
      sourceStatus === "active" &&
      (!departureDate || Date.parse(departureDate) >= today)
  );
  const departureCount = departures.filter(
    ({ departureDate }) => departureDate
  ).length;
  // Marks every open date full, or clears the marks. A tour sold out by its
  // bookings or its hotel options has no mark to clear.
  const flipIds = departures
    .filter(({ soldOut }) => soldOut === tour.soldOut)
    .map(({ id }) => id);
  const resolution =
    tour.destinationResolution === "ambiguous" ||
    tour.destinationResolution === "unmatched"
      ? tour.destinationResolution
      : undefined;
  const hasVariants = variants.length > 0;
  const links = tourHotelLinkCounts(variants);
  const flip = async () => {
    await setAvailability.submit({
      departureIds: flipIds,
      soldOut: !tour.soldOut,
    });
    onChanged?.();
  };
  const priceFormatters = {
    amount: (value: number) => format.number(value, "integer"),
    currency: currencyName,
  };
  const priceAt = (amount: number, addOnAmount?: number) =>
    priceText(
      {
        amount,
        currency: tour.priceCurrency,
        addOnAmount,
        addOnCurrency: tour.priceAddOnCurrency,
      },
      priceFormatters
    );
  const price =
    tour.priceAmount == null
      ? t("unknown")
      : tour.priceToAmount != null &&
        (tour.priceToAmount !== tour.priceAmount ||
          tour.priceToAddOnAmount !== tour.priceAddOnAmount)
      ? t("priceRange", {
          from: priceAt(tour.priceAmount, tour.priceAddOnAmount),
          to: priceAt(tour.priceToAmount, tour.priceToAddOnAmount),
        })
      : priceAt(tour.priceAmount, tour.priceAddOnAmount);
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
            <StatusChip soldOut={tour.soldOut} />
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
        {flipIds.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={flip}
            disabled={setAvailability.isLoading}
          >
            {t(tour.soldOut ? "actions.renew" : "actions.full")}
          </Button>
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
        <span>
          {t("fields.destination", { value: destination ?? t("unknown") })}
        </span>
        {tour.channel === "website" && tour.destinationCity && (
          <span className="font-medium text-emerald-800">{t("mappedCity")}</span>
        )}
        <span>
          {t("fields.departure", {
            value: tour.departureDate
              ? format.dateTime(new Date(tour.departureDate), "short")
              : t("unknown"),
          })}
        </span>
        {departureCount > 0 && (
          <span>{t("fields.departureCount", { count: departureCount })}</span>
        )}
        {tour.nights != null && (
          <span>{t("fields.nights", { count: tour.nights })}</span>
        )}
        <span className="font-medium text-slate-600">{t("fields.price", { value: price })}</span>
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
            aria-expanded={expanded}
            className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-canvas focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("variants", { count: variants.length })}
            {!!links.total && (
              <span className={links.linked < links.total ? "text-amber-900" : "text-emerald-800"}>
                {t("hotelLinks", links)}
              </span>
            )}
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
