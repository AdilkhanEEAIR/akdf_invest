"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  referenceKeys,
  updateReference,
  type ReferenceKind,
  type ReferenceUpdate,
} from "@/entities/reference";
import { Button, FormError, Input, useErrorMessage } from "@/shared/ui";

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
    <tr className="border-t align-top" data-active={item.is_active}>
      <th scope="row" className="p-2 font-mono text-xs">
        {item.code}
      </th>
      {languages.map((name) => (
        <td key={name} className="p-2">
          <Input
            aria-label={t(`labels.${name}`, { code: item.code })}
            value={names[name]}
            onChange={(event) => {
              setNames({ ...names, [name]: event.target.value });
            }}
          />
        </td>
      ))}
      <td className="p-2">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={!changed || update.isPending}
            onClick={() => {
              update.mutate(names);
            }}
          >
            {t("save")}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={update.isPending}
            onClick={() => {
              update.mutate({ is_active: !item.is_active });
            }}
          >
            {item.is_active ? t("disable") : t("enable")}
          </Button>
        </div>
        <FormError message={update.error ? errorMessage(update.error) : undefined} />
      </td>
    </tr>
  );
}
