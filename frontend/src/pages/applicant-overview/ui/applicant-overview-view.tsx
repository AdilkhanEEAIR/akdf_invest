"use client";

import { useTranslations } from "next-intl";
import { ApplicationList, useApplications } from "@/entities/application";
import { NewApplicationButton } from "@/features/application-create";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";

export function ApplicantOverviewView() {
  const t = useTranslations("pages.applicant-overview");
  const applications = useApplications();

  if (applications.isPending) {
    return <LoadingState rows={4} />;
  }
  if (applications.isError) {
    return (
      <ErrorState
        error={applications.error}
        onRetry={() => {
          void applications.refetch();
        }}
      />
    );
  }
  const items = applications.data.items;
  if (items.length === 0) {
    return (
      <EmptyState
        title={t("emptyTitle")}
        description={t("emptyDescription")}
        action={<NewApplicationButton />}
      />
    );
  }
  const needAnswer = items.filter((item) => item.status === "info_requested");

  return (
    <div className="flex flex-col gap-6">
      <NewApplicationButton />
      {needAnswer.length > 0 ? (
        <section
          aria-labelledby="need-answer-title"
          className="flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-amber-50 p-4"
        >
          <h2 id="need-answer-title" className="font-semibold text-amber-950">
            {t("needAnswer")}
          </h2>
          <ApplicationList items={needAnswer} />
        </section>
      ) : null}
      <section aria-labelledby="all-applications-title" className="flex flex-col gap-3">
        <h2 id="all-applications-title" className="font-semibold">
          {t("all", { total: applications.data.total })}
        </h2>
        <ApplicationList items={items} />
      </section>
    </div>
  );
}
