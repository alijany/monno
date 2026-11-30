'use client';

import { createElement, type ReactElement } from 'react';
import {
    IconAddressBook,
    IconAlertTriangle,
    IconMessageQuestion,
    IconBan,
    IconBell,
    IconCircleCheck,
    IconCircleX,
    IconClockExclamation,
    IconCreditCard,
    IconDownload,
    IconReceiptRefund,
    IconKey,
    IconTicket,
    IconTransfer,
    IconUserPlus,
    IconWorld,
    type IconProps,
    type TablerIcon,
} from '@tabler/icons-react';
import { isolate } from '@/libs/format/format.bidi';
import { useTranslations } from 'next-intl';
import { NotificationEvent, type NotificationResponse } from './notifications.types';

/**
 * One presentation map for both notification surfaces — the page list and the
 * navbar dropdown. Adding an event here changes both at once, which is what
 * stopped them disagreeing about glyphs in the first place.
 */
interface EventPresentation {
    icon: TablerIcon;
    /** Key under the `dashboard.notifications` namespace. */
    labelKey: string;
}

const EVENT_PRESENTATION: Record<NotificationEvent, EventPresentation> = {
    [NotificationEvent.AGENCY_INVITATION]: {
        icon: IconUserPlus,
        labelKey: 'events.agency_invitation',
    },
    [NotificationEvent.AGENCY_OWNERSHIP_TRANSFERRED]: {
        icon: IconKey,
        labelKey: 'events.agency_ownership_transferred',
    },
    [NotificationEvent.AGENCY_ACTIVATED]: {
        icon: IconCircleCheck,
        labelKey: 'events.agency_activated',
    },
    [NotificationEvent.AGENCY_SUSPENDED]: {
        icon: IconBan,
        labelKey: 'events.agency_suspended',
    },
    [NotificationEvent.SCHEDULED_POST_FAILED]: {
        icon: IconAlertTriangle,
        labelKey: 'events.scheduled_post_failed',
    },
    [NotificationEvent.WEBSITE_REVIEW_DECIDED]: {
        icon: IconWorld,
        labelKey: 'events.website_review_decided',
    },
    [NotificationEvent.TOURS_IMPORTED]: {
        icon: IconDownload,
        labelKey: 'events.tours_imported',
    },
    [NotificationEvent.LEAD_ASSIGNED]: {
        icon: IconAddressBook,
        labelKey: 'events.lead_assigned',
    },
    [NotificationEvent.TRAVELER_REQUEST_RECEIVED]: {
        icon: IconMessageQuestion,
        labelKey: 'events.traveler_request_received',
    },
    [NotificationEvent.CRAWL_SOURCE_OVERDUE]: {
        icon: IconClockExclamation,
        labelKey: 'events.crawl_source_overdue',
    },
    [NotificationEvent.TOUR_ORDER_REQUESTED]: {
        icon: IconTicket,
        labelKey: 'events.tour_order_requested',
    },
    [NotificationEvent.TOUR_ORDER_CONFIRMED]: {
        icon: IconCircleCheck,
        labelKey: 'events.tour_order_confirmed',
    },
    [NotificationEvent.TOUR_ORDER_DECLINED]: {
        icon: IconCircleX,
        labelKey: 'events.tour_order_declined',
    },
    [NotificationEvent.TOUR_ORDER_PAID]: {
        icon: IconCreditCard,
        labelKey: 'events.tour_order_paid',
    },
    [NotificationEvent.TOUR_ORDER_FINAL_CONFIRMED]: {
        icon: IconCircleCheck,
        labelKey: 'events.tour_order_final_confirmed',
    },
    [NotificationEvent.TOUR_ORDER_REFUND_PENDING]: {
        icon: IconReceiptRefund,
        labelKey: 'events.tour_order_refund_pending',
    },
    [NotificationEvent.TOUR_ORDER_REFUND_REQUESTED]: {
        icon: IconReceiptRefund,
        labelKey: 'events.tour_order_refund_requested',
    },
    [NotificationEvent.TOUR_ORDER_REFUNDED]: {
        icon: IconReceiptRefund,
        labelKey: 'events.tour_order_refunded',
    },
    [NotificationEvent.TOUR_ORDER_PAID_OUT]: {
        icon: IconTransfer,
        labelKey: 'events.tour_order_paid_out',
    },
};

/**
 * Rows written before typed events existed carry no `event`, and a future
 * backend event reaches this build as an unknown string. Both fall back to the
 * bell, so an old row renders with its message rather than crashing.
 */
export function getEventPresentation(
    event?: NotificationEvent | null,
): EventPresentation | undefined {
    return event ? EVENT_PRESENTATION[event] : undefined;
}

/**
 * Returns the rendered glyph rather than the component behind it: binding an
 * icon component to a local during render is what `react-hooks/static-components`
 * forbids.
 */
export function renderEventIcon(
    event: NotificationEvent | null | undefined,
    props: IconProps,
): ReactElement {
    return createElement(getEventPresentation(event)?.icon ?? IconBell, props);
}

/** ICU arguments for a body sentence, read out of the row's `metadata`. */
type BodyParams = Record<string, string | number>;

const text = (value: unknown): string | undefined =>
    typeof value === 'string' && value.trim() ? value : undefined;

/**
 * How each event turns its row's `metadata` into the arguments of
 * `dashboard.notifications.body.<event>`.
 *
 * Returning undefined means this row cannot supply a value the sentence
 * interpolates — every row written before the call sites carried display values
 * in `metadata` — and the caller falls back to the stored `message`.
 */
const EVENT_BODY_PARAMS: Record<
    NotificationEvent,
    (metadata: Record<string, unknown>) => BodyParams | undefined
