import { ApplicationEditView } from "./application-edit-view";

interface ApplicationEditPageProps {
  params: Promise<{ id: string }>;
}

export async function ApplicationEditPage({ params }: ApplicationEditPageProps) {
  const { id } = await params;

  return (
    <div className="flex max-w-[70rem] flex-col gap-6">
      <ApplicationEditView applicationId={id} />
    </div>
  );
}
