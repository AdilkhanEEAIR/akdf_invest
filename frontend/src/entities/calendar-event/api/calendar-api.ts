import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { apiRequest } from "@/shared/api";
import {
  calendarEventsSchema,
  subscriptionSchema,
  subscriptionTokenSchema,
  type CalendarEvent,
  type CalendarSubscription,
} from "../model/schema";

export interface CalendarQuery {
  from: string;
  to: string;
  mine: boolean;
}

export const calendarKeys = {
  events: (query: CalendarQuery) => ["calendar", "events", query] as const,
  subscription: () => ["calendar", "subscription"] as const,
};

export async function fetchCalendar(query: CalendarQuery): Promise<CalendarEvent[]> {
  const params = new URLSearchParams({ from: query.from, to: query.to });
  if (query.mine) {
    params.set("mine", "true");
  }
  return (await apiRequest(`/calendar?${params.toString()}`, { schema: calendarEventsSchema }))
    .items;
}

export function useCalendar(query: CalendarQuery) {
  return useQuery({
    queryKey: calendarKeys.events(query),
    queryFn: () => fetchCalendar(query),
    refetchOnMount: "always",
  });
}

export function fetchSubscription(): Promise<CalendarSubscription> {
  return apiRequest("/calendar/subscription", { schema: subscriptionSchema });
}

export function useSubscription(enabled: boolean) {
  return useQuery({
    queryKey: calendarKeys.subscription(),
    queryFn: fetchSubscription,
    enabled,
  });
}

export async function createSubscription(locale: string): Promise<string> {
  const { token } = await apiRequest("/calendar/subscription", {
    method: "POST",
    body: { locale },
    schema: subscriptionTokenSchema,
  });
  return `${window.location.origin}/api/v1/calendar.ics?token=${token}`;
}

export function removeSubscription(): Promise<undefined> {
  return apiRequest("/calendar/subscription", { method: "DELETE", schema: z.undefined() });
}
