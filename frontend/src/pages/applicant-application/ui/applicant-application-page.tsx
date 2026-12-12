import { ApplicantApplicationView } from "./applicant-application-view";

interface ApplicantApplicationPageProps {
  params: Promise<{ id: string }>;
}

export async function ApplicantApplicationPage({ params }: ApplicantApplicationPageProps) {
  const { id } = await params;
  return <ApplicantApplicationView applicationId={id} />;
}
