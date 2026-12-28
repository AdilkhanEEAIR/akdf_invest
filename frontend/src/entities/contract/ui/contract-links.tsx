"use client";

import { FileText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { dayFormat } from "@/shared/lib";
import { buttonVariants } from "@/shared/ui";
import { contractFileUrl } from "../api/contract-api";
import type { Contract } from "../model/schema";

const link = buttonVariants({ variant: "outline", size: "sm" });

export function ContractLinks({ contract }: { contract: Contract }) {
  const t = useTranslations("entities.contract");
  const locale = useLocale();
  const day = dayFormat(locale);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={contractFileUrl(contract.id, "file")} download className={link}>
        <FileText aria-hidden="true" />
        {t("file")}
      </a>
      {contract.has_scan && contract.signed_on ? (
        <a href={contractFileUrl(contract.id, "scan")} download className={link}>
          <FileText aria-hidden="true" />
          {t("scan", { date: day(contract.signed_on) })}
        </a>
      ) : null}
    </div>
  );
}
