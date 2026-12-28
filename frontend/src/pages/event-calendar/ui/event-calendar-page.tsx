import { EventCalendarView } from "./event-calendar-view";

export function AnalystCalendarPage() {
  return (
    <div className="flex max-w-[80rem] flex-col gap-6">
      <EventCalendarView role="analyst" />
    </div>
  );
}

export function BoardCalendarPage() {
  return (
    <div className="flex max-w-[80rem] flex-col gap-6">
      <EventCalendarView role="board" />
    </div>
  );
}
