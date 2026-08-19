import { fetcher } from "@/libs/api/api.util.fetcher";
import { useSwrHelper } from "@/libs/api/api.hook.use-swr-helper";
import useSWR, { mutate } from "swr";
import {
  GetNotificationsResponse,
  NotificationsFilters,
} from "./notifications.types";

function buildNotificationsQueryString(filters: NotificationsFilters): string {
    const params = new URLSearchParams();
    // An absent filter must stay absent: serialising `isRead: undefined` as
    // `isRead=` makes the "all" chip look like an explicit false to the API.
    for (const [key, value] of Object.entries(filters)) {
        if (value === undefined || value === null || value === '') continue;
        params.set(key, value.toString());
    }
    return params.toString();
}

export function useNotifications(filters: NotificationsFilters) {
    const query = buildNotificationsQueryString(filters);
    const swr = useSWR<GetNotificationsResponse>(`/notifications?${query}`, fetcher);
    return useSwrHelper(swr);
}

export function useUnreadCount() {
    const swr = useSWR<{ count: number }>('/notifications/unread-count', fetcher);
    return useSwrHelper(swr);
}

export async function markAsRead(notificationId: number) {
    return fetcher(`/notifications/${notificationId}/read`, {
        method: 'PATCH',
    });
}

export async function markAsUnread(notificationId: number) {
    return fetcher(`/notifications/${notificationId}/unread`, {
        method: 'PATCH',
    });
}

export async function markAllAsRead() {
    return fetcher('/notifications/mark-all-read', {
        method: 'POST',
    });
}

/**
 * Read state is shared by every notification surface, so changing it has to
 * revalidate all of them. The bell's unread-only list and the page's list hold
 * different cache keys, and refreshing only the surface that acted left the
 * other one listing rows it claims to have filtered out.
 */
export function refreshNotifications() {
    return mutate(key => typeof key === 'string' && key.startsWith('/notifications'));
}
