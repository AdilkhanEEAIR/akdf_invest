import { EventCalendarView } from "./event-calendar-view";

export function AnalystCalendarPage() {
  return (
    <div className="flex flex-col gap-6">
      <EventCalendarView role="analyst" />
    </div>
  );
}

export function BoardCalendarPage() {
  return (
    <div className="flex flex-col gap-6">
      <EventCalendarView role="board" />
    </div>
  );
}
