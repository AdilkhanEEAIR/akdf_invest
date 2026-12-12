import { BoardApplicationView } from "./board-application-view";

interface BoardApplicationPageProps {
  params: Promise<{ id: string }>;
}

export async function BoardApplicationPage({ params }: BoardApplicationPageProps) {
  const { id } = await params;
  return <BoardApplicationView applicationId={id} />;
}
