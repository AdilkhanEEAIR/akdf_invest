import { ApplicantProjectView } from "./applicant-project-view";

interface ApplicantProjectPageProps {
  params: Promise<{ id: string }>;
}

export async function ApplicantProjectPage({ params }: ApplicantProjectPageProps) {
  const { id } = await params;
  return <ApplicantProjectView projectId={id} />;
}
