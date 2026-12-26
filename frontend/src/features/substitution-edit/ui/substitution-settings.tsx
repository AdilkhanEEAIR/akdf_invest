"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  cancelSubstitution,
  substitutionKeys,
  useSubstitutions,
  type Substitution,
} from "@/entities/substitution";
import { dayFormat } from "@/shared/lib";
import {
  Button,
  ConfirmButton,
  ErrorState,
  FormError,
  LoadingState,
  Mark,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { SubstitutionForm } from "./substitution-form";

const live = new Set<Substitution["state"]>(["planned", "active"]);

export function SubstitutionSettings({ userId = null }: { userId?: string | null }) {
  const t = useTranslations("features.substitution-edit");
  const tToast = useTranslations("shared.toast");
  const day = dayFormat(useLocale());
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const list = useSubstitutions(userId);
  const [adding, setAdding] = useState(false);
  const finish = useMutation({
    mutationFn: (id: string) => cancelSubstitution(userId, id),
    onSuccess: () => {
      toast.show({ title: tToast("substitutionEnded"), tone: "success" });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: substitutionKeys.all });
    },
  });

  if (list.isPending) {
    return <LoadingState rows={2} label={t("loading")} />;
  }
  if (list.isError) {
    return (
      <ErrorState
        error={list.error}
        onRetry={() => {
          void list.refetch();
        }}
      />
    );
  }
  const current = list.data.items.filter((item) => live.has(item.state));
  const others = list.data.replacing;

  return (
    <div className="flex flex-col gap-5">
      {others.length > 0 ? (
        <ul className="flex flex-col gap-1 rounded-lg bg-info-soft px-4 py-3 text-sm text-fg-info">
          {others.map((person) => (
            <li key={person.full_name}>
              {t(userId ? "replacingOther" : "replacing", {
                name: person.full_name,
                date: day(person.ends_on),
              })}
            </li>
          ))}
        </ul>
      ) : null}
      <FormError message={finish.error ? errorMessage(finish.error) : undefined} />
      {current.length > 0 ? (
        <ul className="flex flex-col">
          {current.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-t-0 first:pt-0"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <p className="font-semibold break-words text-fg">{item.substitute_name}</p>
                <p className="text-sm text-fg-muted">
                  {t("period", { start: day(item.starts_on), end: day(item.ends_on) })}
                </p>
                <Mark tone={item.state === "active" ? "good" : "info"}>
                  {t(`states.${item.state === "active" ? "active" : "planned"}`)}
                </Mark>
              </div>
              <ConfirmButton
                variant="outline"
                title={t("finish.title", { name: item.substitute_name })}
                description={t("finish.description")}
                confirmLabel={t(item.state === "active" ? "finish.end" : "finish.cancel")}
                pending={finish.isPending}
                onConfirm={() => {
                  finish.mutate(item.id);
                }}
              >
                {t(item.state === "active" ? "finish.end" : "finish.cancel")}
              </ConfirmButton>
            </li>
          ))}
        </ul>
      ) : null}
      {list.data.people.length === 0 ? (
        <p className="text-sm text-fg-muted">{t("nobody")}</p>
      ) : adding ? (
        <SubstitutionForm
          userId={userId}
          people={list.data.people}
          onSaved={() => {
            setAdding(false);
          }}
        />
      ) : (
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={() => {
            setAdding(true);
          }}
        >
          {t("add")}
        </Button>
      )}
      <div className="flex flex-col gap-1 text-sm text-fg-muted">
        <p>{t("passes")}</p>
        <p>{t("stays")}</p>
      </div>
    </div>
  );
}
