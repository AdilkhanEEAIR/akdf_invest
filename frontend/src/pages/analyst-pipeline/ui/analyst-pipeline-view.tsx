"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { usePathname, useRouter } from "@/shared/i18n";
import { ApplicationPipeline } from "@/widgets/application-pipeline";

export function AnalystPipelineView() {
  const t = useTranslations("pages.analyst-pipeline");
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const mine = searchParams?.get("mine") === "1";
  const [now] = useState(() => new Date());

  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4"
          checked={mine}
          onChange={(event) => {
            router.replace(event.target.checked ? `${pathname}?mine=1` : pathname);
          }}
        />
        {t("mine")}
      </label>
      <ApplicationPipeline mine={mine} now={now} />
    </div>
  );
}
