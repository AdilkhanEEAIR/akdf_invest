"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  createRequirement,
  requirementsKey,
  updateRequirement,
  type Requirement,
  type RequirementFields,
} from "@/entities/document";
import { localizedName } from "@/entities/reference";
import { Button, ConfirmDialog, FormError, Switch, useErrorMessage, useToast } from "@/shared/ui";
import { RequirementForm } from "./requirement-form";

function RequirementCard({ requirement }: { requirement: Requirement }) {
  const t = useTranslations("features.reference-manage");
  const tDocument = useTranslations("entities.document");
  const tConfirm = useTranslations("shared.confirm");
  const locale = useLocale();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmingOff, setConfirmingOff] = useState(false);
  const name = localizedName(requirement, locale);
  const update = useMutation({
    mutationFn: (body: Parameters<typeof updateRequirement>[1]) =>
      updateRequirement(requirement.id, body),
    onSuccess: () => {
      toast.show({ title: t("requirement.saved"), tone: "success" });
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: requirementsKey });
    },
  });
  const { id, code, is_active: active, ...fields } = requirement;

  return (
    <li
      data-active={active}
      className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="font-semibold break-words text-fg">{name}</span>
          <span className="text-xs text-fg-muted">
            {tDocument(`groups.${requirement.group_code}`)} ·{" "}
            {tDocument(`requiredFor.${requirement.required_for}`)} ·{" "}
            {requirement.extensions.map((extension) => extension.toUpperCase()).join(", ")}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Switch
            checked={active}
            disabled={update.isPending}
            label={t("requirement.activeOf", { name })}
            onCheckedChange={(checked) => {
              if (checked) {
                update.mutate({ is_active: true });
              } else {
                setConfirmingOff(true);
              }
            }}
          />
          <Button
            variant="outline"
            size="sm"
            aria-expanded={editing}
            aria-label={t("requirement.editLabel", { name })}
            onClick={() => {
              setEditing(!editing);
            }}
          >
            {t("requirement.edit")}
          </Button>
        </div>
      </div>
      {editing ? (
        <RequirementForm
          id={`requirement-${id}`}
          initial={{ code, ...fields }}
          submitLabel={t("requirement.save")}
          pending={update.isPending}
          error={update.error}
          onSubmit={(values) => {
            update.mutate({
              group_code: values.group_code,
              name_ru: values.name_ru,
              name_ky: values.name_ky,
              name_en: values.name_en,
              hint_ru: values.hint_ru,
              hint_ky: values.hint_ky,
              hint_en: values.hint_en,
              kind: values.kind,
              required_for: values.required_for,
              extensions: values.extensions,
              position: values.position,
            });
          }}
          onCancel={() => {
            setEditing(false);
          }}
        />
      ) : (
        <FormError message={update.error ? errorMessage(update.error) : undefined} />
      )}
      <ConfirmDialog
        open={confirmingOff}
        onOpenChange={setConfirmingOff}
        tone="danger"
        title={t("requirement.disableTitle", { name })}
        description={t("requirement.disableDescription")}
        confirmLabel={t("disable")}
        cancelLabel={tConfirm("cancel")}
        onConfirm={() => {
          setConfirmingOff(false);
          update.mutate({ is_active: false });
        }}
      />
    </li>
  );
}

function emptyRequirement(position: number): RequirementFields {
  return {
    code: "",
    group_code: "application",
    name_ru: "",
    name_ky: "",
    name_en: "",
    hint_ru: null,
    hint_ky: null,
    hint_en: null,
    kind: "other",
    required_for: "optional",
    extensions: ["pdf"],
    position,
  };
}

export function RequirementManager({ requirements }: { requirements: Requirement[] }) {
  const t = useTranslations("features.reference-manage.requirement");
  const toast = useToast();
  const queryClient = useQueryClient();
  const next = Math.max(0, ...requirements.map((requirement) => requirement.position)) + 1;
  const create = useMutation({
    mutationFn: createRequirement,
    onSuccess: () => {
      toast.show({ title: t("added"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: requirementsKey });
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {requirements.map((requirement) => (
          <RequirementCard key={requirement.id} requirement={requirement} />
        ))}
      </ul>
      <div className="flex flex-col gap-4 rounded-xl border border-dashed border-line-field bg-page p-5">
        <h3 className="font-semibold text-fg">{t("create")}</h3>
        <RequirementForm
          key={requirements.length}
          id="requirement-new"
          initial={emptyRequirement(next)}
          withCode
          submitLabel={t("add")}
          pending={create.isPending}
          error={create.error}
          onSubmit={(values) => {
            create.mutate(values);
          }}
        />
      </div>
    </div>
  );
}
