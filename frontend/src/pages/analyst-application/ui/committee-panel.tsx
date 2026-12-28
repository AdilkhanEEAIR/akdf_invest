"use client";

import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { StageDue, type Application } from "@/entities/application";
import { useConclusion } from "@/entities/conclusion";
import { useDocumentItems } from "@/entities/document";
import { useApplicationOpinions } from "@/entities/expert-opinion";
import { useInfoRequests } from "@/entities/info-request";
import { useVoting } from "@/entities/voting";
import { AssignButton } from "@/features/application-assign";
import { PendingInfoRequest } from "@/features/info-request";
import { RunRulesButton } from "@/features/rule-evaluation-rerun";
import { SendToCommitteeButton } from "@/features/send-to-committee";
import { AdvanceStageButton, useStagePosition } from "@/features/stage-advance";
import { Link } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import { Button, ProgressRing, Skeleton, buttonVariants, surfaceClass } from "@/shared/ui";

export const CONCLUSION_ID = "conclusion";

interface CommitteePanelProps {
  application: Application;
  userId: string | null;
  evaluated: boolean | null;
  now: Date;
  onAsk: () => void;
}

interface Condition {
  key: string;
  met: boolean;
  text: string;
  href?: string;
}

const working = new Set(["in_review", "info_requested"]);
const wide = "w-full @min-[48rem]:w-auto @min-[78rem]:w-full";

