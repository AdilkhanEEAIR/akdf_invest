"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  createRequirement,
  requirementGroups,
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
  Mark,
  Panel,
  Sheet,
  Switch,
  tileClass,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { CodeMark } from "./code-mark";
import { RequirementForm } from "./requirement-form";

const stageMarks = {
  submission: { tone: "info", state: 1 },
  committee: { tone: "info", state: 0.5 },
  optional: { tone: "none", state: 0 },
} as const;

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
    <li data-active={active} className={cn(tileClass, "flex flex-col gap-4 p-4 @min-[40rem]:p-5")}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className={cn("font-semibold break-words", active ? "text-fg" : "text-fg-muted")}>
            {name}
          </p>
          <Mark {...stageMarks[requirement.required_for]}>
            {tDocument(`requiredFor.${requirement.required_for}`)}
          </Mark>
        </div>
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
      </div>
      <FormError message={update.error ? errorMessage(update.error) : undefined} />
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {requirement.extensions.map((extension) => (
            <span
              key={extension}
              className="rounded-md bg-inverse px-2 py-1.5 text-xs font-bold text-fg-on-inverse shadow-disc"
            >
              {extension.toUpperCase()}
            </span>
          ))}
          <CodeMark>{requirement.code}</CodeMark>
        </div>
        <Button
          variant="outline"
          size="sm"
          aria-label={t("requirement.editLabel", { name })}
          onClick={onEdit}
        >
          {t("requirement.edit")}
        </Button>
      </div>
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
  const tDocument = useTranslations("entities.document");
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
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-fg-muted">{t("lead")}</p>
        <Button
          type="button"
          onClick={() => {
            create.reset();
            setEditing("new");
          }}
        >
          <Plus aria-hidden="true" />
          {t("create")}
        </Button>
      </div>
      {requirementGroups.map((group) => {
        const items = sorted.filter((requirement) => requirement.group_code === group);
        return items.length === 0 ? null : (
          <Panel
            key={group}
            id={`requirements-${group}`}
            title={tDocument(`groups.${group}`)}
            count={items.length}
          >
            <ul className="grid gap-4 @min-[52rem]:grid-cols-2 @min-[52rem]:[&>:last-child:nth-child(odd)]:col-span-2">
              {items.map((requirement) => (
                <RequirementLine
                  key={requirement.id}
                  requirement={requirement}
                  onEdit={() => {
                    setEditing(requirement);
                  }}
                />
              ))}
            </ul>
          </Panel>
        );
      })}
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
