import { Suspense } from "react";
import { AnalystApplicationView } from "./analyst-application-view";

interface AnalystApplicationPageProps {
  params: Promise<{ id: string }>;
}

export async function AnalystApplicationPage({ params }: AnalystApplicationPageProps) {
  const { id } = await params;
  return (
    <Suspense>
      <AnalystApplicationView applicationId={id} />
    </Suspense>
  );
}
