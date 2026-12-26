"use client";

import { ChevronDown, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ObligationRow, useObligations, type Obligation } from "@/entities/obligation";
import { Button, EmptyState, QueryState, Sheet, useToast } from "@/shared/ui";
import { ObligationForm } from "./obligation-form";
import { ReviewForm } from "./review-form";

interface ObligationsPanelProps {
  projectId: string;
  canManage: boolean;
}

type Opened =
  { mode: "form"; item: Obligation | null } | { mode: "review"; item: Obligation } | null;

export function ObligationsPanel({ projectId, canManage }: ObligationsPanelProps) {
  const t = useTranslations("features.obligation-manage");
  const toast = useToast();
  const list = useObligations(projectId);
  const [opened, setOpened] = useState<Opened>(null);
  const saved = () => {
    setOpened(null);
    toast.show({ title: t("saved"), tone: "success" });
  };
  const actionsFor = (item: Obligation) =>
    canManage ? (
      <>
        <Button
          type="button"
          size="sm"
          variant={item.status === "submitted" ? "default" : "outline"}
          onClick={() => {
            setOpened({ mode: "review", item });
          }}
        >
          {t(item.status === "submitted" ? "check" : "mark")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setOpened({ mode: "form", item });
          }}
        >
          {t("edit")}
        </Button>
      </>
    ) : null;

  return (
    <section aria-labelledby="obligations-title" className="flex flex-col gap-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h2 id="obligations-title" className="text-lg font-semibold text-fg">
          {t("heading")}
        </h2>
        {canManage ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setOpened({ mode: "form", item: null });
            }}
          >
            <Plus aria-hidden="true" />
            {t("create")}
          </Button>
        ) : null}
      </div>
      <QueryState query={list}>
        {({ items }) => {
          const closed = items.filter(
            (item) => item.status === "fulfilled" || item.status === "waived",
          );
          const active = items.filter((item) => !closed.includes(item));
          return items.length === 0 ? (
            <EmptyState illustration={null} title={t("empty")} />
          ) : (
            <>
              {active.length === 0 ? (
                <p className="text-fg-muted">{t("allClosed")}</p>
              ) : (
                <ul className="flex flex-col border-t border-line">
                  {active.map((item) => (
                    <ObligationRow key={item.id} item={item}>
                      {actionsFor(item)}
                    </ObligationRow>
                  ))}
                </ul>
              )}
              {closed.length > 0 ? (
                <details className="group">
                  <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm text-sm font-semibold text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand [&::-webkit-details-marker]:hidden">
                    {t("closed", { count: closed.length })}
                    <ChevronDown
                      aria-hidden="true"
                      className="size-4 transition-transform duration-(--duration-fast) group-open:rotate-180"
                    />
                  </summary>
                  <ul className="flex flex-col">
                    {closed.map((item) => (
                      <ObligationRow key={item.id} item={item} />
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          );
        }}
      </QueryState>
      <Sheet
        open={opened !== null}
        onOpenChange={(open) => {
          if (!open) {
            setOpened(null);
          }
        }}
        title={
          opened?.mode === "review" ? opened.item.title : t(opened?.item ? "editTitle" : "create")
        }
        closeLabel={t("close")}
      >
        {opened?.mode === "form" ? (
          <ObligationForm projectId={projectId} item={opened.item} onSaved={saved} />
        ) : null}
        {opened?.mode === "review" ? <ReviewForm item={opened.item} onSaved={saved} /> : null}
      </Sheet>
    </section>
  );
}
