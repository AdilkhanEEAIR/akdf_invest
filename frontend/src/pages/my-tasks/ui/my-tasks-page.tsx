import { MyTasksView } from "./my-tasks-view";

export function MyTasksPage() {
  return (
    <div className="flex max-w-[80rem] flex-col gap-6">
      <MyTasksView />
    </div>
  );
}
