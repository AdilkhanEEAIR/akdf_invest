"use client";

import { ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useApplication } from "@/entities/application";
import { CommentList, useComments } from "@/entities/comment";
import { hasOpenStep, useContacts } from "@/entities/contact";
import { useDocumentItems } from "@/entities/document";
import { useLatestEvaluation } from "@/entities/rule-evaluation";
import { useCurrentSession } from "@/entities/session";
import { useVoting } from "@/entities/voting";
import { CompanyChecks } from "@/features/company-check";
import { AssignmentSheet } from "@/features/assignment-manage";
import { CommentForm } from "@/features/comment-add";
import { ConclusionEditor } from "@/features/conclusion-edit";
import { ContactLog } from "@/features/contact-log";
import { DocumentReview } from "@/features/document-review";
import { InfoRequestHistory, InfoRequestSheet } from "@/features/info-request";
import { ProjectQuestions } from "@/features/project-question";
import { RerunRulesDialog, RunRulesButton } from "@/features/rule-evaluation-rerun";
import { ReturnStageDialog, useStagePosition } from "@/features/stage-advance";
import { Link, usePathname, useRouter } from "@/shared/i18n";
import {
  Button,
  EmptyState,
  ErrorState,
  Label,
  Menu,
  NativeSelect,
  Skeleton,
  TabPanel,
  Tabs,
  type MenuItem,
} from "@/shared/ui";
import { CompanyLinksPanel } from "@/widgets/company-links";
import { AiAnalysisPanel } from "@/widgets/ai-analysis-panel";
import {
  ApplicationFormData,
  ApplicationPassport,
  ApplicationSummary,
  RelatedApplications,
} from "@/widgets/application-card";
import { ExpertOpinions } from "@/widgets/expert-opinions";
import { ReviewPath } from "@/widgets/review-path";
import { RiskScorePanel } from "@/widgets/risk-score-panel";
import { RuleResults } from "@/widgets/rule-results";
import { StatusTimeline } from "@/widgets/status-timeline";
import { ClosedRounds } from "@/widgets/voting-panel";
import { CommitteePanel, CONCLUSION_ID } from "./committee-panel";
import { InviteDialog } from "./invite-dialog";
import { SummaryLines } from "./summary-lines";

const analystTabs = [
  "summary",
  "form",
  "documents",
  "ai",
  "rules",
  "risk",
  "comments",
  "contacts",
  "history",
] as const;
type AnalystTab = (typeof analystTabs)[number];

function isAnalystTab(value: string | null | undefined): value is AnalystTab {
  return analystTabs.some((tab) => tab === value);
}

const rerunnable = new Set(["in_review", "info_requested"]);

export function AnalystApplicationView({ applicationId }: { applicationId: string }) {
  const application = useApplication(applicationId);

  if (application.isPending) {
    return (
      <div role="status" aria-busy="true" className="flex max-w-[70rem] flex-col gap-6">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Skeleton className="h-12 w-full max-w-xl" />
        <div className="grid gap-7 @min-[78rem]:grid-cols-[minmax(0,1fr)_17.5rem]">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
      </div>
    );
  }
  if (application.isError) {
    return (
      <ErrorState
        error={application.error}
        onRetry={() => {
          void application.refetch();
        }}
      />
    );
  }
  return <AnalystCard application={application.data} />;
}

