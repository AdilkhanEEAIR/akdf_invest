import { PortfolioProjectView } from "./portfolio-project-view";

interface PortfolioProjectPageProps {
  params: Promise<{ id: string }>;
}

export async function PortfolioProjectPage({ params }: PortfolioProjectPageProps) {
  const { id } = await params;
  return <PortfolioProjectView projectId={id} />;
}
