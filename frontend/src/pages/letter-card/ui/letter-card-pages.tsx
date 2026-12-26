import { LetterCardView } from "./letter-card-view";

interface LetterPageProps {
  params: Promise<{ id: string }>;
}

export async function AnalystLetterPage({ params }: LetterPageProps) {
  return <LetterCardView area="analyst" letterId={(await params).id} />;
}

export async function BoardLetterPage({ params }: LetterPageProps) {
  return <LetterCardView area="board" letterId={(await params).id} />;
}

export async function AdminLetterPage({ params }: LetterPageProps) {
  return <LetterCardView area="admin" letterId={(await params).id} />;
}