function AnalystCard({
  application: data,
}: {
  application: NonNullable<ReturnType<typeof useApplication>["data"]>;
}) {
  const t = useTranslations("pages.analyst-application");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const session = useCurrentSession();
  const evaluation = useLatestEvaluation(
    data.id,
    locale,
    data.status === "submitted" || data.status === "in_review",
  );
  const comments = useComments(data.id);
  const contacts = useContacts(data.id);
  const documents = useDocumentItems(data.id);
  const voting = useVoting(data.id);
  const position = useStagePosition(data);
  const [now] = useState(() => new Date());
  const [dialog, setDialog] = useState<"ask" | "assign" | "rerun" | "return" | "invite" | null>(
    null,
  );
  const requested = searchParams?.get("tab");
  const tab: AnalystTab = isAnalystTab(requested) ? requested : "summary";
  const userId = session.data?.user.id ?? null;
  const card = `/analyst/applications/${data.id}`;
  const evaluated = evaluation.isPending ? null : Boolean(evaluation.data);
  const close = (open: boolean) => {
    if (!open) {
      setDialog(null);
    }
  };
  const select = (next: AnalystTab) => {
    router.replace(next === "summary" ? pathname : `${pathname}?tab=${next}`);
  };

  const panels: Record<AnalystTab, ReactNode> = {
    summary: (
      <div className="flex flex-col gap-8">
        <SummaryLines applicationId={data.id} evaluation={evaluation.data ?? undefined} />
        <ApplicationSummary application={data} />
        <RelatedApplications applicationId={data.id} />
        <ExpertOpinions application={data} />
        <div id={CONCLUSION_ID} className="scroll-mt-24">
          <ConclusionEditor application={data} />
        </div>
        <ClosedRounds rounds={voting.data?.rounds ?? []} protocolHref={`${card}/reports`} />
      </div>
    ),
    ai: (
      <AiAnalysisPanel
        applicationId={data.id}
        canRun
        comparisonLink={() => (
          <Link
            href={`${card}/compare`}
            className="font-semibold text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:decoration-current"
          >
            {t("openComparison")}
          </Link>
        )}
      />
    ),
    form: (
      <div className="flex flex-col gap-10">
        <ApplicationFormData application={data} />
        <CompanyChecks applicationId={data.id} canAsk />
        <CompanyLinksPanel applicationId={data.id} />
      </div>
    ),
    documents: (
      <div className="flex flex-col gap-10">
        <DocumentReview application={data} />
        <section aria-labelledby="project-questions-title" className="flex flex-col gap-4">
          <h2 id="project-questions-title" className="text-lg font-semibold text-fg">
            {t("questions")}
          </h2>
          <ProjectQuestions applicationId={data.id} />
        </section>
      </div>
    ),
    rules: evaluation.data ? (
      <RuleResults evaluation={evaluation.data} dense />
    ) : (
      <EmptyState
        title={t("noEvaluation")}
        illustration={null}
        action={
          rerunnable.has(data.status) ? <RunRulesButton applicationId={data.id} /> : undefined
        }
      />
    ),
    risk: <RiskScorePanel applicationId={data.id} canRecalculate />,
    comments: (
      <div className="flex flex-col gap-4">
        {comments.data && comments.data.length > 0 ? (
          <CommentList comments={comments.data} />
        ) : (
          <p className="text-sm text-fg-muted">{t("noComments")}</p>
        )}
        <CommentForm applicationId={data.id} />
      </div>
    ),
    contacts: <ContactLog applicationId={data.id} />,
    history: (
      <div className="flex flex-col gap-8">
        <StatusTimeline applicationId={data.id} />
        <InfoRequestHistory applicationId={data.id} />
      </div>
    ),
  };

  const analyst = data.assigned_analyst_id;
  let assignment = t("assignment.none");
  if (analyst) {
    assignment = t(analyst === userId ? "assignment.you" : "assignment.other");
  }
  const ready = documents.data?.ready;
  const count = comments.data?.length ?? 0;
  const steps = contacts.data?.filter(hasOpenStep).length ?? 0;
  const tabLabel = (id: AnalystTab) => {
    if (id === "documents" && ready && ready.required > 0) {
      return t("tabCount.documents", { accepted: ready.accepted, required: ready.required });
    }
    if (id === "comments" && count > 0) {
      return t("tabCount.comments", { count });
    }
    if (id === "contacts" && steps > 0) {
      return t("tabCount.contacts", { count: steps });
    }
    return t(`tabs.${id}`);
  };
  const tabs = analystTabs.map((id) => ({ id, label: tabLabel(id) }));
  const more: MenuItem[] = [
    {
      id: "assign",
      label: t("more.assign"),
      onSelect: () => {
        setDialog("assign");
      },
    },
    {
      id: "reports",
      label: t("openReports"),
      onSelect: () => {
        router.push(`${card}/reports`);
      },
    },
    ...(rerunnable.has(data.status) && evaluation.data
      ? [
          {
            id: "rerun",
            label: t("more.rerun"),
            onSelect: () => {
              setDialog("rerun");
            },
          },
        ]
      : []),
    ...(data.source === "walk_in"
      ? [
          {
            id: "invite",
            label: t("more.invite"),
            onSelect: () => {
              setDialog("invite");
            },
          },
        ]
      : []),
    ...(position.canReturn
      ? [
          {
            id: "return",
            label: t("more.return"),
            onSelect: () => {
              setDialog("return");
            },
          },
        ]
      : []),
  ];

  return (
    <div className="grid max-w-[70rem] gap-x-7 gap-y-6 @min-[78rem]:grid-cols-[minmax(0,1fr)_17.5rem] @min-[78rem]:grid-rows-[auto_auto_1fr]">
      <div className="min-w-0 @min-[78rem]:col-span-2">
        <ApplicationPassport
          application={data}
          parent={{ label: t("back"), href: "/analyst/pipeline" }}
          now={now}
          assignment={assignment}
          path={data.current_stage ? <ReviewPath applicationId={data.id} /> : null}
          actions={
            <Menu
              trigger={
                <Button type="button" variant="outline">
                  {t("more.open")}
                  <ChevronDown aria-hidden="true" />
                </Button>
              }
              items={more}
            />
          }
        />
      </div>
      <div className="min-w-0 @min-[78rem]:col-start-2 @min-[78rem]:row-start-3">
        <div className="@min-[78rem]:sticky @min-[78rem]:top-24">
          <CommitteePanel
            application={data}
            userId={userId}
            evaluated={evaluated}
            now={now}
            onAsk={() => {
              setDialog("ask");
            }}
          />
        </div>
      </div>
      <div className="min-w-0 @min-[78rem]:col-span-2 @min-[78rem]:row-start-2">
        <div className="hidden @min-[48rem]:block">
          <Tabs label={t("tabsLabel")} tabs={tabs} value={tab} onChange={select} />
        </div>
        <div className="flex flex-col gap-2 @min-[48rem]:hidden">
          <Label htmlFor="card-section">{t("section")}</Label>
          <NativeSelect
            id="card-section"
            value={tab}
            onChange={(event) => {
              if (isAnalystTab(event.target.value)) {
                select(event.target.value);
              }
            }}
          >
            {tabs.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <div className="min-w-0 @min-[78rem]:col-start-1 @min-[78rem]:row-start-3">
        <TabPanel id={tab}>{panels[tab]}</TabPanel>
      </div>
      <InfoRequestSheet application={data} open={dialog === "ask"} onOpenChange={close} />
      <AssignmentSheet applicationId={data.id} open={dialog === "assign"} onOpenChange={close} />
      <RerunRulesDialog applicationId={data.id} open={dialog === "rerun"} onOpenChange={close} />
      <InviteDialog applicationId={data.id} open={dialog === "invite"} onOpenChange={close} />
      <ReturnStageDialog application={data} open={dialog === "return"} onOpenChange={close} />
    </div>
  );
}
