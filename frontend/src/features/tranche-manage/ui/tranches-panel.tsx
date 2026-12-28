"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ellipsis, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { portfolioKeys } from "@/entities/portfolio-project";
import {
  decideTranche,
  deleteTranche,
  payTranche,
  requestTranche,
  useTranches,
  type Tranche,
  type TrancheStatus,
} from "@/entities/tranche";
import { cn, dayFormat, isoDay, numberFormat } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  DayLeaf,
  EmptyState,
  FormError,
  InputField,
  tileClass,
  Mark,
  type MarkTone,
  Menu,
  Meter,
  Panel,
  QueryState,
  riseStyle,
  Sheet,
  TextareaField,
  useErrorMessage,
  useToast,
  wellClass,
} from "@/shared/ui";
import { TrancheForm } from "./tranche-form";

export type TrancheArea = "analyst" | "board" | "applicant";
type Action = "request" | "approve" | "reject" | "pay" | "delete";

const tones: Record<TrancheStatus, MarkTone> = {
  planned: "none",
  requested: "info",
  approved: "good",
  paid: "good",
  rejected: "bad",
};

interface TranchesPanelProps {
  projectId: string;
  area: TrancheArea;
  active: boolean;
}

function perform(action: Action, item: Tranche, note: string, paidOn: string): Promise<unknown> {
  switch (action) {
    case "request":
      return requestTranche(item.id);
    case "approve":
      return decideTranche(item.id, { approve: true, note: null });
    case "reject":
      return decideTranche(item.id, { approve: false, note });
    case "pay":
      return payTranche(item.id, paidOn);
    case "delete":
      return deleteTranche(item.id);
  }
}

