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
import { dateTimeFormat } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  FormError,
  Mark,
  Switch,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

export function SystemRow({ state }: { state: SystemState }) {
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
    <li className="flex flex-col gap-4 border-t border-line py-5 @min-[44rem]:flex-row @min-[44rem]:items-start @min-[44rem]:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold text-fg">{name}</h2>
          <Mark tone={state.is_enabled ? "good" : "none"}>
            {t(state.is_enabled ? "on" : "off")}
          </Mark>
          {state.simulated ? <SimulatedMark /> : null}
        </div>
        <p className="text-sm text-fg">{t(`about.${state.system}`)}</p>
        <p className="text-sm text-fg-muted">{lastText}</p>
        <details className="group text-sm">
          <summary className="w-fit cursor-pointer rounded-sm py-1 font-semibold text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand">
            {t("needsTitle")}
          </summary>
          <p className="max-w-prose pt-1 text-fg">{t(`needs.${state.system}`)}</p>
        </details>
        <FormError message={check.error ? errorMessage(check.error) : undefined} />
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!state.is_enabled}
          loading={check.isPending}
          aria-label={t("checkFor", { name })}
          onClick={() => {
            check.mutate();
          }}
        >
          {t("check")}
        </Button>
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
