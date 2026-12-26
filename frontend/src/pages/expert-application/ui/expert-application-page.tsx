import { ExpertApplicationView } from "./expert-application-view";

interface ExpertApplicationPageProps {
  params: Promise<{ id: string }>;
}

export async function ExpertApplicationPage({ params }: ExpertApplicationPageProps) {
  const { id } = await params;
  return <ExpertApplicationView applicationId={id} />;
}