> = {
    [NotificationEvent.AGENCY_INVITATION]: metadata => {
        const agencyName = text(metadata.agencyName);
        return agencyName ? { agencyName } : undefined;
    },
    [NotificationEvent.AGENCY_OWNERSHIP_TRANSFERRED]: metadata => {
        const agencyName = text(metadata.agencyName);
        return agencyName ? { agencyName } : undefined;
    },
    [NotificationEvent.AGENCY_ACTIVATED]: metadata => {
        const agencyName = text(metadata.agencyName);
        return agencyName ? { agencyName } : undefined;
    },
    [NotificationEvent.AGENCY_SUSPENDED]: metadata => {
        const agencyName = text(metadata.agencyName);
        const reason = text(metadata.reason);
        // The reason is what separates a suspension notice from a broken panel,
        // so a row without one is not rendered from the event at all.
        return agencyName && reason ? { agencyName, reason } : undefined;
    },
    // Nothing is interpolated, so this one renders from the event even for the
    // oldest rows.
    [NotificationEvent.SCHEDULED_POST_FAILED]: () => ({}),
    [NotificationEvent.WEBSITE_REVIEW_DECIDED]: metadata => {
        const agencyName = text(metadata.agencyName);
        const decision = text(metadata.decision);
        if (!agencyName || !decision) return undefined;
        // The rejection note is optional; `hasNote` is what the message selects
        // on, because ICU `select` cannot branch on arbitrary free text.
        const note = text(metadata.note);
        return { agencyName, decision, hasNote: note ? 'yes' : 'no', note: note ?? '' };
    },
    [NotificationEvent.TOURS_IMPORTED]: metadata =>
        typeof metadata.count === 'number' ? { count: metadata.count } : undefined,
    // An erased lead's alert keeps only its id, so it falls back to the
    // stored message, which never names the lead.
    [NotificationEvent.LEAD_ASSIGNED]: metadata => {
        const leadTitle = text(metadata.leadTitle);
        const actorName = text(metadata.actorName);
        return leadTitle && actorName
            ? { leadTitle: isolate(leadTitle), actorName: isolate(actorName) }
            : undefined;
    },
    // Erasure leaves only the request id, so an erased row falls back to the
    // stored generic message. The body never carries contact or message text.
    [NotificationEvent.TRAVELER_REQUEST_RECEIVED]: metadata => {
        const tourTitle = text(metadata.tourTitle);
        return tourTitle ? { tourTitle: isolate(tourTitle) } : undefined;
    },
    [NotificationEvent.CRAWL_SOURCE_OVERDUE]: metadata => {
        const agencyName = text(metadata.agencyName);
        return agencyName ? { agencyName } : undefined;
    },
    // Metadata is `{reference, tourTitle, travelerCount}`; never the
    // traveler's phone or note.
    [NotificationEvent.TOUR_ORDER_REQUESTED]: metadata => {
        const reference = text(metadata.reference);
        const tourTitle = text(metadata.tourTitle);
        return reference && tourTitle && typeof metadata.travelerCount === 'number'
            ? { reference, tourTitle: isolate(tourTitle), count: metadata.travelerCount }
            : undefined;
    },
    [NotificationEvent.TOUR_ORDER_CONFIRMED]: metadata => {
        const reference = text(metadata.reference);
        return reference ? { reference } : undefined;
    },
    [NotificationEvent.TOUR_ORDER_DECLINED]: metadata => {
        const reference = text(metadata.reference);
        return reference ? { reference } : undefined;
    },
    // Sent to the traveler and to the agency's members alike, so the body
    // names only what both share.
    [NotificationEvent.TOUR_ORDER_PAID]: metadata => {
        const reference = text(metadata.reference);
        return reference ? { reference } : undefined;
    },
    [NotificationEvent.TOUR_ORDER_FINAL_CONFIRMED]: metadata => {
        const reference = text(metadata.reference);
        return reference ? { reference } : undefined;
    },
    [NotificationEvent.TOUR_ORDER_REFUND_PENDING]: metadata => {
        const reference = text(metadata.reference);
        return reference ? { reference } : undefined;
    },
    [NotificationEvent.TOUR_ORDER_REFUND_REQUESTED]: metadata => {
        const reference = text(metadata.reference);
        return reference ? { reference } : undefined;
    },
    [NotificationEvent.TOUR_ORDER_REFUNDED]: metadata => {
        const reference = text(metadata.reference);
        return reference ? { reference } : undefined;
    },
    [NotificationEvent.TOUR_ORDER_PAID_OUT]: metadata => {
        const reference = text(metadata.reference);
        const amount = metadata.amountMinor;
        return reference && typeof amount === 'number'
            ? { reference: isolate(reference), amount }
            : undefined;
    },
};

/**
 * The line a reader sees, in their language.
 *
 * `message` is a Persian sentence frozen into the row when the event happened,
 * so it can never be anything but Persian. The body is re-rendered here from
 * `event` plus `metadata` instead — the same rule
 * (`docs/engine/notifications.md`, "The model") that already derives the icon
 * and the label, extended to the sentence. The stored `message` remains the
 * fallback for an unknown event and for rows written before the call sites
 * carried their display values.
 */
export function useNotificationBody() {
    const t = useTranslations('dashboard.notifications');
    type Key = Parameters<typeof t>[0];

    return function notificationBody(
        notification: Pick<NotificationResponse, 'event' | 'message' | 'metadata'>,
    ): string {
        const build = notification.event
            ? EVENT_BODY_PARAMS[notification.event]
            : undefined;
        if (!build) return notification.message;

        const params = build(notification.metadata ?? {});
        if (!params) return notification.message;

        return t(`body.${notification.event}` as Key, params);
    };
}
