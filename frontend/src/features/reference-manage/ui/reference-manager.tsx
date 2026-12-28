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
  FormField,
  Input,
  Sheet,
  Switch,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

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
    .join(" · ");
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
    <Form onSubmit={submit} className="flex flex-col gap-4">
      {item ? (
        <p className="text-sm text-fg-muted">
          {t("codeOf")} <span className="font-mono text-fg">{item.code}</span>
        </p>
      ) : (
        <FormField id={`${kind}-code`} label={t("fields.code")}>
          <Input
            id={`${kind}-code`}
            required
            value={values.code}
            onChange={(event) => {
              setValues({ ...values, code: event.target.value });
            }}
          />
        </FormField>
      )}
      {names.map((name) => (
        <FormField key={name} id={`${kind}-${name}`} label={t(`fields.${name}`)}>
          <Input
            id={`${kind}-${name}`}
            required
            value={values[name]}
            onChange={(event) => {
              setValues({ ...values, [name]: event.target.value });
            }}
          />
        </FormField>
      ))}
      {coordinates.map((name) => (
        <FormField key={name} id={`${kind}-${name}`} label={t(`fields.${name}`)}>
          <Input
            id={`${kind}-${name}`}
            type="number"
            step="0.0001"
            required
            value={values[name]}
            onChange={(event) => {
              setValues({ ...values, [name]: event.target.value });
            }}
          />
        </FormField>
      ))}
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {item ? t("save") : t("add")}
      </Button>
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
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-line py-3 @min-[48rem]:grid-cols-[minmax(0,1fr)_auto_auto]"
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span
          className={cn("font-medium break-words", item.is_active ? "text-fg" : "text-fg-muted")}
        >
          {name}
        </span>
        <span className="text-xs break-words text-fg-muted">
          {others(item, locale)} · <span className="font-mono">{item.code}</span>
        </span>
        <FormError message={update.error ? errorMessage(update.error) : undefined} />
      </span>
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
      <Button
        variant="outline"
        size="sm"
        className="col-span-2 w-fit @min-[48rem]:col-span-1"
        aria-label={t("editLabel", { name })}
        onClick={onEdit}
      >
        {t("edit")}
      </Button>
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
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-fg-muted">{t("disabledHint")}</p>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setEditing("new");
          }}
        >
          <Plus aria-hidden="true" />
          {t(`create.${kind}`)}
        </Button>
      </div>
      <ul className="flex flex-col border-b border-line">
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
