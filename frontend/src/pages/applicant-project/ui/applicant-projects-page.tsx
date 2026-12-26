"use client";

import { useTranslations } from "next-intl";
import { ProjectStatus, useOwnProjects } from "@/entities/portfolio-project";
import { Link } from "@/shared/i18n";
import { EmptyState, PageHeader, QueryState } from "@/shared/ui";

export function ApplicantProjectsPage() {
  const t = useTranslations("pages.applicant-project");
  const projects = useOwnProjects();

  return (
    <section className="flex max-w-[60rem] flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <QueryState query={projects}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyState illustration={null} title={t("empty")} />
          ) : (
            <ul className="flex flex-col border-t border-line">
              {items.map((project) => (
                <li
                  key={project.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <Link
                      href={`/applicant/projects/${project.id}`}
                      className="rounded-sm font-semibold break-words text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                    >
                      {project.title}
                    </Link>
                    <p className="text-sm text-fg-muted">
                      {project.open_obligations > 0
                        ? t("lead", {
                            open: project.open_obligations,
                            overdue: project.overdue_obligations,
                          })
                        : t("leadNone")}
                    </p>
                  </div>
                  <ProjectStatus status={project.status} />
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </section>
  );
}
