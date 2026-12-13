"use client";

import { BellRing } from "lucide-react";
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
    <div className="flex flex-col gap-8">
      <div className="flex justify-end">
        <NewApplicationButton />
      </div>
      {needAnswer.length > 0 ? (
        <section
          aria-labelledby="need-answer-title"
          className="flex flex-col gap-4 rounded-2xl bg-warning-soft p-5"
        >
          <h2
            id="need-answer-title"
            className="flex items-center gap-2.5 text-lg font-semibold text-fg-warning"
          >
            <span className="grid size-8 place-items-center rounded-full bg-highlight text-fg-on-highlight">
              <BellRing aria-hidden="true" className="size-4" />
            </span>
            {t("needAnswer")}
          </h2>
          <ApplicationList items={needAnswer} />
        </section>
      ) : null}
      <section aria-labelledby="all-applications-title" className="flex flex-col gap-4">
        <h2 id="all-applications-title" className="text-lg font-semibold text-fg">
          {t("all", { total: applications.data.total })}
        </h2>
        <ApplicationList items={items} />
      </section>
    </div>
  );
}
