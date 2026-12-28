"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  checkSystem,
  integrationKeys,
  SimulatedMark,
  switchSystem,
  type SystemState,
} from "@/entities/integration";
import { cn, dateTimeFormat } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  FormError,
  Mark,
  riseStyle,
  surfaceClass,
  Switch,
  useErrorMessage,
  useToast,
  wellClass,
} from "@/shared/ui";

export function SystemCard({ state, index }: { state: SystemState; index: number }) {
  const t = useTranslations("pages.admin-integrations");
  const name = useTranslations("entities.integration.systems")(state.system);
  const moment = dateTimeFormat(useLocale(), { dateStyle: "medium", timeStyle: "short" });
  const errorMessage = useErrorMessage();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: integrationKeys.all });
  };
  const toggle = useMutation({
    mutationFn: (enabled: boolean) => switchSystem(state.system, enabled),
    onSuccess: (_, enabled) => {
      setAsking(false);
      toast.show({ title: t(enabled ? "switchedOn" : "switchedOff", { name }), tone: "success" });
    },
    onSettled: refresh,
  });
  const check = useMutation({
    mutationFn: () => checkSystem(state.system),
    onSuccess: () => {
      toast.show({ title: t("answered", { name }), tone: "success" });
    },
    onSettled: refresh,
  });
  const lastText =
    state.last_at && state.last_outcome
      ? t(`last.${state.last_outcome}`, { date: moment.format(new Date(state.last_at)) })
      : t("last.none");

  return (
    <li className={cn(surfaceClass, "rise flex flex-col")} style={riseStyle(index)}>
      <div className="flex flex-1 flex-col gap-4 p-5 @min-[40rem]:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <h2 className="font-serif text-xl leading-7 font-semibold break-words text-fg">
              {name}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <Mark
                tone={state.is_enabled ? "good" : "none"}
                state={state.is_enabled ? "done" : "failed"}
              >
                {t(state.is_enabled ? "on" : "off")}
              </Mark>
              {state.simulated ? <SimulatedMark /> : null}
            </div>
          </div>
          <Switch
            checked={state.is_enabled}
            disabled={toggle.isPending}
            label={t("switch", { name })}
            onCheckedChange={(enabled) => {
              toggle.reset();
              if (enabled) {
                toggle.mutate(true);
              } else {
                setAsking(true);
              }
            }}
          />
        </div>
        <p className="text-fg">{t(`about.${state.system}`)}</p>
        <div className={cn(wellClass, "mt-auto flex flex-col gap-1 text-sm")}>
          <p className="font-semibold text-fg">{t("needsTitle")}</p>
          <p className="text-fg-muted">{t(`needs.${state.system}`)}</p>
        </div>
        <FormError message={check.error ? errorMessage(check.error) : undefined} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-line bg-page px-5 py-4 @min-[40rem]:px-6">
        <p className="text-sm font-medium text-fg">{lastText}</p>
        <Button
          type="button"
          variant="outline"
          disabled={!state.is_enabled}
          loading={check.isPending}
          aria-label={t("checkFor", { name })}
          onClick={() => {
            check.mutate();
          }}
        >
          {t("check")}
        </Button>
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        tone="danger"
        title={t("confirm.title", { name })}
        description={t(`stops.${state.system}`)}
        confirmLabel={t("confirm.button")}
        cancelLabel={t("confirm.back")}
        pending={toggle.isPending}
        onConfirm={() => {
          toggle.mutate(false);
        }}
      >
        <FormError message={toggle.error ? errorMessage(toggle.error) : undefined} />
      </ConfirmDialog>
    </li>
  );
}
