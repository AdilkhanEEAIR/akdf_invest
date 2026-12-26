"use client";

import { FileText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { dayFormat } from "@/shared/lib";
import { contractFileUrl } from "../api/contract-api";
import type { Contract } from "../model/schema";

const link =
  "inline-flex min-h-6 items-center gap-1.5 rounded-sm text-sm text-fg-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand";

export function ContractLinks({ contract }: { contract: Contract }) {
  const t = useTranslations("entities.contract");
  const locale = useLocale();
  const day = dayFormat(locale);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <a href={contractFileUrl(contract.id, "file")} download className={link}>
        <FileText aria-hidden="true" className="size-4 shrink-0" />
        {t("file")}
      </a>
      {contract.has_scan && contract.signed_on ? (
        <a href={contractFileUrl(contract.id, "scan")} download className={link}>
          <FileText aria-hidden="true" className="size-4 shrink-0" />
          {t("scan", { date: day(contract.signed_on) })}
        </a>
      ) : null}
    </div>
  );
}
