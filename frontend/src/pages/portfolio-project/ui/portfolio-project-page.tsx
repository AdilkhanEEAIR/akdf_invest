import { Suspense } from "react";
import { PortfolioProjectView } from "./portfolio-project-view";

interface ProjectPageProps {
  params: Promise<{ id: string }>;
}

export async function AnalystProjectPage({ params }: ProjectPageProps) {
  const { id } = await params;
  return (
    <Suspense>
      <PortfolioProjectView projectId={id} area="analyst" />
    </Suspense>
  );
}

export async function BoardProjectPage({ params }: ProjectPageProps) {
  const { id } = await params;
  return (
    <Suspense>
      <PortfolioProjectView projectId={id} area="board" />
    </Suspense>
  );
}
