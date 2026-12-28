"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import {
  createReference,
  localizedName,
  referenceKeys,
  updateReference,
  type ReferenceKind,
  type ReferenceUpdate,
} from "@/entities/reference";
import { cn } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  Form,
  FormError,
  FormSection,
  InputField,
  Sheet,
  SheetActions,
  sheetFormClass,
  Switch,
  tileClass,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { CodeMark } from "./code-mark";

export interface ReferenceItem {
  id: string;
  code: string;
  name_ru: string;
  name_ky: string;
  name_en: string;
  is_active: boolean;
}

const names = ["name_ru", "name_ky", "name_en"] as const;
const EMPTY = { code: "", name_ru: "", name_ky: "", name_en: "", latitude: "", longitude: "" };

function others(item: ReferenceItem, locale: string): string {
  const shown = localizedName(item, locale);
  return names
    .map((name) => item[name])
    .filter((value) => value !== shown)
    .join(", ");
}

function ReferenceForm({
  kind,
  item,
  onDone,
}: {
  kind: ReferenceKind;
  item: ReferenceItem | null;
  onDone: () => void;
}) {
  const t = useTranslations("features.reference-manage");
  const tToast = useTranslations("shared.toast");
  const tConfirm = useTranslations("shared.confirm");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [values, setValues] = useState(
    item
      ? { ...EMPTY, name_ru: item.name_ru, name_ky: item.name_ky, name_en: item.name_en }
      : EMPTY,
  );
  const save = useMutation({
    mutationFn: () => {
      const body = { name_ru: values.name_ru, name_ky: values.name_ky, name_en: values.name_en };
      return item
        ? updateReference(kind, item.id, body)
        : createReference(kind, {
            code: values.code,
            ...body,
            ...(kind === "regions"
              ? { latitude: Number(values.latitude), longitude: Number(values.longitude) }
              : {}),
          });
    },
    onSuccess: () => {
      toast.show({ title: tToast(item ? "saved" : "referenceAdded"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: referenceKeys[kind] });
      onDone();
    },
  });
  const coordinates = !item && kind === "regions" ? (["latitude", "longitude"] as const) : [];
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <Form onSubmit={submit} className={sheetFormClass}>
      <FormSection
        title={t("sections.names")}
        aside={item ? <CodeMark>{item.code}</CodeMark> : undefined}
      >
        {names.map((name) => (
          <InputField
            key={name}
            id={`${kind}-${name}`}
            label={t(`fields.${name}`)}
            required
            value={values[name]}
            onValue={(value) => {
              setValues({ ...values, [name]: value });
            }}
          />
        ))}
      </FormSection>
      {item ? null : (
        <FormSection title={t(kind === "regions" ? "sections.place" : "sections.code")}>
          <InputField
            id={`${kind}-code`}
            label={t("fields.code")}
            hint={t("codeHint")}
            required
            value={values.code}
            onValue={(value) => {
              setValues({ ...values, code: value });
            }}
          />
          {coordinates.length > 0 ? (
            <div className="grid gap-5 @min-[28rem]:grid-cols-2">
              {coordinates.map((name) => (
                <InputField
                  key={name}
                  id={`${kind}-${name}`}
                  label={t(`fields.${name}`)}
                  type="number"
                  step="0.0001"
                  required
                  value={values[name]}
                  onValue={(value) => {
                    setValues({ ...values, [name]: value });
                  }}
                />
              ))}
            </div>
          ) : null}
        </FormSection>
      )}
      <SheetActions>
        <FormError message={save.error ? errorMessage(save.error) : undefined} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={save.isPending}>
            {item ? t("save") : t("add")}
          </Button>
          <Button type="button" variant="outline" onClick={onDone}>
            {tConfirm("cancel")}
          </Button>
        </div>
      </SheetActions>
    </Form>
  );
}

function ReferenceLine({
  kind,
  item,
  onEdit,
}: {
  kind: ReferenceKind;
  item: ReferenceItem;
  onEdit: () => void;
}) {
  const t = useTranslations("features.reference-manage");
  const tConfirm = useTranslations("shared.confirm");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [confirmingOff, setConfirmingOff] = useState(false);
  const name = localizedName(item, locale);
  const update = useMutation({
    mutationFn: (body: ReferenceUpdate) => updateReference(kind, item.id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: referenceKeys[kind] });
    },
  });

  return (
    <li
      data-active={item.is_active}
      className={cn(tileClass, "flex flex-col gap-4 p-4 @min-[40rem]:p-5")}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p
            className={cn(
              "font-semibold break-words",
              item.is_active ? "text-fg" : "text-fg-muted",
            )}
          >
            {name}
          </p>
          <p className="text-sm break-words text-fg-muted">{others(item, locale)}</p>
        </div>
        <Switch
          checked={item.is_active}
          disabled={update.isPending}
          label={t("activeOf", { code: name })}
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
        <CodeMark>{item.code}</CodeMark>
        <Button variant="outline" size="sm" aria-label={t("editLabel", { name })} onClick={onEdit}>
          {t("edit")}
        </Button>
      </div>
      <ConfirmDialog
        open={confirmingOff}
        onOpenChange={setConfirmingOff}
        tone="danger"
        title={t(`disableConfirm.title.${kind}`, { name })}
        description={t("disableConfirm.description")}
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

export function ReferenceManager({ kind, items }: { kind: ReferenceKind; items: ReferenceItem[] }) {
  const t = useTranslations("features.reference-manage");
  const [editing, setEditing] = useState<ReferenceItem | "new" | null>(null);
  const sorted = [...items].sort(
    (first, second) => Number(second.is_active) - Number(first.is_active),
  );
  const item = editing === "new" ? null : editing;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-fg-muted">{t("disabledHint")}</p>
        <Button
          type="button"
          onClick={() => {
            setEditing("new");
          }}
        >
          <Plus aria-hidden="true" />
          {t(`create.${kind}`)}
        </Button>
      </div>
      <ul data-row="3" className="card-grid grid gap-4">
        {sorted.map((entry) => (
          <ReferenceLine
            key={entry.id}
            kind={kind}
            item={entry}
            onEdit={() => {
              setEditing(entry);
            }}
          />
        ))}
      </ul>
      <Sheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditing(null);
          }
        }}
        title={item ? t(`editTitle.${kind}`) : t(`create.${kind}`)}
        closeLabel={t("close")}
      >
        <ReferenceForm
          key={item?.id ?? "new"}
          kind={kind}
          item={item}
          onDone={() => {
            setEditing(null);
          }}
        />
      </Sheet>
    </div>
  );
}
