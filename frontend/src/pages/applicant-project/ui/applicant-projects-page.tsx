"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ProjectStatus, useOwnProjects } from "@/entities/portfolio-project";
import { Link } from "@/shared/i18n";
import { cn, dayFormat, numberFormat } from "@/shared/lib";
import {
  coverLinkClass,
  EmptyState,
  liftClass,
  PageHeader,
  QueryState,
  riseStyle,
  surfaceClass,
} from "@/shared/ui";

export function ApplicantProjectsPage() {
  const t = useTranslations("pages.applicant-project");
  const locale = useLocale();
  const projects = useOwnProjects();
  const day = dayFormat(locale);
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const share = numberFormat(locale, { maximumFractionDigits: 1 });

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <QueryState query={projects}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyState illustration={null} title={t("empty")} />
          ) : (
            <ul data-row="2" className="card-grid grid gap-5">
              {items.map((project, index) => {
                const open = project.open_obligations + project.waiting_reports;
                const overdue = project.overdue_obligations + project.overdue_reports;
                return (
                  <li key={project.id} className="rise flex min-w-0" style={riseStyle(index)}>
                    <article
                      className={cn(
                        surfaceClass,
                        liftClass,
                        "group relative flex w-full min-w-0 flex-col",
                      )}
                    >
                      <div className="flex flex-1 flex-col gap-5 p-5 @min-[40rem]:p-6">
                        <ProjectStatus status={project.status} />
                        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                          <Link
                            href={`/applicant/projects/${project.id}`}
                            className={cn(
                              coverLinkClass,
                              "min-w-0 flex-1 basis-60 font-serif text-xl leading-7 font-semibold break-words text-fg",
                            )}
                          >
                            {project.title}
                          </Link>
                          <p className="font-serif text-2xl leading-8 font-semibold text-fg">
                            {money.format(project.invested_amount)}
                          </p>
                        </div>
                        <p className="text-sm text-fg-muted">
                          {t("terms", {
                            share: share.format(project.fund_share_percent),
                            date: day(project.planned_exit_date),
                          })}
                        </p>
                      </div>
                      <div className="flex min-h-16 items-center justify-between gap-4 rounded-b-xl border-t border-line bg-page px-5 py-3 @min-[40rem]:px-6">
                        <p
                          className={cn(
                            "text-sm",
                            overdue > 0 ? "font-semibold text-fg-danger" : "text-fg",
                          )}
                        >
                          {open > 0 ? t("lead", { open, overdue }) : t("leadNone")}
                        </p>
                        <ArrowRight
                          aria-hidden="true"
                          className="size-6 shrink-0 text-fg-muted transition-[translate,color] duration-(--duration-lift) ease-out group-hover:translate-x-1 group-hover:text-fg-brand motion-reduce:group-hover:translate-x-0"
                        />
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryState>
    </section>
  );
}