export function TranchesPanel({ projectId, area, active }: TranchesPanelProps) {
  const t = useTranslations("features.tranche-manage");
  const locale = useLocale();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const tranches = useTranches(projectId);
  const [form, setForm] = useState<{ item: Tranche | null } | null>(null);
  const [asked, setAsked] = useState<{ action: Action; item: Tranche } | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [today] = useState(() => isoDay(new Date()));
  const [paidOn, setPaidOn] = useState(today);
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const day = dayFormat(locale);
  const act = useMutation({
    mutationFn: ({ action, item }: { action: Action; item: Tranche }) =>
      perform(action, item, note.trim(), paidOn),
    onSuccess: (_, { action }) => {
      setOpen(false);
      toast.show({ title: t(`done.${action}`), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
    },
  });
  const ask = (action: Action, item: Tranche) => {
    act.reset();
    setNote("");
    setPaidOn(today);
    setAsked({ action, item });
    setOpen(true);
  };

  const actionsFor = (item: Tranche): readonly Action[] => {
    if (!active) {
      return [];
    }
    if (item.status === "planned" && area !== "board") {
      return ["request"];
    }
    if (item.status === "requested" && area === "board") {
      return ["approve", "reject"];
    }
    return item.status === "approved" && area === "analyst" ? ["pay"] : [];
  };
  const waits = (item: Tranche, previousOpen: boolean) => {
    if (item.status === "planned" && previousOpen) {
      return t("waitsPrevious");
    }
    return item.blockers.length > 0 ? t("waits", { list: item.blockers.join("; ") }) : null;
  };

  return (
    <Panel
      id="tranches-title"
      title={t("heading")}
      actions={
        area === "analyst" && active ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setForm({ item: null });
            }}
          >
            <Plus aria-hidden="true" />
            {t("create")}
          </Button>
        ) : undefined
      }
    >
      <QueryState query={tranches}>
        {({ items, approved_amount: approved, planned_amount: planned, released_amount: paid }) => {
          const share = approved > 0 ? Math.min(paid / approved, 1) : 0;
          return (
            <>
              <div className={cn(wellClass, "flex flex-col gap-4 p-5")}>
                <p className="font-serif text-2xl leading-8 font-semibold text-fg">
                  {t("released", { paid: money.format(paid), approved: money.format(approved) })}
                </p>
                <Meter value={share} />
                {planned < approved && items.length > 0 ? (
                  <p className="text-sm text-fg-muted">
                    {t("unplanned", { left: money.format(approved - planned) })}
                  </p>
                ) : null}
              </div>
              {items.length === 0 ? (
                <EmptyState illustration={null} title={t("empty")} />
              ) : (
                <ol className="flex flex-col gap-4">
                  {items.map((item, index) => {
                    const previousOpen = items
                      .slice(0, index)
                      .some((row) => row.status !== "paid" && row.status !== "rejected");
                    const waiting = waits(item, previousOpen);
                    return (
                      <li
                        key={item.id}
                        style={riseStyle(index)}
                        className={cn(
                          tileClass,
                          "rise flex flex-col gap-4 p-5 @min-[48rem]:flex-row @min-[48rem]:items-start @min-[48rem]:justify-between",
                        )}
                      >
                        <div className="flex min-w-0 items-start gap-4">
                          <DayLeaf
                            date={new Date(item.paid_on ?? item.planned_on)}
                            timeZone="UTC"
                            tone={item.status === "paid" ? "calm" : "brand"}
                          />
                          <div className="flex min-w-0 flex-col gap-1.5">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <p className="font-serif text-xl leading-7 font-semibold text-fg">
                                {`${String(item.position)}. ${money.format(item.amount)}`}
                              </p>
                              <Mark tone={tones[item.status]}>{t(`statuses.${item.status}`)}</Mark>
                            </div>
                            <p className="break-words text-fg">{item.purpose}</p>
                            <p className="text-sm text-fg-muted">
                              {item.paid_on
                                ? t("paidOn", { date: day(item.paid_on) })
                                : t("plannedOn", { date: day(item.planned_on) })}
                            </p>
                            {item.conditions.length > 0 ? (
                              <p className="max-w-[44rem] text-sm break-words text-fg-muted">
                                {t("linked", {
                                  list: item.conditions.map((row) => row.title).join("; "),
                                })}
                              </p>
                            ) : null}
                            {waiting ? (
                              <p className="max-w-[44rem] text-sm break-words text-fg">{waiting}</p>
                            ) : null}
                            {item.note ? (
                              <p className="max-w-[44rem] text-sm break-words text-fg">
                                {t("reason", { text: item.note })}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {actionsFor(item).map((action) => (
                            <Button
                              key={action}
                              type="button"
                              size="sm"
                              variant={action === "reject" ? "outline" : "default"}
                              disabled={
                                (action === "request" && previousOpen) ||
                                (action === "approve" && item.blockers.length > 0)
                              }
                              onClick={() => {
                                ask(action, item);
                              }}
                            >
                              {t(`actions.${action}`)}
                            </Button>
                          ))}
                          {area === "analyst" && active && item.status === "planned" ? (
                            <Menu
                              trigger={
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  aria-label={t("more", { position: item.position })}
                                >
                                  <Ellipsis aria-hidden="true" />
                                </Button>
                              }
                              items={[
                                {
                                  id: "edit",
                                  label: t("actions.edit"),
                                  onSelect: () => {
                                    setForm({ item });
                                  },
                                },
                                {
                                  id: "delete",
                                  label: t("actions.delete"),
                                  tone: "danger",
                                  onSelect: () => {
                                    ask("delete", item);
                                  },
                                },
                              ]}
                            />
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
              <Sheet
                open={form !== null}
                onOpenChange={(next) => {
                  if (!next) {
                    setForm(null);
                  }
                }}
                title={t(form?.item ? "editTitle" : "create")}
                closeLabel={t("close")}
              >
                {form ? (
                  <TrancheForm
                    projectId={projectId}
                    item={form.item}
                    left={approved - planned + (form.item?.amount ?? 0)}
                    onSaved={() => {
                      setForm(null);
                      toast.show({ title: t("saved"), tone: "success" });
                    }}
                  />
                ) : null}
              </Sheet>
            </>
          );
        }}
      </QueryState>
      {asked ? (
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          tone={asked.action === "reject" || asked.action === "delete" ? "danger" : "default"}
          title={t(`confirm.${asked.action}.title`, { amount: money.format(asked.item.amount) })}
          description={t(`confirm.${asked.action}.description`)}
          confirmLabel={t(`actions.${asked.action}`)}
          cancelLabel={t("back")}
          pending={act.isPending}
          confirmDisabled={
            (asked.action === "reject" && !note.trim()) ||
            (asked.action === "pay" && (!paidOn || paidOn > today))
          }
          onConfirm={() => {
            act.mutate(asked);
          }}
        >
          {asked.action === "reject" ? (
            <TextareaField
              id="tranche-note"
              label={t("note")}
              value={note}
              onValue={setNote}
              maxLength={2000}
            />
          ) : null}
          {asked.action === "pay" ? (
            <InputField
              id="tranche-paid"
              type="date"
              label={t("payDate")}
              max={today}
              value={paidOn}
              onValue={setPaidOn}
            />
          ) : null}
          <FormError message={act.error ? errorMessage(act.error) : undefined} />
        </ConfirmDialog>
      ) : null}
    </Panel>
  );
}
