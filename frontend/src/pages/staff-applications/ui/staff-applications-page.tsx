import { Suspense } from "react";
import { StaffApplicationsView } from "./staff-applications-view";

export function BoardApplicationsPage() {
  return (
    <Suspense>
      <StaffApplicationsView role="board" />
    </Suspense>
  );
}

export function AdminApplicationsPage() {
  return (
    <Suspense>
      <StaffApplicationsView role="admin" />
    </Suspense>
  );
}
