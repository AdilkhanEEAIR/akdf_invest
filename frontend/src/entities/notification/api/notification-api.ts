import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";
import { notificationPageSchema, type NotificationPage } from "../model/schema";

export const NOTIFICATIONS_REFRESH_MS = 60_000;

export const notificationKeys = {
  latest: () => ["notifications", "latest"] as const,
};

export function fetchNotifications(): Promise<NotificationPage> {
  return apiRequest("/notifications?page_size=10", { schema: notificationPageSchema });
}

export function markNotificationRead(id: string): Promise<undefined> {
  return apiRequest(`/notifications/${id}/read`, { method: "POST", schema: z.undefined() });
}

export function markAllNotificationsRead(): Promise<undefined> {
  return apiRequest("/notifications/read-all", { method: "POST", schema: z.undefined() });
}

export function useNotifications(enabled: boolean) {
  return useQuery({
    queryKey: notificationKeys.latest(),
    queryFn: fetchNotifications,
    enabled,
    refetchInterval: NOTIFICATIONS_REFRESH_MS,
  });
}
