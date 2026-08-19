import { createElement, type ReactElement } from 'react';
import {
    IconAlertTriangle,
    IconBan,
    IconBell,
    IconCircleCheck,
    IconDownload,
    IconKey,
    IconUserPlus,
    IconWorld,
    type IconProps,
    type TablerIcon,
} from '@tabler/icons-react';
import { NotificationEvent } from './notifications.types';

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
