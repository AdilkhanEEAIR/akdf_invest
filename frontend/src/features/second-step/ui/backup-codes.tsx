"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui";
import { CopyButton } from "./copy-button";

interface BackupCodesProps {
  codes: string[];
  onSaved: () => void;
}

export function BackupCodes({ codes, onSaved }: BackupCodesProps) {
  const t = useTranslations("features.second-step");

  return (
    <div className="flex flex-col gap-4">
      <div role="status" className="flex flex-col gap-1">
        <p className="font-semibold text-fg">{t("codes.title")}</p>
        <p className="text-sm text-fg-muted">{t("codes.hint")}</p>
      </div>
      <ul className="grid gap-x-8 gap-y-2 rounded-xl bg-sunken p-4 font-mono text-sm tracking-wide text-fg @min-[40rem]:grid-cols-2">
        {codes.map((code) => (
          <li key={code} className="whitespace-nowrap">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
        <Button type="button" className="w-full @min-[40rem]:w-auto" onClick={onSaved}>
          {t("codes.saved")}
        </Button>
        <CopyButton text={codes.join("\n")} />
      </div>
    </div>
  );
}
