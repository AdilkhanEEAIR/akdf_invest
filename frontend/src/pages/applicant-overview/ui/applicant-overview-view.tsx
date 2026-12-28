"use client";

import { useTranslations } from "next-intl";
import { ApplicationList, openStatuses, useApplications } from "@/entities/application";
import { NewApplicationButton } from "@/features/application-create";
import { Link } from "@/shared/i18n";
import { Button, EmptyState, ErrorState, LoadingState, PageHeader } from "@/shared/ui";
import { AnswerRequests } from "./answer-requests";

export function ApplicantOverviewView() {
  const t = useTranslations("pages.applicant-overview");
  const applications = useApplications();

  if (applications.isPending) {
    return (
      <>
        <PageHeader title={t("title")} />
        <LoadingState rows={3} />
      </>
    );
  }
  if (applications.isError) {
    return (
      <>
        <PageHeader title={t("title")} />
        <ErrorState
          error={applications.error}
          onRetry={() => {
            void applications.refetch();
          }}
        />
      </>
    );
  }
  const items = applications.data.items;
  if (items.length === 0) {
    return (
      <>
        <PageHeader title={t("title")} />
        <EmptyState
          title={t("emptyTitle")}
          description={t("emptyDescription")}
          action={
            <div className="flex flex-col items-center gap-2">
              <NewApplicationButton />
              <Button asChild variant="link">
                <Link href="/precheck">{t("precheck")}</Link>
              </Button>
            </div>
          }
        />
      </>
    );
  }
  const needAnswer = items.filter((item) => item.status === "info_requested");
  const drafts = items.filter((item) => item.status === "draft");
  const active = items.filter((item) => openStatuses.includes(item.status));
  const finished = items.filter((item) => !openStatuses.includes(item.status));
  let lead = t("leadCalm");
  if (needAnswer.length > 0) {
    lead = t("leadAnswer", { count: needAnswer.length });
  } else if (drafts.length > 0) {
    lead = t("leadDraft", { count: drafts.length });
  }

  return (
    <>
      <PageHeader
        title={t("title")}
        description={lead}
        actions={<NewApplicationButton variant={needAnswer.length > 0 ? "outline" : "default"} />}
      />
      {needAnswer.length > 0 ? <AnswerRequests items={needAnswer} /> : null}
      {active.length > 0 ? (
        <section aria-labelledby="active-title" className="flex flex-col gap-4">
          <h2 id="active-title" className="font-serif text-xl font-semibold text-fg">
            {t("active")}
          </h2>
          <ApplicationList items={active} />
        </section>
      ) : null}
      {finished.length > 0 ? (
        <section aria-labelledby="finished-title" className="flex flex-col gap-4">
          <h2 id="finished-title" className="font-serif text-xl font-semibold text-fg">
            {t("finished")}
          </h2>
          <ApplicationList items={finished} />
        </section>
      ) : null}
    </>
  );
}
