import { Suspense } from "react";
import { AnalystPipelineView } from "./analyst-pipeline-view";

export function AnalystPipelinePage() {
  return (
    <div className="flex flex-col gap-6">
      <Suspense>
        <AnalystPipelineView />
      </Suspense>
    </div>
  );
}
