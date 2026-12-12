import { AnalystComparisonView } from "./analyst-comparison-view";

interface AnalystComparisonPageProps {
  params: Promise<{ id: string }>;
}

export async function AnalystComparisonPage({ params }: AnalystComparisonPageProps) {
  const { id } = await params;
  return <AnalystComparisonView applicationId={id} />;
}
