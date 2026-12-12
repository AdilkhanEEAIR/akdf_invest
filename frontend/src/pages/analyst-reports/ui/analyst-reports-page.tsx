import { AnalystReportsView } from "./analyst-reports-view";

interface AnalystReportsPageProps {
  params: Promise<{ id: string }>;
}

export async function AnalystReportsPage({ params }: AnalystReportsPageProps) {
  const { id } = await params;
  return <AnalystReportsView applicationId={id} />;
}