export function CommitteePanel({
  application,
  userId,
  evaluated,
  now,
  onAsk,
}: CommitteePanelProps) {
  const t = useTranslations("pages.analyst-application.panel");
  const documents = useDocumentItems(application.id);
  const conclusion = useConclusion(application.id);
  const requests = useInfoRequests(application.id);
  const voting = useVoting(application.id);
  const opinions = useApplicationOpinions(application.id);
  const position = useStagePosition(application);
  const card = `/analyst/applications/${application.id}`;
  const { status } = application;
  const inWork = working.has(status);
  const ready = documents.data?.ready;
  const left = ready ? Math.max(ready.required - ready.accepted, 0) : null;
  const hasConclusion = Boolean(conclusion.data);
  const waiting = requests.data?.some((request) => request.status === "open") ?? false;
  const loading =
    inWork &&
    (documents.isPending ||
      conclusion.isPending ||
      requests.isPending ||
      opinions.isPending ||
      !position.loaded ||
      evaluated === null);
  const mine = application.assigned_analyst_id === userId;

  let title = t("title.work");
  let note: ReactNode = null;
  let main: ReactNode = null;
  const conditions: Condition[] = [];

  if (inWork) {
    conditions.push(
      { key: "rules", met: evaluated === true, text: t(evaluated ? "rules.met" : "rules.unmet") },
      {
        key: "stage",
        met: position.last,
        text: position.last
          ? t("stage.met")
          : t("stage.unmet", { stage: position.current?.name ?? "" }),
      },
      {
        key: "documents",
        met: left === 0,
        text:
          left === 0
            ? t("documents.met", { count: ready?.required ?? 0 })
            : t("documents.unmet", { count: left ?? 0 }),
        href: `${card}?tab=documents`,
      },
      {
        key: "conclusion",
        met: hasConclusion,
        text: t(hasConclusion ? "conclusion.met" : "conclusion.unmet"),
        href: `${card}#${CONCLUSION_ID}`,
      },
    );
    if (opinions.data && (opinions.data.items.length > 0 || opinions.data.required.length > 0)) {
      conditions.push({
        key: "opinions",
        met: opinions.data.ready,
        text: t(opinions.data.ready ? "opinions.met" : "opinions.unmet"),
        href: `${card}#expert-opinions`,
      });
    }
    if (!application.assigned_analyst_id) {
      main = <AssignButton application={application} currentUserId={userId} />;
    } else if (evaluated === false) {
      main = <RunRulesButton applicationId={application.id} />;
    } else if (waiting) {
      note = <PendingInfoRequest applicationId={application.id} />;
    } else if (position.canAdvance) {
      main = <AdvanceStageButton application={application} />;
    } else if (position.last && left !== 0) {
      main = (
        <Link href={`${card}?tab=documents`} className={buttonVariants({ className: wide })}>
          {t("acceptDocuments")}
        </Link>
      );
    } else if (position.last && !hasConclusion) {
      main = (
        <Link href={`${card}#${CONCLUSION_ID}`} className={buttonVariants({ className: wide })}>
          {t("writeConclusion")}
        </Link>
      );
    } else if (position.last && opinions.data?.ready === false) {
      main = (
        <Link href={`${card}#expert-opinions`} className={buttonVariants({ className: wide })}>
          {t("openOpinions")}
        </Link>
      );
    } else if (position.last) {
      main = <SendToCommitteeButton application={application} />;
    }
  } else if (status === "committee") {
    title = t("title.committee");
    const round = voting.data?.rounds.find((item) => item.closed_at === null);
    note = (
      <div className="flex flex-col items-start gap-2 text-sm text-fg">
        <p>
          {voting.data?.enabled && round
            ? t("voted", { voted: round.voted, members: round.members.length })
            : t("awaitingBoard")}
        </p>
        <StageDue
          stage={application.current_stage}
          decisionDueAt={application.decision_due_at}
          now={now}
        />
      </div>
    );
  } else if (status === "approved" || status === "rejected") {
    title = t("title.decided");
    note = <p className="text-sm text-fg">{t(`decided.${status}`)}</p>;
    main = (
      <Link href={`${card}/reports`} className={buttonVariants({ className: wide })}>
        {t("openFiles")}
      </Link>
    );
  } else {
    title = t("title.closed");
    note = (
      <p className="text-sm text-fg-muted">
        {t(status === "withdrawn" ? "withdrawn" : "checking")}
      </p>
    );
  }

  return (
    <section
      aria-labelledby="committee-panel-title"
      className={cn(surfaceClass, "flex flex-col gap-5 p-5")}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 id="committee-panel-title" className="text-lg font-semibold text-fg">
          {title}
        </h2>
        {!loading && conditions.length > 0 ? (
          <ProgressRing
            value={conditions.filter((condition) => condition.met).length}
            total={conditions.length}
          />
        ) : null}
      </div>
      {loading ? (
        <div role="status" aria-busy="true" className="flex flex-col gap-3">
          <span className="sr-only">{t("loading")}</span>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      ) : (
        <>
          {conditions.length > 0 ? (
            <ul aria-label={t("conditions")} className="flex flex-col text-sm">
              {conditions.map((condition) => {
                const Icon = condition.met ? Check : X;
                const text = (
                  <>
                    <span className="sr-only">{t(condition.met ? "met" : "unmet")}: </span>
                    {condition.text}
                  </>
                );
                return (
                  <li
                    key={condition.key}
                    data-met={condition.met}
                    className="flex items-start gap-2.5 border-t border-line py-2.5 first:border-t-0 first:pt-0 last:pb-0"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
                        condition.met
                          ? "bg-success-soft text-fg-success"
                          : "bg-danger-soft text-fg-danger",
                      )}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    {condition.href && !condition.met ? (
                      <Link
                        href={condition.href}
                        className="rounded text-fg underline decoration-line-field underline-offset-4 transition-colors duration-(--duration-fast) hover:text-fg-brand hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                      >
                        {text}
                      </Link>
                    ) : (
                      <span className={condition.met ? "text-fg-muted" : "text-fg"}>{text}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {note}
          {main ? (
            <div
              data-bottom-bar
              className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface p-3 @min-[48rem]:static @min-[48rem]:z-auto @min-[48rem]:border-t-0 @min-[48rem]:bg-transparent @min-[48rem]:p-0 [&_[data-slot=button]]:w-full @min-[48rem]:[&_[data-slot=button]]:w-auto @min-[78rem]:[&_[data-slot=button]]:w-full"
            >
              {main}
            </div>
          ) : null}
          {inWork && application.assigned_analyst_id && !mine ? (
            <div className="[&_[data-slot=button]]:w-full @min-[48rem]:[&_[data-slot=button]]:w-auto @min-[78rem]:[&_[data-slot=button]]:w-full">
              <AssignButton application={application} currentUserId={userId} variant="outline" />
            </div>
          ) : null}
          {status === "in_review" && !waiting ? (
            <Button
              type="button"
              variant="ghost"
              className="self-start px-0 text-fg-brand hover:bg-transparent hover:underline"
              onClick={onAsk}
            >
              {t("ask")}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
