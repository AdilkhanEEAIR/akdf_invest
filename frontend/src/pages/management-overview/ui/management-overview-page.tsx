import { Suspense } from "react";
import { ManagementOverviewView } from "./management-overview-view";

export function BoardOverviewPage() {
  return (
    <Suspense>
      <ManagementOverviewView role="board" />
    </Suspense>
  );
}

export function AdminOverviewPage() {
  return (
    <Suspense>
      <ManagementOverviewView role="admin" />
    </Suspense>
  );
}
