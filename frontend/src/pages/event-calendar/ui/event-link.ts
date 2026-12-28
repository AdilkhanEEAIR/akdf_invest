import type { CalendarEvent, EventKind } from "@/entities/calendar-event";

export type CalendarRole = "analyst" | "board";

export const kindBorders: Record<EventKind, string> = {
  stage: "border-brand",
  decision: "border-highlight",
  answer: "border-data-info",
  contact: "border-data-success",
  exit: "border-data-graphite",
};

export function eventHref(event: CalendarEvent, role: CalendarRole): string {
  if (role === "board") {
    return `/board/applications/${event.application_id}`;
  }
  if (event.kind === "exit" && event.project_id) {
    return `/analyst/portfolio/${event.project_id}`;
  }
  const card = `/analyst/applications/${event.application_id}`;
  return event.kind === "contact" ? `${card}?tab=contacts` : card;
}

export function eventKey(event: CalendarEvent): string {
  return [event.day, event.kind, event.application_id, event.text ?? ""].join("|");
}
