"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  localizedName,
  referenceKeys,
  updateReference,
  type ReferenceKind,
  type ReferenceUpdate,
} from "@/entities/reference";
import { Button, ConfirmDialog, FormError, Input, Switch, useErrorMessage } from "@/shared/ui";

interface ReferenceItem {
  id: string;
  code: string;
  name_ru: string;
  name_ky: string;
  name_en: string;
  is_active: boolean;
}

const languages = ["name_ru", "name_ky", "name_en"] as const;

export function ReferenceRow({ kind, item }: { kind: ReferenceKind; item: ReferenceItem }) {
  const t = useTranslations("features.reference-manage");
  const tConfirm = useTranslations("shared.confirm");
  const locale = useLocale();
  const [confirmingOff, setConfirmingOff] = useState(false);
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [names, setNames] = useState({
    name_ru: item.name_ru,
    name_ky: item.name_ky,
    name_en: item.name_en,
  });
  const update = useMutation({
    mutationFn: (body: ReferenceUpdate) => updateReference(kind, item.id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: referenceKeys[kind] });
    },
  });
  const changed = languages.some((name) => names[name] !== item[name]);

  return (
    <tr className="border-t border-line align-top" data-active={item.is_active}>
      <th scope="row" className="p-3 pt-5 font-mono text-xs text-fg-muted">
        {item.code}
      </th>
      {languages.map((name) => (
        <td key={name} className="p-3">
          <Input
            aria-label={t(`labels.${name}`, { code: item.code })}
            value={names[name]}
            onChange={(event) => {
              setNames({ ...names, [name]: event.target.value });
            }}
          />
        </td>
      ))}
      <td className="p-3 pt-5">
        <Switch
          checked={item.is_active}
          disabled={update.isPending}
          label={t("activeOf", { code: item.code })}
          onCheckedChange={(checked) => {
            if (checked) {
              update.mutate({ is_active: true });
            } else {
              setConfirmingOff(true);
            }
          }}
        />
        <ConfirmDialog
          open={confirmingOff}
          onOpenChange={setConfirmingOff}
          tone="danger"
          title={t(`disableConfirm.title.${kind}`, { name: localizedName(item, locale) })}
          description={t("disableConfirm.description")}
          confirmLabel={t("disable")}
          cancelLabel={tConfirm("cancel")}
          onConfirm={() => {
            setConfirmingOff(false);
            update.mutate({ is_active: false });
          }}
        />
      </td>
      <td className="p-3">
        <Button
          type="button"
          variant="outline"
          disabled={!changed}
          loading={update.isPending && changed}
          onClick={() => {
            update.mutate(names);
          }}
        >
          {t("save")}
        </Button>
        <FormError message={update.error ? errorMessage(update.error) : undefined} />
      </td>
    </tr>
  );
}
