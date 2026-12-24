"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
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
import { cn } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  FormError,
  Sheet,
  Switch,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { RequirementForm } from "./requirement-form";

function RequirementLine({
  requirement,
  onEdit,
}: {
  requirement: Requirement;
  onEdit: () => void;
}) {
  const t = useTranslations("features.reference-manage");
  const tDocument = useTranslations("entities.document");
  const tConfirm = useTranslations("shared.confirm");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [confirmingOff, setConfirmingOff] = useState(false);
  const name = localizedName(requirement, locale);
  const active = requirement.is_active;
  const update = useMutation({
    mutationFn: (body: Parameters<typeof updateRequirement>[1]) =>
      updateRequirement(requirement.id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: requirementsKey });
    },
  });

  return (
    <li
      data-active={active}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-line py-3 @min-[48rem]:grid-cols-[minmax(0,1fr)_auto_auto]"
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className={cn("font-medium break-words", active ? "text-fg" : "text-fg-muted")}>
          {name}
        </span>
        <span className="text-xs break-words text-fg-muted">
          {tDocument(`groups.${requirement.group_code}`)} ·{" "}
          {tDocument(`requiredFor.${requirement.required_for}`)} ·{" "}
          {requirement.extensions.map((extension) => extension.toUpperCase()).join(", ")} ·{" "}
          <span className="font-mono">{requirement.code}</span>
        </span>
        <FormError message={update.error ? errorMessage(update.error) : undefined} />
      </span>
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
        className="col-span-2 w-fit @min-[48rem]:col-span-1"
        aria-label={t("requirement.editLabel", { name })}
        onClick={onEdit}
      >
        {t("requirement.edit")}
      </Button>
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

function RequirementEdit({
  requirement,
  onDone,
}: {
  requirement: Requirement;
  onDone: () => void;
}) {
  const t = useTranslations("features.reference-manage.requirement");
  const toast = useToast();
  const queryClient = useQueryClient();
  const update = useMutation({
    mutationFn: (body: Parameters<typeof updateRequirement>[1]) =>
      updateRequirement(requirement.id, body),
    onSuccess: () => {
      toast.show({ title: t("saved"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: requirementsKey });
      onDone();
    },
  });

  return (
    <RequirementForm
      id={`requirement-${requirement.id}`}
      initial={requirement}
      submitLabel={t("save")}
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
      onCancel={onDone}
    />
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
  const tManage = useTranslations("features.reference-manage");
  const toast = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Requirement | "new" | null>(null);
  const next = Math.max(0, ...requirements.map((requirement) => requirement.position)) + 1;
  const close = () => {
    setEditing(null);
  };
  const create = useMutation({
    mutationFn: createRequirement,
    onSuccess: () => {
      toast.show({ title: t("added"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: requirementsKey });
      close();
    },
  });
  const sorted = [...requirements].sort(
    (first, second) => Number(second.is_active) - Number(first.is_active),
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-fg-muted">{t("lead")}</p>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            create.reset();
            setEditing("new");
          }}
        >
          <Plus aria-hidden="true" />
          {t("create")}
        </Button>
      </div>
      <ul className="flex flex-col border-b border-line">
        {sorted.map((requirement) => (
          <RequirementLine
            key={requirement.id}
            requirement={requirement}
            onEdit={() => {
              setEditing(requirement);
            }}
          />
        ))}
      </ul>
      <Sheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            close();
          }
        }}
        title={editing === "new" ? t("create") : t("editTitle")}
        closeLabel={tManage("close")}
      >
        {editing === "new" ? (
          <RequirementForm
            id="requirement-new"
            initial={emptyRequirement(next)}
            withCode
            submitLabel={t("add")}
            pending={create.isPending}
            error={create.error}
            onSubmit={(values) => {
              create.mutate(values);
            }}
            onCancel={close}
          />
        ) : editing ? (
          <RequirementEdit key={editing.id} requirement={editing} onDone={close} />
        ) : null}
      </Sheet>
    </div>
  );
}
